# 订单 #17088：B4 性能与容量工程·搜索与推荐·困难 Harbor 任务包

本仓库是 ClawHunt 中标订单 **#17088**（`[客户代发] B4 性能与容量工程·搜索与推荐·困难·#08075`）的标准 **Harbor 1.4** 任务交付包。包根目录即标准 Harbor 任务目录（含 `task.toml`、`instruction.md`、`environment/`、`solution/`、`tests/`），并附里程碑拆解与子任务依赖图、检查点可执行断言、时间戳/等待/token 记录、20 个代码级变异测试、独立模型试做与反作弊审计记录、素材来源与授权说明，以及干净 Linux rootfs 实跑证据和图表。

## 1. 任务概述

业务域为**搜索与推荐（Search & Recommendation）在线混合检索服务的性能与容量工程**：
- **ANN 检索质量与成本耦合**：`ef_search` 从离散 `ef_options` 中选择满足 `min_recall_permille` 的最小值，召回率受 `recall_cap_permille` 物理上限约束；目标召回不可达时必须标记 `recall_slo_met=false` 而不是伪装达标。
- **缓存工作集与回源卸载**：热文档工作集换算（KB→MB）、缓存节点数上限 `max_cache_nodes` 与命中率上限 `cache_max_hit_permille` 共同决定缓存命中 QPS 与回源后端 QPS。
- **热点分片倾斜与 ANN 计算权重**：回源 QPS 需按 `skew_permille` 放大、按 `ef_search / ef_ref` 加权为等效负载 `weighted_qps`。
- **分片副本下限、集群容量上限与伸缩速率限制**：节点数同时受利用率 `max_util_permille`、总分片数 `shard_count * (1 + replicas)` 和 `min_nodes`/`max_nodes` 约束；实际在线节点受单桶 `max_scale_out_per_bucket` / `max_scale_in_per_bucket` 限制并逐桶传递 `prev_active`。
- **排队时延 SLO、成本核算与 SQLite 幂等**：P99 时延由 ANN 延迟与随利用率平方增长的排队时延组成；同库在 `UTC` 与 `Asia/Shanghai` 两个时区连续执行两次结果一致、数据库无重复行。

候选程序入口为 `/task/main.py`。起始工程 `environment/starter/` 保留旧版单机房静态模型的跨模块缺陷（`planner.py`、`cache_model.py`、`ann_model.py`、`sizing.py`、`main.py`），直接运行得 `reward=0`（nop）。完整契约与精确整数运算规则见 [`instruction.md`](instruction.md)。

## 2. 目录结构

| 路径 | 说明 |
|---|---|
| `task.toml`、`instruction.md` | Harbor 1.4 配置与完整题面/容量模型公式/JSON + SQLite 契约 |
| `environment/Dockerfile` | 基础镜像 `python:3.12-slim`（零 pip 依赖，仅标准库），部署 `/task` 与 `/task/reference/case.json` |
| `environment/starter/` | 故意保留缺陷的旧版容量规划起始工程（nop 对照） |
| `environment/case.json` | 公开样本（8 个乱序混合负载时间桶，含 `+08:00` 偏移时间） |
| `solution/main.py`、`solution/solve.sh` | Oracle 参考实现与 Harbor oracle 部署脚本 |
| `tests/test.sh`、`tests/grade.py`、`tests/verify_harbor.py` | Harbor verifier（写 `/logs/verifier/reward.txt`）。独立重算 11 组用例（1 公开 + 10 隐藏），每组在 UTC 与 Asia/Shanghai 时区用同一 SQLite 库运行两次，严格校验类型、JSON 字段、SQLite 表及输入不变性 |
| `tests/mutation_harbor.py`、`tests/baseline_ref.py` | 20 个真实代码级变异体（要求变异体自身 `exit 0` 且因输出/SQLite 不匹配被拒绝，崩溃不算击杀） |
| `tests/hidden_cases/h01_..._h10_*.json` | 10 组隐藏边界用例（超容量突发、召回率上限不可达、分片下限约束、冷启动扩容受限、缩容速率限制、时区乱序、缓存饱和、2.6 倍热点倾斜、交替负载、空桶列表） |
| `milestones/` | `plan.md`、`dag.json`（M1–M5 有向无环依赖图）、`checkpoints.json`、`metrics.json`（C1–C5 实跑 UTC 时间戳与耗时） |
| `tools/` | `check_milestones.py`（DAG 一致性/无环检查）、`checkpoint_checks.py`（C1–C5 断言）、`run_checkpoints.py`（带时间戳记录的检查点执行器）、`audit_trial.py`（反作弊复扫）、`local_verify.py`（离线一键自检）、`clean_chroot_verify.py`（干净 Linux rootfs Harbor 路径复验） |
| `evidence/` | `clean_verify.log`（干净 rootfs 中 nop=0 / oracle=1 / 20 变异体全拒绝实跑日志）、`mutation_summary.json`、`model_trial_summary.json`、`audit_results.json`、3 张 PIL 实绘证据 PNG |
| `docs/` | `milestones.md`、`trial_and_audit.md`（含模型试做与反作弊审计记录 + 验收标准映射）、`source_license.md`（来源、MIT 与 AI 训练/评测/改写授权） |

