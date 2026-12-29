# 里程碑拆解、依赖图、检查点与时间/Token 遥测（订单 #17088）

## 1. 子任务依赖图（M1–M5）

| 里程碑 | 名称 | 前置依赖 | 核心交付与完成判据 |
|---|---|---|---|
| M1 | trace_and_ann_recall_model | 起始输入 `buckets`/`ann`/`slo` | 按 UTC 时刻（兼容 `Z`/`+08:00`/无时区）及 `bucket_id` 排序时间桶；实现带 `recall_cap_permille` 的召回率曲线与最小可行 `ef` 选择，不可达时正确置 `recall_slo_met=false` |
| M2 | cache_working_set_and_offload | M1、`cache`、`index` | KB→MB 工作集换算、缓存节点数与命中率上限、命中 QPS 扣除得到真实回源 QPS |
| M3 | skew_weighted_capacity_and_shards | M2、`node`、`slo` | 倾斜 `skew_permille` 与 `ef/ef_ref` 加权负载；`max_util_permille` 节点数与分片副本下限取最大；识别 `capacity_exceeded` 并封顶 `max_nodes` |
| M4 | rate_limited_autoscaling_and_queue_slo | M3 | 跨桶 `prev_active` 链式传递与单桶扩/缩容步长约束；平方排队模型 P99、布尔 `slo_pass` 与时长加权成本 |
| M5 | summary_persistence_and_idempotency | M4 | 汇总指标守恒、`input_sha256` 原字节哈希；`bucket_metrics` 与单行 `capacity_runs` 表在 UTC 与 Asia/Shanghai 同库重跑幂等 |

依赖边见 `milestones/dag.json`，经 `python -B tools/check_milestones.py` 验证 **DAG 无环且节点声明 inputs 与边集合完全一致**（边：M1→M2、M1→M3、M2→M3、M2→M4、M3→M4、M4→M5）。

## 2. 每里程碑检查点（C1–C5）

| 检查点 | 里程碑 | 命令（包根目录） | 断言内容 |
|---|---|---|---|
| C1 | M1 | `python3 -B tools/checkpoint_checks.py --checkpoint C1` | UTC/偏移/裸时间解析等价、召回上限截断、最小合格 ef 选择、召回不可达标 False |
| C2 | M2 | `python3 -B tools/checkpoint_checks.py --checkpoint C2` | 热数据 MB 换算、`max_cache_nodes` 与 `cache_max_hit_permille` 上限截断 |
| C3 | M3 | `python3 -B tools/checkpoint_checks.py --checkpoint C3` | 缓存全不命中时回源 QPS 守恒、2 倍倾斜放大、含副本分片下限、超 `max_nodes` 触发 `capacity_exceeded=True` |
| C4 | M4 | `python3 -B tools/checkpoint_checks.py --checkpoint C4` | 扩/缩容单桶步长限制、排队时延平方关系、成本乘时长、`slo_pass` 严格布尔类型 |
| C5 | M5 | `python3 -B tools/checkpoint_checks.py --checkpoint C5` | 汇总成本/扩缩容守恒、`input_sha256` 等于输入字节 SHA-256、SQLite 两表幂等、UTC 与 Asia/Shanghai 输出字节一致 |

运行 `python -B tools/run_checkpoints.py` 会真实顺序执行 C1–C5，并把每次检查的 `started_utc`、`finished_utc`、`duration_ms`、`exit_code`、`stdout_sha256` 记录到 `milestones/metrics.json`。本次封版 5 个检查点全部 `exit_code=0`、`all_passed=true`。

## 3. 时间戳、等待时长与 Token 记录

- **检查点遥测**：`milestones/metrics.json`（实跑 UTC 起止时间戳与毫秒级耗时，本地确定性执行，不调用 LLM，`verifier_llm_tokens_used=0`）。
- **模型试做遥测**：`evidence/model_trial_summary.json` 与 `evidence/model_trial/trial-metadata.json` 记录试做 `started_utc`（2026-12-29T04:54:38Z）、`ended_utc`（2026-12-29T04:55:08Z）、总墙钟 30 秒、命令执行累计耗时、等待外部服务时长（0 秒，全程离线本地执行）以及按字符数透明估算的输入/输出 Token 数（同时给出精确字符数）。
- **预期人类/工程耗时定位**：本任务属于超长程容量工程能力的浓缩评测切片（真实集群容量治理涉及数小时至数天的压测、容量推演与回归），`task.toml` 配置 agent timeout 为 14400 秒（4 小时）。
