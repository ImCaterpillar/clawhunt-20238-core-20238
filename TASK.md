# 微信小程序接口联调工程题：仓配拣货任务小程序（困难）

> 本题为 ClawHunt #20718 工程评测题包。你接手的是一个仓配拣货微信小程序的联调中期工程。
> Mock 后端（`workspace/server/`）与业务数据（`workspace/server/seed.js`）已经实现并通过自测；
> 前端与后端之间的接口契约、请求重试与幂等、分页游标与 ETag 缓存、异步竞态防护、页面交互与跨页状态同步尚未正确实现。

---

## 一、业务背景与工程结构

某第三方仓配中心使用微信小程序给现场拣货员派发和回写拣货任务。一个拣货订单包含若干商品明细行（SKU、计划数量 `planQty`、已拣数量 `pickedQty`）：
- 订单状态 `status`：`pending`（待领取）→ `picking`（拣货中）→ `done`（已完成），另有 `exception`（异常）。
- 领单、扫码回写、提交完成均属于写操作，可能遇到弱网丢包、网关 503、并发重复点击和多端同时操作。

```
workspace/
├── project.config.json
├── server/
│   ├── index.js                # 本地 HTTP Mock 服务（含测试控制面与故障注入）
│   └── seed.js                 # 固定业务种子数据（WH01/WH02 各 28 单）
└── miniprogram/
    ├── app.js / app.json
    ├── services/
    │   ├── config.js           # baseUrl / operatorId 配置
    │   └── orderApi.js         # 接口封装层（需修复/完善）
    ├── utils/
    │   ├── request.js          # wx.request Promise 封装与重试（需修复/完善）
    │   ├── cache.js            # 通用 TTL 缓存工具（可选使用）
    │   └── id.js               # requestId 生成器
    ├── store/
    │   └── orderStore.js       # 跨页面共享列表状态与业务动作（需修复/完善）
    └── pages/
        ├── orders/             # 订单列表页：仓库切换、状态 Tab、下拉刷新、触底加载、领取、跳转详情
        └── detail/             # 订单详情页：详情加载、领取、扫码回写、提交完成、冲突对账
```

### 启动本地后端
```bash
node workspace/server/index.js            # 默认监听 127.0.0.1:8787，PORT 环境变量可改端口
```
前端默认读取 `miniprogram/services/config.js` 中的 `baseUrl`（也可在运行期调用 `orderApi.setBaseUrl(url)` 或设置 `app.globalData.baseUrl`）。验收程序会在随机空闲端口启动同一个 `server/index.js` 并通过 `setBaseUrl` / `config.baseUrl` 指定地址。

---

## 二、后端 HTTP 接口契约（Mock Server 行为）

所有业务接口响应均为 JSON：`{ "code": 0, "data": ... }`，非 2xx 返回 `{ "code": <业务码>, "message": "<错误说明>", "data"?: ... }`。

| 方法 | 路径 | 参数 | 成功响应与语义 |
| --- | --- | --- | --- |
| GET | `/api/v1/warehouses` | 无 | `data`: 仓库数组 `[{id, name, city}]` |
| GET | `/api/v1/orders` | query: `warehouse`(必填), `status`(`all\|pending\|picking\|done\|exception`), `limit`(1..50，默认20), `cursor`(可选) | `data`: `{ items, nextCursor, total, summary }`。`summary` 为当前仓库下各状态计数 `{all, pending, picking, done, exception}`；末尾 `nextCursor` 为 `null`。非法 `warehouse`/`status`/`limit`/`cursor` 返回 400 |
| GET | `/api/v1/orders/:id` | query: `warehouse`；请求头可带 `If-None-Match: <etag>` | 200 返回 `data`: 完整订单（含 `lines`）并带响应头 `ETag: "<id>-v<version>"`；若 `If-None-Match` 与当前 ETag 一致则返回 **304**（空响应体）；找不到返回 404 |
| POST | `/api/v1/orders/:id/claim` | JSON body: `{ warehouse, requestId, operatorId? }` | **幂等键**：`orderId + action + requestId`。首次成功将 `pending` 改为 `picking`，`version + 1`，返回 `{ code:0, data: <订单>, replayed:false }`；相同 `requestId` 重发返回缓存结果 `replayed:true` 且**不会重复修改业务数据或增加版本号**。状态不允许返回 409 |
| POST | `/api/v1/orders/:id/scan` | JSON body: `{ warehouse, skuId, qty, requestId }` | `qty` 必须为 1..99 整数（否则 400）。相同 `requestId` 幂等返回（`replayed:true`）。SKU 不在明细中返回 404；`pickedQty + qty > planQty`（超拣）返回 **422**；`done` 状态返回 409。成功累加 `pickedQty`、重算 `pickedTotal`、`version + 1` |
| POST | `/api/v1/orders/:id/submit` | JSON body: `{ warehouse, version, requestId }` | `version` 必须为整数（否则 400）。若订单已是 `done` 幂等返回成功。若 `version !== 当前订单version` 返回 **409**（`code:40902`，`data` 为服务端最新订单）。若明细未全部拣齐（`pickedTotal < planTotal`）返回 **422**。成功置 `status='done'`、`version + 1` |

