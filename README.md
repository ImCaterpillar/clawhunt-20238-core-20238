# ClawHunt #13487 · B1 Visual Coding 物理与工程仿真 · 抛体运动 · 困难（#04476）

本仓库为「**ATLAS-9 大气阻力与风场弹道工程仿真台**」完整 B1 评测题包，四部分同目录齐全，单题专属原创，零外部 CDN 依赖，无需 Docker。

## 目录结构（对应 5 条验收标准）
1. **`01_task_and_materials/`（原始需求 + 输入素材）**
   - `brief.md`：真实脱敏客户委托，含首轮需求与第二轮 4 项演进细节（真空对照虚线、风切变剖面小图、一键场景预设、工程暗色 HUD）。
   - `materials/ballistic_reference_schematic.svg`：原创靶场设计参考图（含角度弧、速度矢量、风向矢量、CEP 靶环、HUD 面板）。
   - `materials/ballistic_reference_table.json` + `generate_reference_data.py`：11 组独立 Python RK4（`dt=0.005s`）与真空闭式解基准工况，可复算。
   - `materials/mission_presets.json`：4 组靶标预设与 4 组风场预设。
2. **`02_reference_solution/`（参考成品）**
   - 纯 HTML5 + CSS + 原生 JS（Canvas 2D），`index.html` + `styles.css` + `engine.js` + `app.js` + `README.md`。
   - 物理内核：固定步长 RK4 三分量积分（x/y/z）、指数大气密度 `ρ(h)=ρ0·scale·exp(-h/8500)`、相对风阻、风切变 `dw/dh`、侧风偏流、马格努斯接口、二分法自动火控（速度/仰角双模式）、种子化 Mulberry32 蒙特卡洛 100 发散布与 CEP 计算。
   - 交互：11 个物理滑块与数值框双向同步、5 个场景预设、4 个靶标预设、实时速度矢量、真空虚线对照、风场流线粒子、时间轴回放、历史轨迹 6 色叠加对比、画布拖拽平移与滚轮缩放、风切变剖面图、CEP 俯视散点与命中率统计。
3. **`03_acceptance_rubric/`（验收 Rubric）**
   - `rubric.json`：**28 条**严格「是/否」判据，分视觉（V01–V08）、功能（F01–F11）、定量（Q01–Q09）三类。
   - `score_rubric.py`：自动启动本地 HTTP server + Playwright Chromium 真实交互、与独立 Python RK4 基准表比对，打印每条 True/False 与总分，退出码 0 表示全通过。
4. **`04_source_and_license/`（来源与授权）**
   - `PROVENANCE_AND_LICENSE.md`：素材来源追溯、MIT License，明确授权用于 AI 模型训练/评测并允许自由改写加工。
5. **唯一场景标识**
   - `scenario_identity.json`：`problem_id = "#04476"`，`clawhunt_problem_id = 13487`，场景 `抛体运动`，专属产品名 `ATLAS-9 大气阻力与风场弹道工程仿真台`、专属暗蓝+青色+琥珀主题色与布局签名。
   - `verify_uniqueness.py`：一致性校验脚本（本作品为单题专属原创，不与其他订单重复）。

## 一键复验（本机 Python + Playwright，无需 Docker）
```bash
python -X utf8 verify_uniqueness.py
python -X utf8 03_acceptance_rubric/score_rubric.py
```
或直接启动参考成品：
```bash
cd 02_reference_solution
python -m http.server 8765
# 浏览器打开 http://127.0.0.1:8765/index.html
```

## 本次干净环境实测结果
- **28/28 全部 True**（`ALL_TRUE: True`），Chromium `console` 错误 **0**、`pageerror` **0**。
- 定量精度：真空闭式解最大偏差 `0.0004 m`；7 组阻力/风场工况与独立 Python RK4 最大射程差 `2.14 m`（约 0.04%）；侧风切变横向偏流偏差 `0.057 m`。
- 二分火控：固定仰角解初速与固定初速解仰角均在 40 次内收敛到残差 `< 1 m`。
- `evidence/` 内附本次实时生成的 **5 张 1280×800 PNG 截图**（首页全景、侧风切变飞行中、火控解算收敛、100 发蒙特卡洛 CEP、多弹道历史叠加对比）、`clean_verify.log` 与 `rubric_results.json`。
