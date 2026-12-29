"""Cache sizing model (legacy single-cluster version, known defects)."""
from math import ceil


def cache_metrics(hot_docs, doc_size_kb, cache):
    # BUG: working set unit mismatch and uncapped cache allocation
    hot_mb = hot_docs * doc_size_kb
    nodes = ceil(hot_mb / cache["cache_node_mem_mb"])
    ratio = nodes * cache["cache_node_mem_mb"] * 1000 // max(1, hot_mb)
    hit = cache["cache_base_hit_permille"] + ratio * cache["cache_hit_slope_permille"] // 1000
    return hot_mb, nodes, hit
