# ClawHunt #11846 交付题包 — 墨潮工坊 InkTide Studio（手绘插画动画 · Visual Coding SVG 与动画 · 专家）

本仓库是 ClawHunt **#11846**（内部参考号 **#02835**）的完整原创评测题包。作品为「墨潮工坊 InkTide Studio」——一套纯离线、零外部依赖的手绘钢笔勾线 + 水彩晕染 SVG 动画工作台，包含 3 幅原创插画场景、4 阶段时间轴叙事、3 套主题配色、实时笔触参数调节与独立 SVG 导出。

---

## 1. 题包目录结构（四部分齐全）

```text
.
├── 01_task_and_materials/               # 1. 原始需求与输入素材
│   ├── brief.md                         #   三轮客户委托演进（R0 初始 -> R1 场景/主题扩充 -> R2 导出/a11y）
│   └── materials/
│       ├── reference_spec.json          #   结构化参考规格：时间轴、配色 Token、场景轨迹与导出契约
│       ├── reference_wireframe.svg      #   初始构图参考线稿（纯矢量 SVG 素材）
│       └── storyboard_and_palette.json  #   分镜节奏与色板参数
├── 02_reference_solution/               # 2. 参考成品（可直接运行的完整代码）
│   ├── index.html                       #   三栏创作工作台 UI（含 aria、键盘可达控件）
│   ├── styles.css                       #   主题 CSS 变量、宣纸颗粒、CSS @keyframes
│   ├── js/                              #   7 个原生 ES Module（约 1700 行含 HTML/CSS）
│   │   ├── app.js                       #     入口装配与 window.__inktide 测试接口
│   │   ├── sceneData.js                 #     场景/配色/叙事相位定义
│   │   ├── svgScene.js                  #     原生 SVG DOM 与路径构建器（3 场景）
│   │   ├── animations.js                #     stroke-dashoffset / 水彩晕染 / getPointAtLength 编排
│   │   ├── timeline.js                  #     requestAnimationFrame 时钟
│   │   ├── controls.js                  #     交互控制、快捷键、tooltip、localStorage
│   │   └── exportSvg.js                 #     独立 SVG 序列化与 Blob 下载
│   ├── styles.css
│   └── README.md                        #   一键启动与模块说明
├── 03_acceptance_rubric/                # 3. 验收 Rubric（32 条可判定布尔判据）
│   ├── rubric.json                      #   视觉 / 功能 / 定量 / 合规四维覆盖
│   └── score_rubric.py                  #   自动评分脚本（全 True 退出码 0）
├── 04_source_and_license/               # 4. 来源与授权
│   ├── LICENSE                          #   MIT License
│   └── PROVENANCE_AND_LICENSE.md        #   原创声明与 AI 训练/评测/改写授权说明
├── scenario_identity.json               # 单题专属身份与去重声明
├── verify_uniqueness.py                 # 场景与产品标识一致性校验脚本
├── evidence/                            # 实测证据（1280x800 PNG、独立导出 SVG、clean_verify.log）
└── README.md
```

---

## 2. 快速运行参考成品

无需安装依赖、无需联网：

```bash
cd 02_reference_solution
python -m http.server 8765
# 浏览器访问 http://127.0.0.1:8765/index.html
```

## 3. 一键运行验收脚本

```bash
python -X utf8 03_acceptance_rubric/score_rubric.py
python -X utf8 verify_uniqueness.py
```
`score_rubric.py` 对 32 条判据逐条输出 `[True]` / `[False]`，全部通过时退出码为 `0`。`evidence/clean_verify.log` 记录了 Python Playwright（`headless=True`）真实浏览器点击测试、动画属性时序断言、独立 SVG 导出验证及 0 控制台/页面错误结果。

## 4. 逐条对应订单验收标准（Acceptance Criteria）

