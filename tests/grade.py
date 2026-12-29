#!/usr/bin/env python3
"""Independent grader for order 17088 search & recommendation capacity planning.
Recomputes expected capacity metrics from input JSON without importing candidate code.
"""
from __future__ import annotations

import argparse
from contextlib import closing
from datetime import datetime, timezone
import json
import os
import sqlite3
import subprocess
import sys
import tempfile
from pathlib import Path

SCHEMA_VERSION = "search-rec-capacity/v1"


def parse_ts(value: str) -> datetime:
    dt = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def ceil_div(a: int, b: int) -> int:
    return -(-a // b)


def recall_at(ef: int, ann: dict) -> int:
    raw = ann["recall_base_permille"] + (ef - ann["ef_ref"]) * ann["recall_slope_permille_per_64"] // 64
    return min(ann["recall_cap_permille"], raw)


def expected(data: dict, raw_bytes: bytes) -> dict:
    import hashlib
    node, slo, ann, cache, index = (data["node"], data["slo"], data["ann"], data["cache"], data["index"])
    prev = node["min_nodes"]
    rows = []
    for b in sorted(data.get("buckets", []), key=lambda x: (parse_ts(x["start_at"]), x["bucket_id"])):
        opts = sorted(ann["ef_options"])
        qualified = [e for e in opts if recall_at(e, ann) >= slo["min_recall_permille"]]
        ef = qualified[0] if qualified else opts[-1]
        rec = recall_at(ef, ann)
        rec_ok = rec >= slo["min_recall_permille"]

        hot_mb = b["hot_docs"] * index["doc_size_kb"] // 1024
        cn = min(cache["max_cache_nodes"], ceil_div(hot_mb, cache["cache_node_mem_mb"]))
        ratio = min(1000, cn * cache["cache_node_mem_mb"] * 1000 // max(1, hot_mb))
        hit = min(cache["cache_max_hit_permille"],
                  cache["cache_base_hit_permille"] + ratio * cache["cache_hit_slope_permille"] // 1000)

        qps_total = b["qps_search"] + b["qps_rec"]
        chq = qps_total * hit // 1000
        bq = qps_total - chq
        skewed = ceil_div(bq * b["skew_permille"], 1000)
        weighted = ceil_div(skewed * ef, ann["ef_ref"])

        n_util = ceil_div(weighted * 1000, node["node_base_qps"] * slo["max_util_permille"])
        n_shard = ceil_div(index["shard_count"] * (1 + index["replicas"]), node["max_shards_per_node"])
        raw_target = max(node["min_nodes"], n_util, n_shard)
        cap_ex = raw_target > node["max_nodes"]
        target = min(node["max_nodes"], raw_target)
        active = min(max(target, prev - node["max_scale_in_per_bucket"]), prev + node["max_scale_out_per_bucket"])
        delta = active - prev
        prev = active

        util = weighted * 1000 // (active * node["node_base_qps"])
        ann_us = ann["ann_base_us"] + (ef - ann["ef_ref"]) * ann["ann_ef_us_per_64"] // 64
        q_us = ann["queue_base_us"] * util * util // 1000000
        p99 = ann_us + q_us
        slo_pass = (not cap_ex) and rec_ok and (p99 <= slo["max_p99_us"])
        cost = active * node["node_cost_cents_per_min"] * b["duration_minutes"]
        rows.append({
            "bucket_id": b["bucket_id"], "start_at": b["start_at"], "duration_minutes": b["duration_minutes"],
            "ef_search": ef, "recall_permille": rec, "recall_slo_met": rec_ok,
            "hot_mb": hot_mb, "cache_nodes": cn, "hit_permille": hit,
            "cache_hit_qps": chq, "backend_qps": bq, "skewed_backend_qps": skewed, "weighted_qps": weighted,
            "target_nodes": target, "active_nodes": active, "scale_delta": delta, "util_permille": util,
            "ann_latency_us": ann_us, "queue_us": q_us, "backend_p99_us": p99, "cost_cents": cost,
            "capacity_exceeded": cap_ex, "slo_pass": slo_pass,
        })
    n = len(rows)
    passed = sum(1 for r in rows if r["slo_pass"])
    return {
        "schema_version": SCHEMA_VERSION,
        "service_id": data["service_id"],
        "buckets": rows,
        "summary": {
            "bucket_count": n, "slo_pass_buckets": passed,
            "slo_pass_ratio_permille": passed * 1000 // n if n else 0,
            "total_cost_cents": sum(r["cost_cents"] for r in rows),
            "max_backend_p99_us": max((r["backend_p99_us"] for r in rows), default=0),
            "total_scale_out_nodes": sum(r["scale_delta"] for r in rows if r["scale_delta"] > 0),
            "total_scale_in_nodes": sum(-r["scale_delta"] for r in rows if r["scale_delta"] < 0),
            "all_slos_met": n > 0 and passed == n,
        },
        "input_sha256": hashlib.sha256(raw_bytes).hexdigest(),
    }


def unique_object(pairs):
    out = {}
    for k, v in pairs:
        if k in out:
            raise AssertionError(f"duplicate JSON key {k}")
        out[k] = v
    return out


def cmp_result(got, want, path="$"):
    if type(got) is not type(want):
        raise AssertionError(f"{path}: expected type {type(want).__name__}, got {type(got).__name__}")
    if isinstance(want, dict):
        if got.keys() != want.keys():
            raise AssertionError(f"{path}: keys mismatch missing={sorted(want.keys()-got.keys())} extra={sorted(got.keys()-want.keys())}")
        for k in want:
            cmp_result(got[k], want[k], f"{path}.{k}")
    elif isinstance(want, list):
        if len(got) != len(want):
            raise AssertionError(f"{path}: list length {len(got)} != {len(want)}")
        for i, (a, b) in enumerate(zip(got, want)):
            cmp_result(a, b, f"{path}[{i}]")
    elif got != want:
        raise AssertionError(f"{path}: expected {want!r}, got {got!r}")


def check_db(db: Path, want: dict, label: str):
    if not db.is_file() or db.stat().st_size == 0:
        raise AssertionError(f"{label}: missing sqlite db")
    with closing(sqlite3.connect(db.resolve().as_uri() + "?mode=ro", uri=True)) as con:
        if list(con.execute("PRAGMA quick_check")) != [("ok",)]:
            raise AssertionError(f"{label}: quick_check failed")
        tables = {r[0] for r in con.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        if not {"bucket_metrics", "capacity_runs"} <= tables:
            raise AssertionError(f"{label}: missing required tables")
        got_rows = list(con.execute("SELECT bucket_id,active_nodes,ef_search,hit_permille,backend_p99_us,cost_cents,slo_pass FROM bucket_metrics ORDER BY bucket_id"))
        exp_rows = [(b["bucket_id"], b["active_nodes"], b["ef_search"], b["hit_permille"], b["backend_p99_us"], b["cost_cents"], 1 if b["slo_pass"] else 0) for b in want["buckets"]]
        exp_rows.sort(key=lambda r: r[0])
        cmp_result([list(r) for r in got_rows], [list(r) for r in exp_rows], f"{label}.sqlite.bucket_metrics")
        runs = list(con.execute("SELECT input_sha256, result_json FROM capacity_runs"))
        if len(runs) != 1:
            raise AssertionError(f"{label}: expected exactly 1 capacity_runs row, got {len(runs)}")
        cmp_result(runs[0][0], want["input_sha256"], f"{label}.sqlite.input_sha256")
        cmp_result(json.loads(runs[0][1], object_pairs_hook=unique_object), want, f"{label}.sqlite.result_json")


def run_one(program: str, case_path: Path, workdir: Path, label: str):
    raw = case_path.read_bytes()
    data = json.loads(raw.decode("utf-8"), object_pairs_hook=unique_object)
    want = expected(data, raw)
    sub = workdir / label
    sub.mkdir(parents=True, exist_ok=True)
    db, src = sub / "cap.sqlite", sub / "case.json"
    src.write_bytes(raw)
    prog = str(Path(program).resolve())
    prefix = [sys.executable, "-B", prog]
    for i, tz in enumerate(("UTC", "Asia/Shanghai"), 1):
        out = sub / f"out-{i}.json"
        p = subprocess.run(prefix + ["--input", str(src), "--db", str(db), "--output", str(out)],
                           capture_output=True, text=True, timeout=60,
                           env=dict(os.environ, TZ=tz, PYTHONHASHSEED=str(i)))
        if p.returncode != 0:
            raise AssertionError(f"{label}/run{i}: program exit {p.returncode}: {p.stderr[-600:]}")
        if src.read_bytes() != raw:
            raise AssertionError(f"{label}/run{i}: input modified")
        got = json.loads(out.read_text(encoding="utf-8"), object_pairs_hook=unique_object)
        cmp_result(got, want, f"{label}/run{i}")
        check_db(db, want, f"{label}/run{i}")
    return {"case": label, "passed": True, "buckets": len(want["buckets"])}


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--program", required=True)
    ap.add_argument("--input")
    ap.add_argument("--case", action="append", default=[])
    ap.add_argument("--workdir")
    ap.add_argument("--log-dir")
    ns = ap.parse_args()
    cases = []
    if ns.input:
        cases.append(("public", Path(ns.input)))
    for i, c in enumerate(ns.case):
        p = Path(c)
        cases.append((f"case_{i+1}_{p.stem}", p))
    if not cases:
        cases.append(("public", Path(__file__).resolve().parent.parent / "environment" / "case.json"))
    results = []
    try:
        with tempfile.TemporaryDirectory(dir=ns.workdir) as td:
            for label, p in cases:
                results.append(run_one(ns.program, p, Path(td), label))
        report = {"passed": True, "reward": 1.0, "n_cases_passed": len(results), "cases": results}
        rc = 0
    except Exception as e:
        report = {"passed": False, "reward": 0.0, "cases_passed_before_failure": len(results), "cases": results, "error": str(e)[:2000]}
        rc = 1
    print(json.dumps(report, ensure_ascii=False))
    if ns.log_dir:
        ld = Path(ns.log_dir)
        ld.mkdir(parents=True, exist_ok=True)
        (ld / "reward.txt").write_text(f"{report['reward']}\n", encoding="utf-8")
        (ld / "grade_report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return rc


if __name__ == "__main__":
    raise SystemExit(main())
