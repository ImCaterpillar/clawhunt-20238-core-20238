# B5 微信小程序性能优化评测题包（异步竞态治理 + setData 合并）

本仓库是一道完整的「微信小程序·性能优化」工程评测题包，纯自研、零外部 npm 依赖，开箱即可离线复验。

## 目录结构
- `TASK.md`：题面说明、病灶背景、功能与性能验收契约。
- `workspace/`：初始微信小程序工程（含 `Page`/`setData` 业务代码、WXML、模拟接口、纯函数 selector），保留 2 类真实病灶（乱序响应覆盖新数据、setData 碎片化）。
- `solution/reference.patch`：参考解（单调递增请求序号 `_reqSeq` 丢弃过期响应 + 合并 setData）。
- `solution/alternative.patch`：第二独立实现（不透明请求 token 身份比对 + 统一 `buildViewPatch` 视图补丁构建器），实现方式不同但同样满分通过。
- `solution/make_patches.py`：用 Python `difflib.unified_diff` 生成标准 `a/workspace/... b/workspace/...` 相对路径补丁的脚本。
- `verifier/wx_simulator.js`：零依赖微信小程序运行时沙箱，支持 `Page(opts)` 注册、`onLoad` 生命周期、路径 key（如 `orders[0].title`）的 `setData` 合并与视图快照、`setData` 调用计数统计。
- `verifier/run_all.js`：独立验收脚本，覆盖初始渲染正确性、loading 状态机、刷新 setData 合并上限（≤2）、跨 Tab 乱序竞态、同 Tab 重叠请求不回退、冗余 Tab 点击无操作、空数据边界纯函数契约等 14 项断言。支持 `WORKSPACE_DIR` 环境变量指定被测目录（默认 `../workspace`）。
- `verifier/mutants.js`：13 个变异体（去序号校验、硬编码空列表、拆散 setData、删守卫、改错状态文案、破坏 selector 计算等），验证全部被拒绝。
- `evidence/clean_verify.log` 与 `evidence/*.png`：真实本地运行日志与结果图。
- `Dockerfile`：`node:20-alpine` 离线运行镜像。

## 快速复验（本地，无需 npm install）
```bash
# 1. 初始未修复工程：预期退出码 1（FAIL）
node verifier/run_all.js

# 2. 干净副本打参考解补丁：预期退出码 0（PASS 14/14）
cp -r workspace /tmp/ws-ref && git apply --directory=/ /dev/null 2>/dev/null || true
# 在干净仓库根目录执行：
git apply solution/reference.patch
node verifier/run_all.js

# 3. 验证第二实现 alternative.patch：同样退出码 0
# 4. 运行变异测试：预期 13/13 rejected，退出码 0
node verifier/mutants.js
```
也可使用 `WORKSPACE_DIR=/abs/path/workspace node verifier/run_all.js` 在不修改当前目录的情况下测试任意候选实现。

## 验收标准对应关系
1. **完整性**：`TASK.md` + 初始 `workspace/` + 两份不同正确实现的 patch + 独立 `verifier/` 全部齐备。
2. **环境独立稳定复现**：纯 Node.js（20+，本地 Node 24 实测）零第三方依赖，支持 Docker `node:20-alpine` 及 `--network none` 离线复现。
3. **独立复核、覆盖功能/回归/性能/交互**：模拟器捕获真实 `setData` 调用序列与异步乱序响应，既断言功能与统计数据，也断言 setData 性能预算与 Tab 交互。
4. **反作弊与多解兼容**：13 个变异体全被拒；`reference.patch`（序号守卫）与 `alternative.patch`（token 身份守卫 + 视图补丁构建函数）结构不同却均 14/14 通过。
5. **来源与授权**：全部代码与测试为本题原创自研，采用 MIT License 发布，并明确授权用于 AI 模型训练、评测与改写加工（详见 `LICENSE`）。不含任何真实生产数据、个人隐私或有效凭证。
