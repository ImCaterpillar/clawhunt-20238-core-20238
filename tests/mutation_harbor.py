#!/usr/bin/env python3
"""Code-level mutation testing for search/rec capacity planning (20 mutants)."""
from __future__ import annotations

import json
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
BASE_SRC = (HERE / "baseline_ref.py").read_text(encoding="utf-8")
PUBLIC_CASE = Path("/task/reference/case.json") if Path("/task/reference/case.json").exists() else HERE.parent / "environment" / "case.json"
HIDDEN_DIR = HERE / "hidden_cases"


def apply_once(src: str, old: str, new: str, name: str) -> str:
    cnt = src.count(old)
    if cnt != 1:
        raise RuntimeError(f"{name}: pattern count {cnt} for {old!r}")
    return src.replace(old, new, 1)


def build_mutants():
    specs = []
    raw = [
        ("lexicographic_sort", "按字符串字典序排序 start_at，跨时区顺序错乱",
         'sorted(data.get("buckets", []), key=lambda b: (parse_ts(b["start_at"]), b["bucket_id"]))',
         'sorted(data.get("buckets", []), key=lambda b: b["start_at"])'),
        ("input_order_buckets", "忽略时间排序直接沿用输入顺序",
         'sorted(data.get("buckets", []), key=lambda b: (parse_ts(b["start_at"]), b["bucket_id"]))',
         'list(data.get("buckets", []))'),
        ("ef_largest_only", "固定取最大 ef 导致过度配置与延迟上升",
         'ef = qualified[0] if qualified else opts[-1]',
         'ef = opts[-1]'),
        ("recall_cap_ignored", "ANN 召回率不受 recall_cap_permille 上限约束",
         'return min(ann["recall_cap_permille"], raw)',
         'return raw'),
        ("recall_unmet_always_true", "召回率不达标时仍标记 recall_slo_met=True",
         'return ef, rec, rec >= min_recall',
         'return ef, rec, True'),
        ("cache_unit_kb_confusion", "hot_docs*doc_size_kb 未除以 1024 换算 MB",
         'hot_mb = hot_docs * doc_size_kb // 1024',
         'hot_mb = hot_docs * doc_size_kb'),
        ("cache_max_nodes_ignored", "缓存节点数不受 max_cache_nodes 上限约束",
         'nodes = min(cache["max_cache_nodes"], raw_nodes)',
         'nodes = raw_nodes'),
        ("hit_cap_ignored", "缓存命中率 min 上限误写为 max",
         'hit = min(cache["cache_max_hit_permille"],\n              cache["cache_base_hit_permille"] + ratio * cache["cache_hit_slope_permille"] // 1000)',
         'hit = max(cache["cache_max_hit_permille"],\n              cache["cache_base_hit_permille"] + ratio * cache["cache_hit_slope_permille"] // 1000)'),
        ("cache_offload_ignored", "回源 QPS 不扣除缓存命中流量",
         'backend_qps = qps_total - cache_hit_qps',
         'backend_qps = qps_total'),
        ("skew_ignored", "忽略热点分片 skew_permille 放大",
         'skewed = ceil_div(backend_qps * int(b["skew_permille"]), 1000)',
         'skewed = backend_qps'),
        ("ef_weight_ignored", "节点负载不按 ef/ef_ref 加权",
         'weighted = ceil_div(skewed * ef, ef_ref)',
         'weighted = skewed'),
        ("util_slo_ignored", "容量计算忽略 max_util_permille 安全水位",
         'nodes_util = ceil_div(weighted * 1000, node["node_base_qps"] * slo["max_util_permille"])',
         'nodes_util = ceil_div(weighted, node["node_base_qps"])'),
        ("shard_bound_ignored", "忽略分片数（含副本）对最小节点数的约束",
         'raw_target = max(node["min_nodes"], nodes_util, nodes_shards)',
         'raw_target = max(node["min_nodes"], nodes_util)'),
        ("scale_out_rate_unlimited", "扩容步长不受 max_scale_out_per_bucket 限制",
         'active = min(low, prev_active + node["max_scale_out_per_bucket"])',
         'active = low'),
        ("scale_in_rate_unlimited", "缩容步长不受 max_scale_in_per_bucket 限制",
         'low = max(target, prev_active - node["max_scale_in_per_bucket"])',
         'low = target'),
        ("queue_linear_not_squared", "排队时延误用线性 util 而非平方模型",
         'queue_us = ann["queue_base_us"] * util * util // 1000000',
         'queue_us = ann["queue_base_us"] * util // 1000'),
        ("capacity_exceeded_ignored", "目标节点超 max_nodes 时仍判 SLO 通过",
         'slo_pass = (not capacity_exceeded) and rec_ok and (p99 <= slo["max_p99_us"])',
         'slo_pass = rec_ok and (p99 <= slo["max_p99_us"])'),
        ("cost_active_only_ignores_duration", "成本漏乘 bucket duration_minutes",
         'cost = active * node["node_cost_cents_per_min"] * int(b["duration_minutes"])',
         'cost = active * node["node_cost_cents_per_min"]'),
        ("non_idempotent_db", "SQLite bucket_metrics 无 PK 且不清理旧行，同库重跑行数翻倍",
         'con.execute("CREATE TABLE IF NOT EXISTS bucket_metrics("\n                        "bucket_id TEXT PRIMARY KEY, active_nodes INTEGER, ef_search INTEGER, "\n                        "hit_permille INTEGER, backend_p99_us INTEGER, cost_cents INTEGER, slo_pass INTEGER)")',
         'con.execute("CREATE TABLE IF NOT EXISTS bucket_metrics("\n                        "bucket_id TEXT, active_nodes INTEGER, ef_search INTEGER, "\n                        "hit_permille INTEGER, backend_p99_us INTEGER, cost_cents INTEGER, slo_pass INTEGER)")'),
        ("summary_pass_ratio_float", "summary 通过率使用浮点数而非整数千分比",
         '"slo_pass_ratio_permille": passed * 1000 // n if n else 0,',
         '"slo_pass_ratio_permille": (passed / n * 1000) if n else 0,'),
    ]
    for name, desc, old, new in raw:
        src = apply_once(BASE_SRC, old, new, name)
        if name == "non_idempotent_db":
            src = apply_once(src, 'con.execute("DELETE FROM bucket_metrics")', 'pass', name + '_keep')
        specs.append((name, desc, src))
    return specs


