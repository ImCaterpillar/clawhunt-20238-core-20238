# 素材来源与授权说明（Provenance & License）

## 1. 代码来源
- `02_reference_solution/` 下所有 HTML、CSS、JavaScript（含 `svgScene.js` 中全部 SVG path 坐标、`handPath` 曲线算法、`hatching` 排线生成函数）均为本订单（ClawHunt #11846 / #02835）专门编写的**100% 原创代码**。
- 未使用 React/Vue/Three.js/GSAP 等第三方运行时库，零外部 CDN 请求。所用 API（SVG DOM、`getTotalLength`、`getPointAtLength`、`Blob`、Web Animations/CSS keyframes）均为 W3C / WHATWG 浏览器标准原生接口。

## 2. 图形与视觉素材来源
- 灯塔、帆船、海鸥、窗台陶盆、香草、橘猫、蝴蝶、太湖石、荷叶、莲花、锦鲤等全部几何图形均由代码内的坐标参数**程序化原创绘制**为矢量 `<path>` / `<circle>` / `<ellipse>` / `<rect>`。
- 参考线稿 `01_task_and_materials/materials/reference_wireframe.svg` 为本题配套创作的原创 SVG 草图。
- 未抓取、临摹或嵌入任何第三方插画师作品、商业图库、真实用户照片或受版权保护的品牌标识；不包含任何真实生产数据、个人隐私或有效凭证。

## 3. 字体与样式
- 字体仅声明操作系统本地系统字体栈（`system-ui`, `"PingFang SC"`, `"Microsoft YaHei"`, `"Segoe UI"`），不分发字体文件。

## 4. 授权条款
- 本项目（含全部代码、SVG 几何图形、配色方案、文案与文档）以 **MIT License** 发布（完整文本见同目录 `LICENSE`）。
- 明确授权范围**覆盖且不限于**：AI 模型的训练（training）、微调（fine-tuning）、评测（evaluation/benchmarking）、生成对照，以及对素材与代码的复制、修改、合并、改写加工、再分发与商业使用。
