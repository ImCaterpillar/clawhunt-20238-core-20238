# Helios Orbital Lab · 参考成品启动说明

## 一键本地运行（零外部依赖 / 完全离线）
在本目录（`02_reference_solution/`）下执行：

```bash
python -m http.server 8765
```

浏览器访问：`http://127.0.0.1:8765/index.html`

## 技术架构
- `index.html`：语义化三栏工作台 + 轨道根数模态表
- `styles.css`：深空指挥中心暗色视觉、CSS Grid 布局、渐变光晕与响应式面板
- `js/data.js`：八大行星 JPL J2000 轨道根数（本地 ES Module 导出，与 `01_task_and_materials/orbital_elements.json` 一致）
- `js/physics.js`：纯函数轨道力学库（牛顿迭代 `solveKepler`、`bodyState` 三维黄道坐标与 vis-viva 速度、`hohmannTransfer` 双脉冲 Δv 与飞行时间、`phaseAngleDeg` / `nextLaunchWindow` 发射窗口数值解算）
- `js/app.js`：Canvas 2D 高清 DPR 渲染循环（太阳光晕、行星、土星环、主小行星带、黄道网格、霍曼转移椭圆与探测器动画）、全部交互事件绑定，以及只读诊断接口 `window.__HELIOS__`

## 核心操作
- 顶栏：暂停/继续、回到今日、重置 J2000、打开八大行星轨道根数总表
- 左栏：时间倍率预设与对数滑杆、指定日期跳转、视觉压缩/线性 AU 比例切换、轨道/标签/小行星带/网格开关、倾角滑杆、分类筛选行星列表
- 中央舞台：点击行星点选中，按住画布上下拖动调整观察倾角，霍曼转移椭圆以琥珀色虚线叠加显示
- 右栏：实时遥测（r、v、ν、M）、霍曼 Δv/TOF 规划与探测器进程滑块、相位角解算与「寻找下一窗口 / 跳至窗口时刻」