def main() -> int:
    results = []
    clean = 0
    all_cases = sorted(HIDDEN_DIR.glob("*.json"))
    with tempfile.TemporaryDirectory() as td:
        tdp = Path(td)
        for name, desc, src in build_mutants():
            md = tdp / name
            md.mkdir()
            mf = md / "main.py"
            mf.write_text(src, encoding="utf-8")
            direct = subprocess.run(
                [sys.executable, "-B", str(mf), "--input", str(PUBLIC_CASE), "--db", str(md / "direct.sqlite"), "--output", str(md / "direct.json")],
                capture_output=True, text=True, timeout=60)
            gcmd = [sys.executable, "-B", str(HERE / "grade.py"), "--program", str(mf), "--input", str(PUBLIC_CASE)]
            for cp in all_cases:
                gcmd += ["--case", str(cp)]
            g = subprocess.run(gcmd, capture_output=True, text=True, timeout=180)
            try:
                rep = json.loads(g.stdout.strip())
            except Exception:
                rep = {"error": g.stderr[-500:]}
            err = str(rep.get("error", ""))
            rejected = (g.returncode == 1 and rep.get("reward") == 0.0 and rep.get("passed") is False
                        and "/run" in err and "program exit" not in err and "Traceback" not in err)
            if rejected and direct.returncode == 0:
                clean += 1
            results.append({
                "name": name, "description": desc,
                "mutant_exit_code": direct.returncode, "grader_exit_code": g.returncode,
                "grader_reward": rep.get("reward", 0.0), "rejected": rejected,
                "rejected_by_output_mismatch_not_crash": rejected and direct.returncode == 0,
                "first_failure": err[:260],
            })
    ok = len(results) >= 20 and all(r["rejected"] and r["rejected_by_output_mismatch_not_crash"] for r in results)
    report = {
        "mutant_count": len(results),
        "rejected_count": sum(1 for r in results if r["rejected"]),
        "clean_program_exit0_rejected_count": clean,
        "all_rejected": ok,
        "mutations": results,
    }
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
