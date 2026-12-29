# 素材来源与授权说明 · PROVENANCE AND LICENSE

## 1. 来源追溯（Provenance）
本交付包（ClawHunt 订单 #13487，场景标识 `#04476`）全部内容为本次订单**单题专属原创制作**，由前端仿真工程师与物理建模流程从零编写与生成：

- **代码（HTML/CSS/JS/Python）**：
  - `02_reference_solution/` 下 `index.html`、`styles.css`、`engine.js`、`app.js` 均为本次原创编写，不复制任何第三方开源仓库代码。
  - `03_acceptance_rubric/score_rubric.py` 与 `verify_uniqueness.py` 为本次原创自动化测试脚本，仅调用 Python 标准库与本机已安装的 `playwright` 库。
  - `01_task_and_materials/materials/generate_reference_data.py` 为独立编写的纯 Python 标准库数值积分基准脚本。
- **图形与视觉素材**：
  - `01_task_and_materials/materials/ballistic_reference_schematic.svg` 为本单原创手工编写的 SVG 设计示意图（地形轮廓、弹道曲线、HUD 面板均为代码生成几何图形，不含任何外部图片、照片、字体文件或第三方插画）。
  - `evidence/*.png` 为本单在本地 Chromium 浏览器中运行参考成品时**实时截取的真实渲染画面**（1280×800），非网络图片或旧单复制截图。
- **数据与物理常数**：
  - 重力加速度 `g = 9.80665 m/s²`、海平面标准空气密度 `ρ0 = 1.225 kg/m³`、大气标高 `H = 8500 m` 均为物理学公有领域通用常数。
  - `ballistic_reference_table.json` 中的射程、射高、飞行时间等数值均由随附的 `generate_reference_data.py` 独立积分计算得出，可完整复算，不含任何真实军事生产数据、客户内部数据或个人隐私。

## 2. 权利与合规保证
- 本包不含真实生产数据、有效凭证、API Key、个人隐私信息或无权对外交付的第三方内容。
- 不依赖任何外部 CDN 脚本或远程字体，完全可离线运行，杜绝第三方许可证污染。
- 场景与题材为通用物理教学/工程可视化仿真（抛体运动与大气阻力），与平台其他已交付订单（如灯塔纸飞机、电商、迷宫等）在题材、视觉、交互与标识上完全不重复。

## 3. 许可证（MIT License）与训练/评测/改写授权

MIT License

Copyright (c) 2026 ATLAS-9 Ballistic Simulation Contributors (ClawHunt Order #13487 Original Work)

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

### 明确补充授权（AI 数据用途）
著作权人明确授权：本交付包内的全部代码、SVG 素材、JSON 数据、文档、rubric 与截图证据，均可用于 **人工智能模型的训练（Training）、微调（Fine-tuning）、评测（Evaluation）与基准测试（Benchmarking）**，并允许任何第三方对其进行**自由改写、二次加工、衍生创作与商业使用**，无需额外付费或另行申请许可。