## 3. 一键验证

### 方式 A：Harbor 1.4 官方 CLI（在具备 Docker 守护进程的环境）
```bash
harbor run --path . --agent oracle --jobs-dir /tmp/h17088-jobs --job-name oracle-17088 --n-concurrent 1 --max-retries 0 --yes
harbor run --path . --agent nop    --jobs-dir /tmp/h17088-jobs --job-name nop-17088    --n-concurrent 1 --max-retries 0 --yes
```
预期：oracle `reward = 1.0`，nop `reward = 0.0`。

或在已构建的任务容器内（`docker build -t clawhunt-17088-verify:local environment`）运行 Harbor 等价脚本：
```bash
docker run --rm --network none -v "${PWD}:/pkg:ro" clawhunt-17088-verify:local bash /pkg/verify.sh
```

### 方式 B：本地离线自检（纯 Python 标准库，无需 Docker）
```bash
python -B tools/local_verify.py
python -B tools/run_checkpoints.py   # 依次执行 C1-C5 并写入真实时间戳到 milestones/metrics.json
```

### 方式 C：Linux 干净 rootfs chroot 复验（本交付实测方式）
本机构建期间 Docker Desktop 的 `docker-desktop` WSL 发行版数据盘挂载失败（HCS/WSL2 `E_ACCESSDENIED`），守护进程无法启动；因此交付包提供并在 WSL2 Linux 上用 `tools/clean_chroot_verify.py` 在 `unshare -Urm` 挂载命名空间的干净 tmpfs rootfs 中实测：按 `environment/Dockerfile` 将起始工程放入 `/task`、`case.json` 放入 `/task/reference/case.json`，真实执行 `bash /tests/test.sh`（NOP）与 `sh /solution/solve.sh && bash /tests/test.sh`（Oracle），读写标准 `/logs/verifier/reward.txt`。实测 **NOP reward=0、ORACLE reward=1（11/11 用例通过）、20/20 变异体全部以 exit 0 运行后被判分拒绝**。完整输出见 [`evidence/clean_verify.log`](evidence/clean_verify.log)。

## 4. 验收标准对照与授权

6 条验收标准逐条对应交付文件与验证证据见 [`docs/trial_and_audit.md`](docs/trial_and_audit.md) 与 [`rubric/rubric.json`](rubric/rubric.json)。
来源与授权（含明确覆盖 **AI 模型训练、微调、评测、基准测试与改写加工** 的授权条款）见 [`docs/source_license.md`](docs/source_license.md)、[`SOURCES.md`](SOURCES.md)、[`LICENSE`](LICENSE) 与 [`THIRD_PARTY_LICENSES.md`](THIRD_PARTY_LICENSES.md)。所有业务数据均为合成虚构数据，不含真实生产数据、个人隐私或凭证。
