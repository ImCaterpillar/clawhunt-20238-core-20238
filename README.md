# B5 微信小程序·接口联调题包（ClawHunt #20718）

本仓库是一道完整的「微信小程序·接口联调」工程评测题（困难难度），题材为 **仓配拣货任务小程序**（订单列表 + 拣货详情与扫码回写）。
包含任务说明、带真实病灶的初始 `workspace/`、可独立运行的本地 HTTP Mock 后端、两套不同技术路线的正确实现补丁、独立零依赖验证器（含自研微信小程序运行时沙箱与可控异步竞态模拟）、16 个变异体负向测试、离线 Docker 复现配置以及真实实测证据。

- **零 npm 外部依赖**：前端小程序、Mock 后端、沙箱与 verifier 全部只使用原生 CommonJS 与 Node.js 内置模块（`http`/`https`/`fs`/`vm`/`crypto`/`assert` 等）。无需 `npm install`，完全离线运行。
- **所有素材原创**：MIT License + 明确的 AI 训练与评测授权（见 `LICENSE` 与 `docs/source_license.md`）。

---

## 一、目录结构

```
.
├── TASK.md                         # 任务说明：业务背景、HTTP 契约、全部前端验收契约与约束
├── workspace/                      # 初始工程（含真实病灶，直接跑 verifier 非零退出码失败）
│   ├── project.config.json
│   ├── server/                     # 本地 HTTP Mock 后端（仓配订单、游标分页、ETag/304、幂等键、乐观锁、故障注入）
│   └── miniprogram/                # 微信小程序工程（app.js/json、services、utils、store、pages/orders、pages/detail）
├── solution/
│   ├── reference.patch             # 参考解 1：请求序号防过期 + 指数退避 + Map TTL/ETag 缓存 + Promise 合并与串行链
│   └── alternative.patch           # 参考解 2：上下文 token 失效 + 线性退避(支持 HTTP-date Retry-After) + 按 SKU 队列与桶缓存
├── verifier/
│   ├── wx_simulator.js             # 零依赖微信小程序沙箱：Page/App/getApp/setData(含 a.b[0] 路径更新)/生命周期/事件/真实 HTTP wx.request
│   ├── run_all.js                  # 独立验收器（22 组功能/回归/性能/并发/幂等/防作弊测试，支持 WORKSPACE_DIR）
│   ├── mutants.js                  # 16 个典型作弊/残缺变异体注入器，验证全部被拒绝
│   ├── apply_patch.js              # 纯 Node 标准 unified diff 应用器（无 git 的容器内也能打补丁）
│   └── self_check.js               # 一键自检：初始失败 + git apply/纯JS打补丁两种补丁全过 + 16 变异体全拒
├── rubric/rubric.json              # 评分维度说明（二值通过门槛 + 分组权重参考）
├── evidence/
│   ├── clean_verify.log            # 本地干净环境全流程实跑日志（含退出码、耗时、SHA-256）
│   ├── baseline_fail.log           # 初始 workspace 失败原始输出
│   ├── reference_pass.log          # reference.patch 通过后原始输出
│   ├── alternative_pass.log        # alternative.patch 通过后原始输出
│   ├── mutants.log                 # 16 个变异体拒绝原始输出
│   ├── mutants.json                # 变异测试结构化 JSON 报告
│   └── *.png                       # 由 Python PIL 根据真实日志绘制的终端实测结果图
├── docs/source_license.md          # 素材来源、合成数据与无第三方侵权合规说明
├── Dockerfile                      # node:20-alpine 基础镜像，离线可运行
└── LICENSE                         # MIT 许可证 + AI 训练/评测/改写授权
```

---

## 二、初始病灶说明（为什么初始 workspace 不通过）

初始 `workspace/miniprogram` 保留了联调中期典型真实病灶：
1. `utils/request.js`：无超时兜底、无 503/429 重试，网络丢包直接失败（重试时还会换 `requestId` 导致重复扣减风险）。
2. `services/orderApi.js`：列表缓存 key 只含 `warehouse`（切换状态 Tab 串数据）、无 TTL、忽略 `force`、无并发合并；详情不发 `If-None-Match`、304 处理缺失；写后缓存不失效。
3. `store/orderStore.js`：快速切换 Tab/仓库时慢的旧请求覆盖新列表；`loadMore` 不检查在途请求与 `nextCursor` 导致重复数据和空游标请求；刷新失败后 `refreshing` 永远为 `true`；并发领取重复发单且 409 不回滚服务端状态。
4. `pages/orders/orders.js`：未订阅 `store` 导致跨页数据不同步；Tab/仓库切换误读 `e.detail.value` 而非 `dataset`；下拉失败不调用 `wx.stopPullDownRefresh()`；触底重复触发。
5. `pages/detail/detail.js`：加载失败 `loading` 卡死且产生未捕获 Promise 拒绝；连点领取发多个请求；并发扫码无队列导致旧快照覆盖新数量；未拣齐仍提交且不处理版本冲突 409。

