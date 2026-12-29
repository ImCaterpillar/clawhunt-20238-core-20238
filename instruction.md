# 搜索与推荐混合服务的性能与容量工程（弹性伸缩、缓存卸载与 ANN SLO）

你接手的是一个搜索与推荐（Search & Recommendation）混合在线服务的容量规划工程。工作目录 `/task` 下是起始工程：入口 `/task/main.py`，以及 `planner.py`、`cache_model.py`、`ann_model.py`、`sizing.py` 等模块。公开样例数据在 `/task/reference/case.json`。

旧版起始工程是早期单机房静态容量模型，故意保留了多处跨模块缺陷：不按缓存命中率卸载回源 QPS、忽略热点分片倾斜（`skew_permille`）与 `ef` 计算权重、忽略缓存内存单位与 `max_cache_nodes` / `cache_max_hit_permille` 上限、忽略 ANN 召回率上限 `recall_cap_permille`、无扩容/缩容速率限制、排队时延误用线性近似、忽略分片副本对最小节点数的硬约束，以及 SQLite 重复写入导致同库重跑不幂等。直接运行起始工程不能通过判分（nop reward = 0）。

请直接修改 `/task` 下的起始工程（可以只改 `/task/main.py` 自包含实现，也可以拆分修改同目录其它 `.py` 模块），不要移动入口位置，只允许使用 Python 3.12 标准库（含 `sqlite3`），不要联网。完成后必须能用以下命令运行：

```sh
python3 /task/main.py --input <case.json> --db <cap.sqlite> --output <result.json>
```

每个用例评测时先启动 UTC 时区新进程执行一次，再用同一个 `--db` 和同一个输入文件在 `Asia/Shanghai` 时区启动新进程重跑一次。两次输出 JSON 必须完全一致且与契约相符，SQLite 中不得残留重复行，输入文件内容不得被修改。

## 输入 JSON 结构

顶层字段：
- `service_id`：字符串，服务标识，原样写入输出。
- `buckets`：时间桶列表，顺序可能乱序。每项字段：
  - `bucket_id`（非空字符串，同一用例内唯一）、`start_at`（ISO-8601 时间字符串，可能带 `Z`、显式偏移如 `+08:00` 或不带时区；不带时区按 UTC 解释）
  - `duration_minutes`（整数，分钟）
  - `qps_search`、`qps_rec`（整数 QPS）
  - `hot_docs`（整数，热文档数）
  - `skew_permille`（整数，热点倾斜千分比，例如 1000 表示无倾斜，2000 表示 2.0 倍峰值集中）
- `node`：检索/推荐后端节点参数：`min_nodes`、`max_nodes`、`node_base_qps`（单节点基准 QPS）、`max_shards_per_node`、`max_scale_out_per_bucket`（单个桶最多净增节点数）、`max_scale_in_per_bucket`（单个桶最多净减节点数）、`node_cost_cents_per_min`。
- `slo`：SLO 参数：`min_recall_permille`（最低召回率千分比）、`max_util_permille`（允许的最大稳态利用率千分比）、`max_p99_us`（后端 P99 延迟上限，微秒）。
- `ann`：向量检索 ANN 参数：`ef_ref`（参考 ef）、`ef_options`（可选 ef 整数列表，无序）、`recall_base_permille`（`ef == ef_ref` 时召回率）、`recall_slope_permille_per_64`（每增加 64 点 ef 提升的召回率千分比）、`recall_cap_permille`（召回率物理上限）、`ann_base_us`（`ef == ef_ref` 时的 ANN 计算延迟 us）、`ann_ef_us_per_64`（每增加 64 点 ef 增加的 ANN 延迟 us）、`queue_base_us`（排队系数 us）。
- `cache`：缓存层参数：`cache_node_mem_mb`、`max_cache_nodes`、`cache_base_hit_permille`、`cache_hit_slope_permille`、`cache_max_hit_permille`。
- `index`：索引与文档参数：`shard_count`、`replicas`（每主分片副本数）、`doc_size_kb`（单文档平均大小 KB）。

## 容量模型与业务规则（严格按整数运算，中间步骤按以下顺序向下取整/整除）

对每个用例，先把 `buckets` 按 `(UTC(start_at), bucket_id)` 升序排列（同一时刻按 `bucket_id` 字典序打破平局）。所有桶共享状态 `prev_active`，初始值为 `node.min_nodes`。

对每个排序后的时间桶 `b` 依次计算：

1. **ANN ef 选择与召回率**：
   - `recall_at(e) = min(ann.recall_cap_permille, ann.recall_base_permille + (e - ann.ef_ref) * ann.recall_slope_permille_per_64 // 64)`（注意 `//` 作用于乘积整体）。
   - 在所有满足 `recall_at(e) >= slo.min_recall_permille` 的候选 `e`（取自 `sorted(ann.ef_options)`）中选**最小**的 `e` 作为 `ef_search`。
   - 若没有任何候选满足最低召回率（例如目标超过 `recall_cap_permille`），取 `opts[-1]`（最大候选 ef），此时 `recall_slo_met = false`。
   - `recall_permille = recall_at(ef_search)`，`recall_slo_met = (recall_permille >= slo.min_recall_permille)`（布尔值）。

