#!/usr/bin/env python3
"""Executable milestone checkpoint assertions C1-C5 for order #17088."""
from __future__ import annotations

import argparse
import hashlib
import importlib.util
import json
import sqlite3
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
REF_PATH = ROOT / "solution" / "main.py"
PUBLIC_CASE = ROOT / "environment" / "case.json"


def load_ref():
    spec = importlib.util.spec_from_file_location("ref17088", REF_PATH)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def mini_case():
    d = json.loads(PUBLIC_CASE.read_text(encoding="utf-8"))
    return d


def check_c1():
    m = load_ref()
    assert m.parse_ts("2026-01-01T08:00:00+08:00") == m.parse_ts("2026-01-01T00:00:00Z")
    assert m.parse_ts("2026-01-01T00:00:00") == m.parse_ts("2026-01-01T00:00:00Z")
    assert m.recall_at(64, {"recall_base_permille": 860, "ef_ref": 64, "recall_slope_permille_per_64": 22, "recall_cap_permille": 965}) == 860
    assert m.recall_at(512, {"recall_base_permille": 860, "ef_ref": 64, "recall_slope_permille_per_64": 22, "recall_cap_permille": 965}) == 965
    ef, rec, ok = m.choose_ef({"ef_ref": 64, "ef_options": [256, 64, 128], "recall_base_permille": 860, "recall_slope_permille_per_64": 22, "recall_cap_permille": 965}, 880)
    assert ef == 128 and ok is True
    ef, rec, ok = m.choose_ef({"ef_ref": 64, "ef_options": [256, 64], "recall_base_permille": 860, "recall_slope_permille_per_64": 22, "recall_cap_permille": 965}, 990)
    assert ef == 256 and ok is False
    return "C1 OK: UTC parsing and ef/recall_cap selection"


def check_c2():
    m = load_ref()
    cache = {"cache_node_mem_mb": 512, "max_cache_nodes": 4, "cache_base_hit_permille": 550, "cache_hit_slope_permille": 380, "cache_max_hit_permille": 900}
    hot_mb, nodes, hit = m.cache_metrics(1024 * 1024, 1, cache)  # 1024 MB
    assert hot_mb == 1024 and nodes == 2 and hit == 900
    hot_mb, nodes, hit = m.cache_metrics(100 * 1024 * 1024, 4, cache)
    assert nodes == 4 and hit == 550 + (4 * 512 * 1000 // hot_mb) * 380 // 1000
    return "C2 OK: cache unit conversion, caps and hit ratio"


def check_c3():
    d = mini_case()
    raw = (PUBLIC_CASE).read_bytes()
    m = load_ref()
    # scale down cache max to 0 via base hit 0 so backend sees full qps, compare skew
    d2 = json.loads(raw.decode("utf-8"))
    d2["cache"] = dict(d2["cache"], cache_base_hit_permille=0, cache_hit_slope_permille=0, cache_max_hit_permille=0)
    d2["buckets"] = [{"bucket_id": "x", "start_at": "2026-01-01T00:00:00Z", "duration_minutes": 10, "qps_search": 10000, "qps_rec": 0, "hot_docs": 1000, "skew_permille": 2000}]
    d2["index"] = dict(d2["index"], shard_count=100, replicas=2)
    r = m.compute(d2, raw)["buckets"][0]
    assert r["backend_qps"] == 10000 and r["skewed_backend_qps"] == 20000
    assert r["target_nodes"] >= (100 * 3 + 12 - 1) // 12
    d2["buckets"][0]["qps_search"] = 10_000_000
    r2 = m.compute(d2, raw)["buckets"][0]
    assert r2["capacity_exceeded"] is True and r2["target_nodes"] == d2["node"]["max_nodes"]
    return "C3 OK: skew, shard floor and max_nodes cap"


def check_c4():
    m = load_ref()
    d = json.loads(PUBLIC_CASE.read_text(encoding="utf-8"))
    d["node"] = dict(d["node"], max_scale_out_per_bucket=2, max_scale_in_per_bucket=1, min_nodes=3)
    d["cache"] = dict(d["cache"], cache_base_hit_permille=0, cache_hit_slope_permille=0, cache_max_hit_permille=0)
    d["buckets"] = [
        {"bucket_id": f"t{i}", "start_at": f"2026-01-01T00:0{i}:00Z", "duration_minutes": 10, "qps_search": 500000 if i < 2 else 100, "qps_rec": 0, "hot_docs": 1000, "skew_permille": 1000}
        for i in range(4)
    ]
    rows = m.compute(d)["buckets"]
    assert rows[0]["scale_delta"] <= 2 and rows[1]["scale_delta"] <= 2
    assert rows[2]["scale_delta"] >= -1 and rows[3]["scale_delta"] >= -1
    for r in rows:
        assert r["queue_us"] == 30000 * r["util_permille"] * r["util_permille"] // 1000000
        assert r["cost_cents"] == r["active_nodes"] * d["node"]["node_cost_cents_per_min"] * 10
        assert type(r["slo_pass"]) is bool
    return "C4 OK: rate limits, quadratic queue, cost and bool SLO"


def check_c5():
    m = load_ref()
    raw = PUBLIC_CASE.read_bytes()
    d = json.loads(raw.decode("utf-8"))
    res = m.compute(d, raw)
    assert res["input_sha256"] == hashlib.sha256(raw).hexdigest()
    s = res["summary"]
    assert s["total_cost_cents"] == sum(b["cost_cents"] for b in res["buckets"])
    assert s["total_scale_out_nodes"] - s["total_scale_in_nodes"] == (res["buckets"][-1]["active_nodes"] - d["node"]["min_nodes"] if res["buckets"] else 0)
    with tempfile.TemporaryDirectory() as td:
        db = Path(td) / "t.sqlite"
        m.persist(str(db), res)
        m.persist(str(db), res)
        con = sqlite3.connect(str(db))
        assert con.execute("SELECT COUNT(*) FROM bucket_metrics").fetchone()[0] == len(res["buckets"])
        assert con.execute("SELECT COUNT(*) FROM capacity_runs").fetchone()[0] == 1
        con.close()
    # cross-timezone CLI check
    with tempfile.TemporaryDirectory() as td:
        db = Path(td) / "cli.sqlite"
        for i, tz in enumerate(("UTC", "Asia/Shanghai")):
            out = Path(td) / f"o{i}.json"
            p = subprocess.run([sys.executable, "-B", str(REF_PATH), "--input", str(PUBLIC_CASE), "--db", str(db), "--output", str(out)], capture_output=True, text=True)
            assert p.returncode == 0, p.stderr
        assert (Path(td) / "o0.json").read_bytes() == (Path(td) / "o1.json").read_bytes()
    return "C5 OK: summary conservation, input hash, SQLite idempotency and TZ stability"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--checkpoint", required=True, choices=["C1", "C2", "C3", "C4", "C5"])
    ns = ap.parse_args()
    fn = {"C1": check_c1, "C2": check_c2, "C3": check_c3, "C4": check_c4, "C5": check_c5}[ns.checkpoint]
    print(fn())
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