---

## 三、本地一键运行（Node.js 18+ / 20+，推荐 Node 20）

在包根目录执行（Windows PowerShell / macOS / Linux bash 通用）：

```bash
# 1. 直接对初始 workspace 跑 verifier（预期非零退出码，如 1）
node verifier/run_all.js

# 2. 在干净副本上验证参考解补丁（使用 git apply 或纯 Node apply_patch.js）
# Windows PowerShell 示例：
#   git apply 用于 a/workspace/... b/workspace/... 相对路径补丁时，在包含 workspace/ 的目录下执行
```

### 使用内置一键自检脚本（最省事，自动复制干净目录打补丁并验证全部组合）

```bash
node verifier/self_check.js
```
该脚本会在临时目录中复制 `workspace/`，分别验证：
1. 初始 `workspace/` 跑 `verifier/run_all.js` → **退出码非零**；
2. `git apply solution/reference.patch` 与纯 JS `apply_patch.js` → `WORKSPACE_DIR=<临时workspace>` 运行 verifier → **22/22 全过、退出码 0**；
3. `git apply solution/alternative.patch` 与纯 JS `apply_patch.js` → **22/22 全过、退出码 0**；
4. `node verifier/mutants.js` → **16/16 变异体全部被拒绝、退出码 0**。
自检全部满足预期时 `self_check.js` 退出码为 `0`。

### 手动指定 WORKSPACE_DIR

```bash
# Linux / macOS
WORKSPACE_DIR=/path/to/candidate_workspace node verifier/run_all.js
node verifier/mutants.js
```
```powershell
# Windows PowerShell
$env:WORKSPACE_DIR = "D:\path\to\candidate_workspace"
node verifier/run_all.js
Remove-Item Env:\WORKSPACE_DIR
```

---

## 四、Docker 离线复现

镜像基于 `node:20-alpine`，构建过程不执行任何 `npm install`，运行期不需要外网（mock 后端只监听容器/本机回环地址）：

```bash
docker build -t clawhunt-20718-verify .
# 对初始 workspace 运行（预期容器退出码 1，证明初始病灶真实失败）
docker run --rm --network none clawhunt-20718-verify
# 对完整包做自检（初始失败 + 两个补丁全过 + 16 变异体全拒，预期退出码 0）
docker run --rm --network none clawhunt-20718-verify node verifier/self_check.js
```
> 说明：`node:20-alpine` 默认不预装 `git`，因此 `verifier/apply_patch.js` 提供纯 JS 补丁应用器；有 `git` 的环境下 `self_check.js` 会优先同时实测 `git apply`。

---

## 五、两套参考解的差异（证明 verifier 不误杀不同正确实现）

| 模块 | `reference.patch` | `alternative.patch` |
| --- | --- | --- |
| 重试退避 | 指数退避 `120 * 2^n`（上限 3s），支持 `Retry-After` 秒数 | 线性退避 `80 * (n+1)`（支持 `Retry-After` 秒数及 HTTP 日期），内置 `async/await` 重试循环 |
| 列表缓存 | `Map` 按 `warehouse\|status\|limit\|cursor` 键 + `Date.now()` TTL + `inFlightLists` Promise 合并 | 对象字典桶按 JSON 序列化参数键 + `performance.now()` 单调时钟 TTL + `inflight` Map 合并 |
| 详情 304 | `try/catch` 中捕获 `statusCode === 304` 返回 `fromCache: true` | `.catch()` 转成特殊 `{ __notModified: true }` 分支后统一映射返回 |
| Store 防竞态 | 单调递增序号 `listSeq` 判断当前请求是否过期 | 每个请求发放可变 `token` 对象，`setFilters` 时将活动 token 标记 `obsolete` |
| Store 领取去重 | `inFlightClaims` Map 复用同一 Promise | 按订单 `claimQueues` 串行 Promise 链并检查已完成领取状态 |
| 详情扫码防丢更新 | 全局单条 `_scanChain` 串行链 | 按 SKU 维度独立 FIFO 队列 `_queues[skuId]` |

两套实现技术路线明显不同，但均通过全部 22 组功能、并发、幂等与负向完整性测试。

---

## 六、来源与授权

全部代码、Mock 数据、验证器与文档均为本单原创构建，不含真实生产数据、个人隐私或有效凭证。
许可采用 MIT License，并明确授权用于 **AI 模型训练、微调、评测、改写与衍生加工**。详见 [LICENSE](LICENSE) 与 [docs/source_license.md](docs/source_license.md)。
