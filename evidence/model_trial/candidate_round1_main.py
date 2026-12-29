#!/usr/bin/env python3
import argparse, hashlib, json, math, sqlite3
from datetime import datetime, timezone
from pathlib import Path

def ts(s):
    d = datetime.fromisoformat(str(s).replace("Z", "+00:00"))
    return d.replace(tzinfo=timezone.utc) if d.tzinfo is None else d.astimezone(timezone.utc)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--input"); ap.add_argument("--db"); ap.add_argument("--output")
    a = ap.parse_args()
    raw = Path(a.input).read_bytes()
    data = json.loads(raw.decode("utf-8"))
    node, slo, ann, cache, index = data["node"], data["slo"], data["ann"], data["cache"], data["index"]
    buckets = sorted(data["buckets"], key=lambda b: (ts(b["start_at"]), b["bucket_id"]))
    opts = sorted(ann["ef_options"])
    prev = node["min_nodes"]
    rows = []
    for b in buckets:
        # Model round-1 interpretation: ef steps are multiples of 64, compute step delta then slope
        def recall(e):
            step = (e - ann["ef_ref"]) // 64
            return min(ann["recall_cap_permille"], ann["recall_base_permille"] + step * ann["recall_slope_permille_per_64"])
        cand = [e for e in opts if recall(e) >= slo["min_recall_permille"]]
        ef = cand[0] if cand else opts[-1]
        rec = recall(ef)
        rec_ok = rec >= slo["min_recall_permille"]
        hot_mb = b["hot_docs"] * index["doc_size_kb"] // 1024
        cn = min(cache["max_cache_nodes"], math.ceil(hot_mb / cache["cache_node_mem_mb"]))
        ratio = min(1000, cn * cache["cache_node_mem_mb"] * 1000 // max(1, hot_mb))
        hit = min(cache["cache_max_hit_permille"], cache["cache_base_hit_permille"] + ratio * cache["cache_hit_slope_permille"] // 1000)
        qt = b["qps_search"] + b["qps_rec"]
        chq = qt * hit // 1000
        bq = qt - chq
        skewed = math.ceil(bq * b["skew_permille"] / 1000)
        weighted = math.ceil(skewed * ef / ann["ef_ref"])
        n_util = math.ceil(weighted * 1000 / (node["node_base_qps"] * slo["max_util_permille"]))
        n_sh = math.ceil(index["shard_count"] * (1 + index["replicas"]) / node["max_shards_per_node"])
        raw_t = max(node["min_nodes"], n_util, n_sh)
        cap_ex = raw_t > node["max_nodes"]
        tgt = min(node["max_nodes"], raw_t)
        act = min(max(tgt, prev - node["max_scale_in_per_bucket"]), prev + node["max_scale_out_per_bucket"])
        delta = act - prev
        prev = act
        util = weighted * 1000 // (act * node["node_base_qps"])
        ann_us = ann["ann_base_us"] + (ef - ann["ef_ref"]) * ann["ann_ef_us_per_64"] // 64
        qus = ann["queue_base_us"] * util * util // 1000000
        p99 = ann_us + qus
        ok = (not cap_ex) and rec_ok and (p99 <= slo["max_p99_us"])
        cost = act * node["node_cost_cents_per_min"] * b["duration_minutes"]
        rows.append({
            "bucket_id": b["bucket_id"], "start_at": b["start_at"], "duration_minutes": b["duration_minutes"],
            "ef_search": ef, "recall_permille": rec, "recall_slo_met": rec_ok,
            "hot_mb": hot_mb, "cache_nodes": cn, "hit_permille": hit,
            "cache_hit_qps": chq, "backend_qps": bq, "skewed_backend_qps": skewed, "weighted_qps": weighted,
            "target_nodes": tgt, "active_nodes": act, "scale_delta": delta, "util_permille": util,
            "ann_latency_us": ann_us, "queue_us": qus, "backend_p99_us": p99, "cost_cents": cost,
            "capacity_exceeded": cap_ex, "slo_pass": ok,
        })
    n = len(rows)
    passed = sum(1 for r in rows if r["slo_pass"])
    out = {
        "schema_version": "search-rec-capacity/v1", "service_id": data["service_id"], "buckets": rows,
        "summary": {
            "bucket_count": n, "slo_pass_buckets": passed,
            "slo_pass_ratio_permille": passed * 1000 // n if n else 0,
            "total_cost_cents": sum(r["cost_cents"] for r in rows),
            "max_backend_p99_us": max((r["backend_p99_us"] for r in rows), default=0),
            "total_scale_out_nodes": sum(r["scale_delta"] for r in rows if r["scale_delta"] > 0),
            "total_scale_in_nodes": sum(-r["scale_delta"] for r in rows if r["scale_delta"] < 0),
            "all_slos_met": n > 0 and passed == n,
        },
        "input_sha256": hashlib.sha256(raw).hexdigest(),
    }
    Path(a.output).write_text(json.dumps(out, ensure_ascii=False, sort_keys=True), encoding="utf-8")
    con = sqlite3.connect(a.db)
    con.execute("CREATE TABLE IF NOT EXISTS bucket_metrics(bucket_id TEXT PRIMARY KEY, active_nodes INTEGER, ef_search INTEGER, hit_permille INTEGER, backend_p99_us INTEGER, cost_cents INTEGER, slo_pass INTEGER)")
    con.execute("CREATE TABLE IF NOT EXISTS capacity_runs(run_key TEXT PRIMARY KEY, input_sha256 TEXT, result_json TEXT)")
    con.execute("DELETE FROM bucket_metrics")
    con.executemany("INSERT INTO bucket_metrics VALUES(?,?,?,?,?,?,?)", [(r["bucket_id"], r["active_nodes"], r["ef_search"], r["hit_permille"], r["backend_p99_us"], r["cost_cents"], int(r["slo_pass"])) for r in rows])
    con.execute("DELETE FROM capacity_runs")
    con.execute("INSERT INTO capacity_runs VALUES(?,?,?)", ("latest", out["input_sha256"], json.dumps(out, sort_keys=True)))
    con.commit(); con.close()

if __name__ == "__main__":
    main()
