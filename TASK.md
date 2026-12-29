# 任务说明：微信小程序订单列表页竞态与渲染性能优化

## 背景
`workspace/` 是一个真实结构的微信小程序订单页模块：
- `miniprogram/pages/orders/orders.js`：订单页 Page 逻辑（`onLoad`、`switchTab`、`onPullDownRefresh`、`loadOrders`）。
- `miniprogram/utils/selector.js`：纯函数视图模型计算（`formatOrders`、`computeStats`）。
- `miniprogram/services/mockApi.js`：可控延迟模拟接口（返回 `{ tab, serverVersion, items }`）。

## 已知病灶
1. **异步竞态覆盖**：用户从「全部」快速切到「待付款」时，慢返回的旧请求（`all`）会覆盖新请求结果，导致 `activeTab` 与 `orders`、`stats` 不一致；同 Tab 连续下拉刷新同样存在旧响应覆盖新响应的问题。
2. **setData 过度调用**：单次 `loadOrders` 发出 4 次 `setData`，且完成阶段拆成 3 次独立 `setData` 触发多次视图层通信。
3. 冗余点击当前 Tab 不应触发无效状态写入。

## 验收要求（由 `verifier/run_all.js` 独立判定）
1. 保持已有功能与接口契约不变：`onLoad(query)` 支持 `query.tab` 初始 Tab；`switchTab(e)` 读取 `e.currentTarget.dataset.tab`；`onPullDownRefresh()` 返回 Promise；`orders` 项含 `id/title/statusText/totalText`；`stats` 含 `count/pendingCount/totalAmount`。
2. 竞态保护：只有最新发出的请求（或最新有效的请求上下文）允许写入 `orders`/`stats`/`loading`；过期响应必须被忽略。可用请求序号、单调 token 或取消机制实现，不限具体方案。
3. 性能优化：一次刷新（从请求开始到响应落地）的 `setData` 调用次数 **≤ 2 次**（加载开始 1 次、完成合并 1 次），响应完成时 `loading` 必须恢复为 `false`。
4. 幂等与边界：点击已激活 Tab 为无操作（0 次 `setData` 且不发起重复覆盖）；空列表统计正确。

## 运行验证
```bash
node verifier/run_all.js
# 指定其他被测目录：
WORKSPACE_DIR=/path/to/workspace node verifier/run_all.js
# Docker 离线验证（默认验证未打补丁的 workspace，预期非零退出码）：
docker build -t wx-b5-check . && docker run --rm --network none wx-b5-check
```