| 订单标准 | 本包落实位置与说明 |
| --- | --- |
| **1. 原始需求、输入素材、参考成品、rubric 四部分齐全** | 同仓四目录 `01_task_and_materials/`、`02_reference_solution/`、`03_acceptance_rubric/`、`04_source_and_license/`；`brief.md` 含 3 轮真实委托演进；`materials/` 提供 JSON 规格、色板分镜与原创参考 SVG 线稿 |
| **2. 参考成品能在干净环境启动运行，与原始需求逐条对应，达可交付水准** | 纯原生 HTML5 + CSS3 + ES Modules，零 CDN/零构建步骤；`brief.md` R0/R1/R2 共 15 条子需求均由成品实现并由 32 条 Rubric + Playwright 实测覆盖（`stroke-dashoffset` 勾线、水彩晕染、`getPointAtLength` 轨迹、3 场景、3 主题、6 滑块、导出、tooltip、快捷键、持久化） |
| **3. rubric 对视觉、功能、定量结果各有可判定（是/否）的达标条件** | `rubric.json` 共 32 条布尔判据，明确标注 `visual` / `function` / `animation` / `deliverable` 类别，含定量阈值（如墨线 ≥30 条、代码 ≥900 行、JS 模块 ≥5 个、滑块 6 个、时长 12s 等），配套 Python 脚本真实读取文件判分 |
| **4. 附素材来源与授权说明（覆盖训练并允许改写）** | `04_source_and_license/PROVENANCE_AND_LICENSE.md` 声明所有图形路径与代码 100% 程序化原创、无第三方版权素材，明确授权 AI 模型训练、微调、评测与改写加工；附 MIT `LICENSE` |
| **5. 属指定场景与题型，不与其他单重复** | 专属产品「墨潮工坊 InkTide Studio」、海岸灯塔/窗台香草橘猫/浮世锦鲤三大原创场景、宣纸/靛蓝版画/暮色荧光三套色板；`scenario_identity.json` + `verify_uniqueness.py` 自动核验 |

## 5. SVG 与动画特性清单

- **原生矢量结构**：`viewBox="0 0 1200 760"`，`<title>` + `<desc>` + `role="img"` + `aria-labelledby`，`<defs>` 内含 `linearGradient`、`radialGradient`、`feTurbulence`/`feDisplacementMap` 水彩边缘滤镜、`feDropShadow`、`clipPath`。
- **分层语义 `<g>`**：`layer-bg`（纸底）、`layer-wash`（水彩）、`layer-ink`（墨线）、`layer-detail`（光束/光晕）、`layer-life`（动物/花朵）、`layer-motion`（轨迹引导）、`layer-overlay`（网格/笔尖）。
- **四阶段 12s 时间轴**：
  1. `0.0–4.4s` **起稿勾线**：逐路径计算 `getTotalLength()` 写入 `stroke-dasharray`，`stroke-dashoffset` 随时间从 L 递减到 0；钢笔图标沿 `getPointAtLength(len * progress)` 移动。
  2. `4.4–7.2s` **水彩晕染**：`.wash-shape` 错峰平滑淡入并伴随 0.92→1.0 的浸润缩放。
  3. `7.2–9.2s` **光影生长**：灯塔双锥光束渐亮并绕 `(280, 182)` 旋转。
  4. `9.2–12.0s` **万物呼吸**：帆船、海鸥、蝴蝶、水滴、三尾锦鲤沿各自 `<path>` 轨迹由 `getPointAtLength` + `atan2` 切线角驱动；猫尾正弦摆动、锦鲤尾摆、蝶翼开合、莲花绽放，辅以 CSS `@keyframes` 呼吸微动。
- **独立导出**：`exportSvg.js` 克隆当前帧 SVG，烘焙计算后的 `stroke-dashoffset`、`stroke-width`、`opacity` 为属性并内联 `<style>`，移除编辑态网格与笔尖光标，`Blob` 下载后可独立在浏览器直接打开。
