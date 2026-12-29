# Milestone Execution Plan (Order #17088)

1. **M1 (C1)**: Parse and sort time buckets by UTC instant and `bucket_id`; select minimum qualifying `ef_search` with capped recall curve. Checkpoint: C1.
2. **M2 (C2)**: Model cache working set MB, bounded cache node count, bounded hit rate and cache-hit QPS offload. Depends on M1. Checkpoint: C2.
3. **M3 (C3)**: Compute skew-amplified, ef-weighted backend load, shard+replica minimum node floor, `max_util_permille` sizing and `max_nodes` saturation. Depends on M1, M2. Checkpoint: C3.
4. **M4 (C4)**: Apply per-bucket scale-out / scale-in rate limits chained across buckets, quadratic queueing latency P99, SLO booleans and cost. Depends on M2, M3. Checkpoint: C4.
5. **M5 (C5)**: Emit summary statistics, raw input SHA-256, and idempotent SQLite tables (`bucket_metrics`, `capacity_runs`) stable across UTC and Asia/Shanghai reruns. Depends on M4. Checkpoint: C5.

Verify DAG and checkpoints with:
- `python -B tools/check_milestones.py`
- `python -B tools/run_checkpoints.py`
