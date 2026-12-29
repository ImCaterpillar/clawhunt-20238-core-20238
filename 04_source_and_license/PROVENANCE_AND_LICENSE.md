# 素材来源与授权说明（Provenance & License）

## 1. 代码来源
- `02_reference_solution/` 下所有 HTML5、CSS3、JavaScript（`app.js` / `store.js` / `charts.js` / `views.js`）均为本题（ClawHunt 订单 #8626，客户场景 #00344）专属原创编写，未复制或改编任何第三方开源前端模板或看板项目。
- 页面内全部 SVG 图形（品牌 Logo、建筑外立面插画、户型平面示意图、空状态插画、横向柱状图、Donut 环形图、散点图）均由代码参数化生成或手工矢量绘制，不依赖任何第三方图库、图标库、在线字体或图床。
- 零外部运行时依赖：不使用 CDN、不调用任何在线 API、无需 npm install，离线 `python -m http.server` 即可完整运行。

## 2. 数据来源与脱敏声明
- `01_task_and_materials/inputs/` 中的 `listings.json`（48 条）、`agents.json`（6 位）、`clients.json`（8 组）全部由 `generate_seed.py` 使用固定随机种子 `20268626` 程序化合成。
- 城区名称取自通用行政区划称谓；小区名称由常见词组随机组合生成，仅作虚构展示用途，不指向任何真实在售楼盘门牌；经纪人及客户姓名均为虚构；价格、租金、面积、佣金率与热度指标均为模拟数值。
- 不包含真实生产数据、真实个人隐私、有效账号凭证、密钥或任何无权对外交付的第三方内容。

## 3. 授权范围（MIT License）
- 本项目以 **MIT License** 完整授权发布，许可证全文见 `LICENSE`（根目录）及本目录下的 `LICENSE`。
- 明确授权范围覆盖：**AI 模型训练、模型评测（Benchmark / Rubric 打分）、数据清洗与再标注、改写加工、二次创作、合并、发布及商业使用**。
- 使用时保留 MIT 版权声明即可，无任何附加限制。
