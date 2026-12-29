# ClawHunt #11846 交付题包：墨灵山海 InkScroll Studio（手绘插画动画 · 专家）

> 本作品为 **单题专属原创**，仅针对 ClawHunt 订单 **#11846**（题号标识 #02835，场景：手绘插画动画 · SVG 与动画 · 专家）创作，不与其他订单重复。

## 一、目录结构

| 目录 / 文件 | 内容 |
|---|---|
| `01_task_and_materials/` | `brief.md` 三轮演进的原始委托需求；`materials/storyboard_and_palette.json` 分镜关键帧与传统色卡输入数据 |
| `02_reference_solution/` | 完整可运行的原生 HTML5 + CSS3 + ES Modules 手绘插画动画工坊（内联生成 SVG，零 CDN、零 API Key、离线可用） |
| `03_acceptance_rubric/` | `rubric.json`（32 条布尔判据，覆盖视觉/功能/定量）+ `score_rubric.py`（自动评分脚本） |
| `04_source_and_license/` | `PROVENANCE_AND_LICENSE.md`（MIT License 与覆盖 AI 训练/评测/改写的完整授权声明） |
| `evidence/` | Playwright headless=True 实测生成的 5 张 1280×800 高清截图与 UTF-8 `clean_verify.log` |
| `scenario_identity.json` | 本订单唯一标识 `CH-11846-SVG-HANDDRAWN-BAIZE`、场景、专属产品名与配色签名 |
| `verify_uniqueness.py` | 场景唯一性与原创声明校验脚本 |

## 二、启动参考成品
```bash
cd 02_reference_solution
python -m http.server 8765
```
浏览器打开 `http://127.0.0.1:8765/`。

## 三、评分与唯一性验证
在仓库根目录（或任意工作目录）运行：
```bash
python verify_uniqueness.py
python 03_acceptance_rubric/score_rubric.py
```
两个脚本通过时退出码均为 `0` 且所有判据为 `True`。

## 四、验收标准逐条对应
1. **四部分齐全**：四目录 + README + scenario_identity.json 同仓交付。
2. **干净环境可运行**：纯静态 ES Modules，经本地 `http.server` 与 Playwright 无头 Chromium 实测核心交互 16 组全部 PASS、0 控制台错误、0 pageerror。
3. **rubric 三维可判定**：32 条「是/否」判据明确划分为 visual（10 条）、functional（16 条）、quantitative（6 条）。
4. **授权合规**：所有几何图形与代码原创生成，MIT 许可并显式授权 AI 训练、评测与改写加工。
5. **场景唯一**：专属「墨灵山海 · 山海异兽卷轴工坊」定位与宣纸/朱砂/青绿/金粉配色体系，附 `scenario_identity.json` 与校验脚本。
