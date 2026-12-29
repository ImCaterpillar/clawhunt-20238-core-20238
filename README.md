# ClawHunt #14372 — B1 Visual Coding 参考设计复刻（动效复刻 #05360）

## 项目概览
本交付包为 AURELIA KINETICS 发布秀主舞台动效 **1:1 参考复刻**：基于原生 Canvas 2D + SVG + ES Module JavaScript 的 2600 粒子四形态（Helix / Torus / Glyph / Supernova）流场编队、16.0s 确定性主时间轴、0~0.35s 空间错峰形变、Bloom 辉光与冲击波光环、运镜系统及可交互舞台控制台。零外部 CDN、零外部字体、离线可运行。

## 目录结构
- `01_task_and_materials/`：原始委托 Brief（含多轮需求演进）、`motion_spec.json`、`design_tokens.json`、6 张关键帧参考图 `reference_frames/` 及离线参考图生成脚本。
- `02_reference_solution/`：参考成品完整源码（`index.html`、`styles.css`、`js/engine.js`、`js/main.js`、`motion_spec.json`）及构建/运行说明 `README.md`。
- `03_acceptance_rubric/`：29 条本题专属布尔判据 `rubric.json` 与自动评分脚本 `score_rubric.py`。
- `04_source_and_license/`：素材来源与 MIT 授权说明（覆盖 AI 训练与评测并允许改写）。
- `evidence/`：headless Chromium 1280×800 实测 PNG 截图、`clean_verify.log` 与 `rubric_report.json`。
- `scenario_identity.json`、`verify_uniqueness.py`：场景唯一性标识与校验脚本。

## 本地启动参考成品
```bash
cd 02_reference_solution
python -m http.server 8000
# 浏览器打开 http://127.0.0.1:8000/
```

## 一键运行验收评分
在仓库根目录执行（需要本机已安装 Python Playwright 及 Chromium）：
```bash
python -X utf8 03_acceptance_rubric/score_rubric.py
```
脚本以 `headless=True` 启动 Chromium，在 1280×800 视口执行全部 29 条判据并输出截图；全部通过且 0 console/page error 时退出码为 `0`，证据写入 `evidence/`。

## 许可证
MIT License，详见 `04_source_and_license/PROVENANCE_AND_LICENSE.md` 与根目录 `LICENSE`。