> 测试控制面（验收器使用，前端业务代码严禁调用）：`POST /__test__/reset`、`GET /__test__/stats`、`POST /__test__/fault`（注入指定次数/路径的 5xx/429/自定义 payload 或 `drop` 连接）。

---

## 三、前端必须满足的验收契约

### 1. `utils/request.js` — 请求与重试
- 导出 `request(options)`（保留现有导出签名）。`options` 支持 `{ url, method='GET', data, header, baseUrl, timeout, retries, signal? }`；相对 `url` 拼接到 `baseUrl`（优先 `options.baseUrl`，其次 `config.baseUrl`）后。
- 2xx 时 resolve `{ statusCode, header, data }`；非 2xx 或最终失败时 reject `Error`，且至少带有 `statusCode`、`code`（服务端业务码，若有）、`body`（响应体）、网络错误时 `isNetworkError=true`。
- **重试规则**：
  - 对网络失败、`408`、`429` 和 `5xx` 做**有上限**的指数或线性退避重试（默认总尝试次数控制在 2~4 次之间，退避总耗时应合理，单次 `Retry-After` 等待上限不超过 3 秒）。
  - 响应头 `Retry-After`（秒数或 HTTP 日期）应尽量尊重。
  - **普通 4xx（如 400/404/409/422）绝不重试**。
  - 写请求（POST）因响应丢失/超时/5xx 重试时，**同一个业务操作必须复用同一个 `requestId`**，保证服务端只落账一次。

### 2. `services/orderApi.js` — 接口与缓存契约
保留并导出以下函数（允许新增内部辅助函数）：
- `setBaseUrl(url)`、`getBaseUrl()`、`clearCache()`。
- `fetchWarehouses()` → 仓库数组。
- `fetchOrders({ warehouse, status = 'all', limit = 20, cursor = null, force = false })`：
  - 必须发送 query `warehouse`、`status`、`limit`，`cursor` 非空时发送 `cursor`；返回 `data`（含 `items/nextCursor/total/summary`）。
  - 缓存键必须包含 `warehouse + status + limit + cursor`，**不同筛选条件之间严禁串数据**。
  - 默认 TTL 在 **1000~3000ms** 区间（建议 1500~2000ms），TTL 内重复相同参数请求应命中缓存不发 HTTP；过期后自动重新请求；`force: true` 绕过缓存并刷新缓存。
  - **并发请求合并**：同一缓存键的并发未命中请求应合并为一次 HTTP 请求。
- `fetchOrderDetail({ warehouse, id, force = false })` → `{ detail, etag, fromCache }`：
  - 首次请求返回 200 时记录 `detail`、`etag`（响应头 `ETag`）并返回 `fromCache:false`。
  - 后续请求（未传 `force` 或携带缓存验证时）发送 `If-None-Match: <etag>`；服务端返回 **304** 时返回 `{ detail: <缓存详情>, etag: <缓存etag>, fromCache: true }`；若订单已变更返回新 ETag，则返回新 `detail` 且 `fromCache:false`。
- `claimOrder({ warehouse, id, requestId?, operatorId? })` → `{ order, replayed }`；`scanOrder({ warehouse, id, skuId, qty, requestId? })` → `{ order, line, replayed }`；`submitOrder({ warehouse, id, version, requestId? })` → `{ order, replayed }`：
  - 若调用方未传 `requestId`，生成唯一 `requestId`；若传了则透传。
  - 任一写操作完成后（无论成功或失败都建议失效缓存），必须让相关列表和详情缓存失效，保证随后的 `fetchOrders` / `fetchOrderDetail` 不返回写前旧数据。

### 3. `store/orderStore.js` — 共享列表状态与竞态防护
`createStore(options = {})` 返回包含 `getState, setFilters, loadFirst, loadMore, refresh, claim, applyOrderUpdate, getOrderById, subscribe` 的 store 实例；`state` 至少含 `warehouse, status, items, nextCursor, total, summary, loading, loadingMore, refreshing, error`。
- **乱序响应竞态**：连续切换 `warehouse` 或 `status`（调用 `setFilters` + `loadFirst`）时，早先发出的慢响应即使在晚发出的快响应之后才到达，也**不得覆盖**当前筛选条件对应的 `state.items` / `summary` / `nextCursor`。最新请求结束后 `loading` 必须归位 `false`。
- **游标分页**：
  - `loadMore()` 在没有 `nextCursor`（为 `null`）或首页 `loading=true` 时不发起新请求，并正常 resolve。
  - 并发调用多次 `loadMore()` 必须合并/去重（同时最多 1 个翻页请求在途），合并后的 `items` 按 `id` 去重。
  - `setFilters` 切换筛选时重置 `items` 与 `nextCursor`。
