#!/usr/bin/env python3
"""Reference solution: search & recommendation capacity planning (order #17088)."""
from __future__ import annotations

import argparse
import hashlib
import json
import sqlite3
from datetime import datetime, timezone
from pathlib import Path

SCHEMA_VERSION = "search-rec-capacity/v1"


def parse_ts(value: str) -> datetime:
    dt = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def ceil_div(a: int, b: int) -> int:
    return (a + b - 1) // b


def recall_at(ef: int, ann: dict) -> int:
    raw = ann["recall_base_permille"] + (ef - ann["ef_ref"]) * ann["recall_slope_permille_per_64"] // 64
    return min(ann["recall_cap_permille"], raw)


def choose_ef(ann: dict, min_recall: int) -> tuple[int, int, bool]:
    opts = sorted(ann["ef_options"])
    qualified = [e for e in opts if recall_at(e, ann) >= min_recall]
    ef = qualified[0] if qualified else opts[-1]
    rec = recall_at(ef, ann)
    return ef, rec, rec >= min_recall


def cache_metrics(hot_docs: int, doc_size_kb: int, cache: dict) -> tuple[int, int, int]:
    hot_mb = hot_docs * doc_size_kb // 1024
    raw_nodes = ceil_div(hot_mb, cache["cache_node_mem_mb"])
    nodes = min(cache["max_cache_nodes"], raw_nodes)
    ratio = min(1000, nodes * cache["cache_node_mem_mb"] * 1000 // max(1, hot_mb))
    hit = min(cache["cache_max_hit_permille"],
              cache["cache_base_hit_permille"] + ratio * cache["cache_hit_slope_permille"] // 1000)
    return hot_mb, nodes, hit


def compute(data: dict, raw_bytes: bytes | None = None) -> dict:
    node = data["node"]
    slo = data["slo"]
    ann = data["ann"]
    cache = data["cache"]
    index = data["index"]
    ef_ref = ann["ef_ref"]
    raw_buckets = sorted(data.get("buckets", []), key=lambda b: (parse_ts(b["start_at"]), b["bucket_id"]))

    prev_active = node["min_nodes"]
    out_buckets = []
    for b in raw_buckets:
        ef, rec, rec_ok = choose_ef(ann, slo["min_recall_permille"])
        hot_mb, cache_nodes, hit = cache_metrics(int(b["hot_docs"]), index["doc_size_kb"], cache)
        qps_total = int(b["qps_search"]) + int(b["qps_rec"])
        cache_hit_qps = qps_total * hit // 1000
        backend_qps = qps_total - cache_hit_qps
        skewed = ceil_div(backend_qps * int(b["skew_permille"]), 1000)
        weighted = ceil_div(skewed * ef, ef_ref)

        nodes_util = ceil_div(weighted * 1000, node["node_base_qps"] * slo["max_util_permille"])
        total_shards = index["shard_count"] * (1 + index["replicas"])
        nodes_shards = ceil_div(total_shards, node["max_shards_per_node"])
        raw_target = max(node["min_nodes"], nodes_util, nodes_shards)
        capacity_exceeded = raw_target > node["max_nodes"]
        target = min(node["max_nodes"], raw_target)

        low = max(target, prev_active - node["max_scale_in_per_bucket"])
        active = min(low, prev_active + node["max_scale_out_per_bucket"])
        delta = active - prev_active
        prev_active = active

        util = weighted * 1000 // (active * node["node_base_qps"])
        ann_us = ann["ann_base_us"] + (ef - ef_ref) * ann["ann_ef_us_per_64"] // 64
        queue_us = ann["queue_base_us"] * util * util // 1000000
        p99 = ann_us + queue_us
        slo_pass = (not capacity_exceeded) and rec_ok and (p99 <= slo["max_p99_us"])
        cost = active * node["node_cost_cents_per_min"] * int(b["duration_minutes"])

        out_buckets.append({
            "bucket_id": b["bucket_id"],
            "start_at": b["start_at"],
            "duration_minutes": int(b["duration_minutes"]),
            "ef_search": ef,
            "recall_permille": rec,
            "recall_slo_met": rec_ok,
            "hot_mb": hot_mb,
            "cache_nodes": cache_nodes,
            "hit_permille": hit,
            "cache_hit_qps": cache_hit_qps,
            "backend_qps": backend_qps,
            "skewed_backend_qps": skewed,
            "weighted_qps": weighted,
            "target_nodes": target,
            "active_nodes": active,
            "scale_delta": delta,
            "util_permille": util,
            "ann_latency_us": ann_us,
            "queue_us": queue_us,
            "backend_p99_us": p99,
            "cost_cents": cost,
            "capacity_exceeded": capacity_exceeded,
            "slo_pass": slo_pass,
        })

    n = len(out_buckets)
    passed = sum(1 for x in out_buckets if x["slo_pass"])
    summary = {
        "bucket_count": n,
        "slo_pass_buckets": passed,
        "slo_pass_ratio_permille": passed * 1000 // n if n else 0,
        "total_cost_cents": sum(x["cost_cents"] for x in out_buckets),
        "max_backend_p99_us": max((x["backend_p99_us"] for x in out_buckets), default=0),
        "total_scale_out_nodes": sum(x["scale_delta"] for x in out_buckets if x["scale_delta"] > 0),
        "total_scale_in_nodes": sum(-x["scale_delta"] for x in out_buckets if x["scale_delta"] < 0),
        "all_slos_met": n > 0 and passed == n,
    }
    return {
        "schema_version": SCHEMA_VERSION,
        "service_id": data["service_id"],
        "buckets": out_buckets,
        "summary": summary,
        "input_sha256": hashlib.sha256(raw_bytes if raw_bytes is not None else json.dumps(data, sort_keys=True, separators=(",", ":")).encode("utf-8")).hexdigest(),
    }


def persist(db_path: str, result: dict) -> None:
    con = sqlite3.connect(db_path)
    try:
        with con:
            con.execute("CREATE TABLE IF NOT EXISTS bucket_metrics("
                        "bucket_id TEXT PRIMARY KEY, active_nodes INTEGER, ef_search INTEGER, "
                        "hit_permille INTEGER, backend_p99_us INTEGER, cost_cents INTEGER, slo_pass INTEGER)")
            con.execute("CREATE TABLE IF NOT EXISTS capacity_runs("
                        "run_key TEXT PRIMARY KEY, input_sha256 TEXT, result_json TEXT)")
            con.execute("DELETE FROM bucket_metrics")
            con.executemany(
                "INSERT INTO bucket_metrics VALUES(?,?,?,?,?,?,?)",
                [(b["bucket_id"], b["active_nodes"], b["ef_search"], b["hit_permille"],
                  b["backend_p99_us"], b["cost_cents"], 1 if b["slo_pass"] else 0) for b in result["buckets"]],
            )
            con.execute("INSERT OR REPLACE INTO capacity_runs VALUES(?,?,?)",
                        ("latest", result["input_sha256"],
                         json.dumps(result, ensure_ascii=False, sort_keys=True, separators=(",", ":"))))
    finally:
        con.close()


def run(data: dict) -> dict:
    return compute(data)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--input", required=True)
    ap.add_argument("--db", required=True)
    ap.add_argument("--output", required=True)
    ns = ap.parse_args()
    raw = Path(ns.input).read_bytes()
    data = json.loads(raw.decode("utf-8"))
    result = compute(data, raw)
    Path(ns.output).write_text(json.dumps(result, ensure_ascii=False, sort_keys=True, separators=(",", ":")) + "\n", encoding="utf-8")
    persist(ns.db, result)


if __name__ == "__main__":
    main()
