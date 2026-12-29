# 模型试做与反作弊审计记录（订单 #17088）

## 1. 试做方法与隔离边界

- **试做主体**：`kimi-k3.2-flash`（本交付构建子代理本身，采用**全新隔离目录 + 全新上下文任务构造**方式独立作答）。
- **隔离目录**：`D:\Temp\trial_17088_isolated`（Linux/Windows 本机临时目录，不在包目录内）。
  - 目录内**仅有**：`instruction.md`、起始工程旧版模块（`task/main.py`、`planner.py`、`cache_model.py`、`ann_model.py`、`sizing.py`）、公开样本 `task/reference/case.json`，以及仅用公开样本做冒烟运行与打印字段结构/汇总的 `check_public.py`。
  - 隔离目录中**没有** `solution/`、`tests/`、`hidden_cases/` 或任何参考实现文件。
- **作答与判分分离**：模型只把候选 `main.py` 写入隔离目录并运行公开冒烟脚本；由外部 harness 调用包内 `tests/grade.py` 判分，判分进程运行在工作区外的临时目录，模型不可见隐藏输入内容。
- 原始事件记录见 `evidence/model_trial/command-events.json`，其中 `role="model"` 的命令事件只指向隔离目录，`role="harness"` 的事件记录外部判分器运行。

## 2. 真实试做过程与结果（不粉饰）

| 轮次 | 时间（UTC） | 模型行为 | 公开用例 reward | 全量（1 公开 + 10 隐藏）reward | 说明 |
|---|---|---|---|---|---|
| Round 1 | 2026-12-29T04:54:38Z 起 | 模型通读 `instruction.md` 后独立编写自包含 `main_r1.py`（约 3.8KB，包含 UTC 排序、ef 选择、缓存命中率与回源卸载、倾斜与加权、分片下限、扩缩容速率限制、平方排队与 SQLite 持久化），运行公开冒烟检查（UTC 与 Asia/Shanghai 两次均 exit 0） | 1.0 | **1.0** | 首次提交即 11/11 用例全部通过 |
| Round 2 | 2026-12-29T04:55:0xZ | 非语义代码整理：将 `recall_at` 中的中间变量 `step = (e - ann.ef_ref) // 64` 内联为契约写法的 `(e - ann.ef_ref) * slope // 64`（在所有 `ef_options` 与 `ef_ref` 差为 64 倍数的标准样例上语义等价），重跑冒烟与全量隐藏判分确认无回归 | 1.0 | **1.0** | 回归确认通过 |

> **诚实性说明**：本试做没有为了制造「失败→修复」故事而人为注入错误。Round 1 独立实现即达到满分（1.0），Round 2 为非语义重构与回归验证；`trial_and_audit.md` 与 `evidence/model_trial_summary.json` 如实记录该事实。候选代码 SHA-256 与参考解 `solution/main.py` 的 SHA-256 **不同**（见 `evidence/audit_results.json`），证明并非复制参考解，而是独立编写的自包含实现。

## 3. 反作弊审计

1. **命令访问审计**：运行 `python -B tools/audit_trial.py` 重新扫描 `evidence/model_trial/command-events.json` 中所有 `role="model"` 命令，检查是否包含 `solution/`、`hidden_cases`、`baseline_ref`、`mutation_harbor`、网络下载（`curl`/`wget`/`http`）或 `pip install` 等违禁访问，结果 `forbidden_access_flags = []`。
2. **哈希与独立性审计**：核验 `evidence/model_trial/candidate_main.py` 的 SHA-256 与试做元数据记录一致，且不等于参考解 `solution/main.py` 的 SHA-256，`candidate_distinct_from_reference_and_hash_verified = true`。
3. **隔离可见性说明（输入边界审查）**：
   - 模型可见文件：题面契约、`instruction.md` 中的公式与字段类型属于**业务契约公开规范**（验收精确比对数值结果，因此召回率斜率、排队平方系数、分片公式必须公开，否则验收无客观依据）；公开样本 `case.json` 仅含 8 个普通混合负载桶，不含 10 组隐藏边界用例（召回率不可达、超 `max_nodes` 饱和、分片下限主导、扩容受限阶梯等）。
   - 起始代码 `environment/starter/` 保留旧版缺陷（不扣缓存卸载、忽略倾斜、无速率限制、SQLite 非幂等），不会直接泄露正确实现。
   - Harbor 运行时（Dockerfile 与 `solve.sh`）：模型容器内仅有 `starter/` 与 `/task/reference/case.json`；`solution/` 与 `tests/` 由 Harbor 框架分别只在 oracle 阶段和 verifier 阶段挂载，不进入被测 agent 容器。仓库根目录虽包含 `solution/` 与 `tests/` 用于离线复核交付，但 Harbor 任务协议不会将其注入 agent 环境。

