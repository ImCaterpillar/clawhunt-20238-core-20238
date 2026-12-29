# 评分规则说明（订单 #17088）

- Harbor verifier 入口：`bash tests/test.sh`，结果写入 `/logs/verifier/reward.txt`（`1` 或 `0`）。
- 判分包含两层（任一失败即 `reward=0`）：
  1. `tests/verify_harbor.py` 调用独立判分器 `tests/grade.py`：对公开样本 + 10 组隐藏用例（共 11 组），每组在同一 SQLite 数据库上先后以 `TZ=UTC` 和 `TZ=Asia/Shanghai` 运行候选程序两次，逐字段严格比对输出 JSON（含类型检查，布尔与整数不可混同）与 SQLite 表 `bucket_metrics`、`capacity_runs`，并校验输入文件未被修改。
  2. `tests/mutation_harbor.py`：20 个业务/工程代码级变异体必须全部在自身正常 `exit 0` 的前提下被输出或数据库不匹配拒绝。
- 起始工程（nop）直接运行得 `reward=0`；执行 `solution/solve.sh` 部署参考解（oracle）得 `reward=1`。
