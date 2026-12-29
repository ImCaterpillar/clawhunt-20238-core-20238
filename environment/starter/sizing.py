"""Node sizing and queueing latency (legacy model)."""
from math import ceil


def compute_sizing(qps_total, hit_permille, skew_permille, ef, ef_ref, index, node, slo, prev_active):
    # BUGS: cache offload ignored on backend, shard skew ignored, no scale rate limits
    backend_qps = qps_total
    weighted = backend_qps * ef // ef_ref
    nodes_util = ceil(weighted / node["node_base_qps"])
    active = max(node["min_nodes"], nodes_util)
    util = weighted * 1000 // (active * node["node_base_qps"])
    queue_us = slo.get("queue_linear_us", 0) + 10000 * util // 1000
    return active, util, queue_us