2. **缓存工作集与命中率**：
   - `hot_mb = hot_docs * index.doc_size_kb // 1024`（整数除法）。
   - `cache_nodes = min(cache.max_cache_nodes, ceil_div(hot_mb, cache.cache_node_mem_mb))`（`ceil_div(a,b) = (a+b-1)//b`）。
   - `ratio = min(1000, cache_nodes * cache.cache_node_mem_mb * 1000 // max(1, hot_mb))`。
   - `hit_permille = min(cache.cache_max_hit_permille, cache.cache_base_hit_permille + ratio * cache.cache_hit_slope_permille // 1000)`。

3. **缓存卸载、倾斜与 ANN 加权等效负载**：
   - `qps_total = qps_search + qps_rec`。
   - `cache_hit_qps = qps_total * hit_permille // 1000`。
   - `backend_qps = qps_total - cache_hit_qps`。
   - `skewed_backend_qps = ceil_div(backend_qps * skew_permille, 1000)`。
   - `weighted_qps = ceil_div(skewed_backend_qps * ef_search, ann.ef_ref)`。

4. **目标容量、集群上限与伸缩速率限制**：
   - 利用率约束节点数：`nodes_util = ceil_div(weighted_qps * 1000, node.node_base_qps * slo.max_util_permille)`。
   - 分片约束最小节点数：总分片数 = `index.shard_count * (1 + index.replicas)`，`nodes_shards = ceil_div(总分片数, node.max_shards_per_node)`。
   - `raw_target = max(node.min_nodes, nodes_util, nodes_shards)`。
   - `capacity_exceeded = (raw_target > node.max_nodes)`（布尔值）。
   - `target_nodes = min(node.max_nodes, raw_target)`。
   - 受限后的实际在线节点数：`active_nodes = min(max(target_nodes, prev_active - node.max_scale_in_per_bucket), prev_active + node.max_scale_out_per_bucket)`。
   - `scale_delta = active_nodes - prev_active`，随后更新 `prev_active = active_nodes`。

5. **利用率、排队时延、SLO 与成本**：
   - `util_permille = weighted_qps * 1000 // (active_nodes * node.node_base_qps)`。
   - `ann_latency_us = ann.ann_base_us + (ef_search - ann.ef_ref) * ann.ann_ef_us_per_64 // 64`。
   - `queue_us = ann.queue_base_us * util_permille * util_permille // 1000000`（M/M/1 平方增长近似，整除在最后）。
   - `backend_p99_us = ann_latency_us + queue_us`。
   - `slo_pass = (not capacity_exceeded) and recall_slo_met and (backend_p99_us <= slo.max_p99_us)`（布尔值，不可写为 0/1）。
   - `cost_cents = active_nodes * node.node_cost_cents_per_min * duration_minutes`。

## 输出 JSON 契约

`--output` 写入 UTF-8 JSON 对象（键不可重复），仅包含以下字段：

- `schema_version`：固定字符串 `"search-rec-capacity/v1"`。
- `service_id`：等于输入 `service_id`。
- `input_sha256`：输入文件原始字节内容的 SHA-256 十六进制小写字符串。
- `buckets`：按上述排序后的时间桶明细列表。每项包含以下 24 个字段（全部列出，类型严格一致）：
  `bucket_id`, `start_at`（输入原字符串）, `duration_minutes`, `ef_search`, `recall_permille`, `recall_slo_met`, `hot_mb`, `cache_nodes`, `hit_permille`, `cache_hit_qps`, `backend_qps`, `skewed_backend_qps`, `weighted_qps`, `target_nodes`, `active_nodes`, `scale_delta`, `util_permille`, `ann_latency_us`, `queue_us`, `backend_p99_us`, `cost_cents`, `capacity_exceeded`, `slo_pass`。
- `summary`：汇总对象：
  - `bucket_count`：桶数 `n`。
  - `slo_pass_buckets`：`slo_pass == True` 的桶数。
  - `slo_pass_ratio_permille`：`slo_pass_buckets * 1000 // n`（`n == 0` 时为 `0`，整数）。
  - `total_cost_cents`：所有桶 `cost_cents` 之和。
  - `max_backend_p99_us`：所有桶 `backend_p99_us` 最大值（空列表为 `0`）。
  - `total_scale_out_nodes`：所有正 `scale_delta` 之和。
  - `total_scale_in_nodes`：所有负 `scale_delta` 取相反数后的绝对值之和（非负整数）。
  - `all_slos_met`：布尔值，`n > 0 and slo_pass_buckets == n`。

## SQLite 落库约定

数据库必须包含以下两张表，允许额外索引但不要多余业务表：

1. `bucket_metrics(bucket_id TEXT PRIMARY KEY, active_nodes INTEGER, ef_search INTEGER, hit_permille INTEGER, backend_p99_us INTEGER, cost_cents INTEGER, slo_pass INTEGER)`
   - 每个时间桶恰好一行（按 `bucket_id` 比对，与输入顺序无关）；`slo_pass` 存整数 `1` 或 `0`。
   - 同一数据库重跑相同输入后行数不变、值保持一致（幂等）。
2. `capacity_runs(run_key TEXT PRIMARY KEY, input_sha256 TEXT, result_json TEXT)`
   - 整库**恰好一行**记录最新一次运行；`input_sha256` 等于输出中的 `input_sha256`；`result_json` 为包含全部输出字段的 UTF-8 JSON 文本（解析后与 `--output` 对象完全一致）。

## 公开样本说明

`environment/case.json`（镜像内 `/task/reference/case.json`）包含 8 个混合负载桶、乱序 `buckets` 与 `+08:00` 偏移时间戳，既覆盖缓存高命中卸载，也覆盖高倾斜与扩容受限场景。你可以用它在本地自测程序能否正常执行和输出结构是否完整。