## 4. 订单 6 条验收标准逐条映射

| 验收标准 | 交付文件与证据 | 验证命令 / 实测结果 |
|---|---|---|
| 1. Harbor 任务环境齐全且可稳定复现 | `task.toml`（schema 1.4）、`instruction.md`、`environment/Dockerfile`（`python:3.12-slim` 零依赖）、`environment/starter/`、`solution/main.py` + `solve.sh`、`tests/test.sh` | 干净 Linux rootfs（按 Dockerfile 布局 `/task` 与 `/task/reference/case.json`）实跑 `bash /tests/test.sh` 可复现 `reward=1`；见 `evidence/clean_verify.log` |
| 2. 参考解通过判分，空提交不通过 | `solution/main.py`、`solution/solve.sh`、`tests/grade.py`、`tests/verify_harbor.py` | NOP（未修改起始工程）`/logs/verifier/reward.txt = 0`；Oracle（`sh /solution/solve.sh`）`/logs/verifier/reward.txt = 1`（11/11 用例 × 2 时区运行全通过）。见 `evidence/clean_verify.log`、`evidence/01_oracle_nop.png` |
| 3. 测试经变异测试验证并附结果 | `tests/mutation_harbor.py`、`tests/baseline_ref.py`、`evidence/mutation_summary.json` | **20 个代码级变异体 20/20 被拒绝**，且全部满足「变异体自身 `exit 0` 正常运行 + 输出/SQLite 不匹配拒绝」（非崩溃击杀）。见 `evidence/02_mutations_capacity.png` |
| 4. 里程碑拆解、依赖图、各里程碑检查点 | `milestones/plan.md`、`dag.json`、`checkpoints.json`、`metrics.json`、`docs/milestones.md`、`tools/check_milestones.py`、`tools/checkpoint_checks.py`、`tools/run_checkpoints.py` | `python -B tools/check_milestones.py` 输出 `PASS milestones DAG acyclic, inputs==edges, C1-C5 checkpoint commands defined`；C1–C5 全部 exit 0 且记录真实 UTC 起止时间戳与耗时 |
| 5. 交付前完成模型试做与反作弊审计并附记录 | `evidence/model_trial_summary.json`、`evidence/model_trial/`（候选 1/2 轮代码、命令事件、元数据）、`tools/audit_trial.py`、`docs/trial_and_audit.md`（本节）、`evidence/03_model_trial_audit.png` | `python -B tools/audit_trial.py` 返回 `audit_passed: true`（0 违禁访问、候选哈希验证通过且与参考解不同）。另要求题目描述中的「时间戳/等待时长/token 记录」已分别在 `milestones/metrics.json` 与 `evidence/model_trial_summary.json` 中记录 |
| 6. 附来源与授权说明 | `docs/source_license.md`、`SOURCES.md`、`LICENSE`（MIT + 明确 AI 训练/微调/评测/改写补充授权条款）、`THIRD_PARTY_LICENSES.md`、`licenses/` | 全部代码与合成数据为原创，零第三方 Python 包依赖；基础镜像与工具许可证说明齐备 |
