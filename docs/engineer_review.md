# Verifier 独立设计复核与验收标准映射说明

## 一、验收标准（Acceptance Criteria）逐条映射

订单 #20718 的验收标准共 5 条，逐条对应交付文件与可复验命令如下：

| 验收条款 | 交付内容 | 本地/容器复核命令 | 预期结果 |
| --- | --- | --- | --- |
| **1. 一道完整的「微信小程序·接口联调」题：任务说明、初始 workspace、参考解、verifier 齐全** | `TASK.md`（完整 HTTP 契约 + 前端 6 类验收契约 + 防作弊约束）、`workspace/`（Mock HTTP 服务 + 种子数据 + 小程序双页面/状态层/请求层，内置真实病灶）、`solution/reference.patch` 与 `solution/alternative.patch`（两条不同技术路线）、`verifier/`（沙箱 + 22 组动态测试 + 16 变异体） | `node verifier/run_all.js` | 初始 workspace 退出码非零（实测 1，19 项失败 + 未捕获拒绝被捕获） |
| **2. 环境能独立启动并稳定复现** | 全部使用 Node.js 内置模块，零 `npm install`；`Dockerfile`（`node:20-alpine`）与纯 JS 补丁器 `verifier/apply_patch.js` 使无 git 的离线容器也可完整跑自检；本地 `server/index.js` 支持随机端口 `0` 绑定 | `node verifier/self_check.js`；`docker build -t clawhunt-20718-verify .`（在 Docker 可用环境下） | 自检全部满足预期退出码 0；同一测试在本地连续多轮全过（实测 22/22 稳定 PASS） |
| **3. verifier 由工程师独立设计复核，覆盖功能与回归，含正确性检查，适用时含性能/交互** | `verifier/` 完全独立编写，不 import 参考解业务代码；模拟器 `wx_simulator.js` 独立实现 `Page`/`App`/`getApp`/`setData` 路径语法与 `wx.request` HTTP 桥接；工程师复核意见见下文第二节 | `node verifier/run_all.js` + `verifier/mutants.js` | 覆盖 A~F 六组 22 项测试（功能、回归、并发竞态、幂等、缓存一致性、重试性能预算、页面交互、跨页同步、未捕获 Promise 拒绝、后端文件 SHA-256 完整性） |
| **4. 不完整实现与规避测试不通过；不同正确实现均通过** | 初始不完整实现 + 16 个变异体（含篡改 Mock 后端、跳过队列、去掉 requestId 幂等复用、缓存键污染等作弊/残缺实现）全部被拒；`reference.patch` 与 `alternative.patch` 实现思路显著不同却双双通过 | `node verifier/self_check.js` | `reference.patch` = 22/22 PASS；`alternative.patch` = 22/22 PASS；16/16 变异体非零退出被拒 |
| **5. 附来源与授权说明** | `LICENSE`（MIT + 追加 AI 训练/微调/强化学习/评测/改写授权中英文条款）、`docs/source_license.md`（来源追溯、合成数据与无隐私/凭证声明） | 阅读 `LICENSE` 与 `docs/source_license.md` | 权利链条清晰、允许商业评测与模型训练改写 |

## 二、Verifier 设计复核要点（防误杀与防放水）

1. **真实网络链路而非内存桩**：`wx_simulator.js` 的 `wx.request` 通过 Node `http` 模块真实请求 `server/index.js`（监听 `127.0.0.1` 随机空闲端口），因此重试、ETag/304、`requestId` 幂等、`Retry-After`、HTTP 状态码处理都在真实 HTTP 栈上发生。网络丢包场景通过 `sim.transportHook` 在真实请求已到达服务端并提交后向客户端注入网络失败，精确模拟“服务端已落账但响应丢失”的真实接口联调故障。
2. **乱序竞态可复现**：通过 `sim.routeDelays` 对特定 query（如 `status=pending`）注入 200ms 延迟、`status=done` 注入 10ms 延迟，强制早发请求晚到。详情扫码同理，对前 3 个 `/scan` 响应分别注入 160/80/5ms 延迟，强制并行无队列方案出现快照回退。
3. **性能与延迟预算（适用时含性能/交互）**：
   - 分页加载数量上限与游标耗尽零请求（避免全表拉取或死循环拉取）；
   - 重试次数上限（持久 503 时 HTTP 尝试次数必须在 2~6 次之间，且总耗时 < 10s），防止无界重试打爆后端；
   - 缓存 TTL 窗口（1000~3200ms 区间内测试 TTL 过期与 TTL 内命中）与并发请求合并（相同并发请求只允许 1 个 HTTP 在途）。
4. **交互与跨页一致性**：检查 `dataset` 事件读取（模拟微信 `bindtap` 的 `currentTarget.dataset`）、`wx.stopPullDownRefresh()` 调用次数、`wx.navigateTo` URL 参数、页面 `subscribe` 共享 store 后外部更新同步到 `page.data`。
5. **防篡改与防作弊**：
   - 对 `server/index.js`、`server/seed.js`、`miniprogram/app.json` 做 SHA-256 比对；
   - 扫描 `miniprogram/**/*.js` 不得引用 `node_modules` 或第三方包；
   - 捕获 `unhandledRejection`，异步生命周期抛出未处理拒绝同样判失败；
   - `mutants.js` 中 16 个变异体均基于已通过参考解打补丁生成，每个变异体只引入一个缺陷，确保拒绝原因精准对应被测契约，而非因补丁无法应用或环境损坏而“假拒绝”。
6. **允许等价实现**：不强制要求特定内部变量名或固定代码结构，所有断言均针对外部可观察行为（HTTP 请求日志、响应结果、store.getState()、page.data、wx 调用日志）。

## 三、实测环境说明

- 本地实测环境：Windows 11 x64、Node.js v24.16.0（验证器仅使用 Node 20 已具备的语法与内置 API，与 `node:20-alpine` 兼容）、Python 3.12.3、git 2.36.1。
- 本机 Docker Desktop Linux 引擎守护进程在构建时段未运行（`docker info` 连接命名管道失败），故未在本机启动容器进程；容器交付物使用 `node:20-alpine` 且零 npm 安装依赖，验证器中的 `apply_patch.js` 与 `self_check.js` 已专门支持无 `git` 的纯净 alpine 容器离线一键自检。