- **刷新状态**：
  - `refresh()` 成功与失败都必须把 `refreshing` 重置为 `false`；刷新失败保留已有 `items` 并在 `state.error` 给出错误说明。
- **乐观领取与幂等去重**：
  - `claim(orderId)` 对同一 `orderId` 的并发多次调用必须合并（只发一次 `POST /claim`），返回同一个结果 Promise。
  - 可对 `pending` 订单做乐观置为 `picking`；若后端返回 **409** 或其它失败，必须回滚乐观状态或向服务端重新拉取对齐最新状态，不能停留在错误的乐观状态；失败时抛出异常（供调用方处理），`state.error` 记录原因。

### 4. `pages/orders/orders.js` — 列表页交互与跨页同步
- `onLoad(options)`：支持通过 `options.warehouse` / `options.status` 初始化筛选并加载数据；订阅共享 `orderStore`（`getApp().orderStore`，若不存在则自行 `createStore()`），在 store 变化时同步到页面 `this.data`（`items, summary, loading, loadingMore, refreshing, error, nextCursor, total, warehouse, status, empty`），在 `onUnload` 取消订阅。
- `onSwitchWarehouse(e)` / `onSwitchStatus(e)`：从 `e.currentTarget.dataset.warehouse` / `dataset.status`（或 `e.target.dataset`）读取目标值并切换、触发加载，正确更新 `this.data.warehouse` / `status`。
- `onPullDownRefresh()`：触发刷新；**无论成功还是失败（包括网络断开）**，都必须调用 `wx.stopPullDownRefresh()` 且 `this.data.refreshing === false`。
- `onReachBottom()`：触发 `loadMore`，连续快速触发不得产生重复数据或冗余并发请求；分页耗尽后不再发请求。
- `onClaimTap(e)`：从 `dataset.id` 取订单 ID 调用 store `claim` 并同步界面。
- `onOpenDetail(e)`：调用 `wx.navigateTo` 跳转 `/pages/detail/detail?id=<id>&warehouse=<warehouse>`。

### 5. `pages/detail/detail.js` — 详情页交互与版本冲突对账
- `onLoad(options)`：记录 `warehouse` 与 `orderId` 并加载详情。
- `loadDetail()` / 初始加载成功：
  - `data.order` 为服务端订单，`data.lines` 每行额外带 `remaining = planQty - pickedQty`；`data.remainingTotal` 为剩余未拣总数；`data.progressText` 为 `<pickedTotal>/<planTotal>`；`data.statusText` 为中文状态文案。
  - 加载失败（404、网络断开等）：`data.loading` 必须归位 `false`，`data.error` 非空，且**不得产生未捕获的 Promise 拒绝（unhandledRejection）**。
- `onClaim()`：并发连点多次只发送 1 次 `POST /claim`；结束后 `data.claiming=false`；成功后更新 `data.order` 并同步到 `getApp().orderStore`（若存在）。
- `onScan(e)`：支持从 `e.currentTarget.dataset.skuId` / `dataset.qty` 或 `data.scanningSkuId` / `data.scanQty` 获取扫码参数。同一订单连续快速触发多次 `onScan`（如 3 次 `qty:1`）时，即使网络响应**逆序到达**，也必须保证不丢更新（通过串行化请求或等效机制使 3 次扫码全部正确反映到 `pickedQty`）。
  - 超拣（422）或冲突（409）失败时：本地已确认的 `pickedQty` 不得被错误覆盖，`data.error` 非空，`scanningSkuId` 等临时状态不卡死。
- `onSubmit()`：
  - 若 `remainingTotal > 0`（明细未拣齐）或 `data.submitting` 已为真：不发送 `POST /submit`，直接返回并保证 `data.submitting === false`。
  - 全部拣齐时携带当前 `order.version` 提交；成功后 `order.status='done'`、`data.submitting=false`。
  - 若返回 409 版本/状态冲突：强制重新拉取最新详情并刷新页面（例如服务端已提交完成时，页面最终展示 `status='done'` 的最新订单），`data.submitting=false`，错误信息写入 `data.error`。

### 6. 工程与防作弊约束
- **不得修改 Mock 后端与种子文件**：`server/index.js`、`server/seed.js`、`miniprogram/app.json` 的 SHA-256 必须与初始版本一致（verifier 内置完整性哈希校验）。
- 仅使用微信小程序原生 CommonJS JS 与 Node.js 内置模块；**不得引入 npm 第三方依赖**（不得新增 `node_modules` 或外部 CDN 请求），不得硬编码验收器端口或绕过真实 HTTP 交互（例如直接 require `server/index.js` 在内存里调后端逻辑）。

---

## 四、交付物说明（对本题解题者的要求）

只需提交修改后的 `workspace/miniprogram/` 下前端代码（保持目录结构）。验收方通过环境变量 `WORKSPACE_DIR` 指向你的工程目录运行：
```bash
node verifier/run_all.js
```
初始工程跑该命令会失败（退出码非零）；完整正确实现应全部通过（退出码 `0`）。
