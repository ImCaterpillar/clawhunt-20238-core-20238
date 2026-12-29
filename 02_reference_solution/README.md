# 栖岸房产 EstateAtlas 参考成品说明

## 一键离线启动

无需 `npm install`、无需外网、无 CDN 依赖：

```bash
cd 02_reference_solution
python -m http.server 8765
```

浏览器访问 `http://127.0.0.1:8765/` 即可。ES Module 需经 HTTP 协议加载（推荐上述方式；部分现代 Chromium 亦支持 localhost file 加载）。

## 模块结构

- `index.html`：应用外壳、左侧墨绿品牌导航、顶部全局搜索与导入导出操作栏、页脚合规声明。
- `styles.css`：完整设计系统（CSS 变量、响应式 Grid、状态徽章、卡片、抽屉、弹窗、Toast 与过渡动效）。
- `js/seed.js`：由 `01_task_and_materials/generate_seed.py` 生成的固定种子数据（54 套房源 + 28 位客源 + 6 板块字典）。
- `js/engine.js`：纯函数领域引擎（五维匹配、佣金三级拆账、等额本息/等额本金按揭、多维筛选排序、JSON 导入校验、CSV 编码）。
- `js/store.js`：集中状态管理与 `localStorage` 持久化（房源列表、收藏、客户阶段、操作日志、视图偏好）。
- `js/charts.js`：原生 SVG 图表渲染（板块均价条形图、状态环形图、总价直方图、近6月价格轨迹、按揭剩余本金曲线）。
- `js/icons.js`：内联原创 SVG 图标库与程序化楼栋立面插画生成器。
- `js/views.js`：四大视图、房源详情抽屉、客户 Top8 匹配抽屉与导入弹窗模板渲染。
- `js/app.js`：事件委托、键盘快捷键（`/`、`Esc`）、文件下载与导入解析、应用内 Toast 通知。

## 数据重置

右上角「导入数据」弹窗内点击「恢复出厂 54 套种子数据」，或清空浏览器 localStorage 后刷新即可。
