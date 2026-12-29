"""Capacity planning orchestrator (legacy)."""
from ann_model import choose_ef
from cache_model import cache_metrics
from sizing import compute_sizing


def plan(data):
    node, slo, ann, cache, index = data["node"], data["slo"], data["ann"], data["cache"], data["index"]
    prev = node["min_nodes"]
    rows = []
    # BUG: lexicographic start_at sort instead of UTC instants
    for b in sorted(data.get("buckets", []), key=lambda x: x["start_at"]):
        ef, rec, rec_ok = choose_ef(ann, slo["min_recall_permille"])
        hot_mb, cn, hit = cache_metrics(b["hot_docs"], index["doc_size_kb"], cache)
        qps = b["qps_search"] + b["qps_rec"]
        active, util, q_us = compute_sizing(qps, hit, b["skew_permille"], ef, ann["ef_ref"], index, node, slo, prev)
        prev = active
        rows.append({"bucket_id": b["bucket_id"], "active_nodes": active, "ef_search": ef, "slo_pass": True})
    return rows
