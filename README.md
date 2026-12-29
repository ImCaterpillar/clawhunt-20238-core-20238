# 炉边绘本馆 Hearthlight Sketchbook — B1 手绘插画动画题包（ClawHunt #11849 / 需求 #02838）

本题包为「Visual Coding · SVG 与动画 · 手绘插画动画（专家）」单题专属原创完整评测包。作品把一间傍晚绘本馆画成一张可动起来的铅笔水彩插画：铜壶冒汽、黑猫摇尾、晚风翻速写本、窗外落夜雨，打开页面还能看铅笔线稿一笔笔画出来。

## 目录四部分（同仓交付）

| 目录 | 内容 | 对应验收标准 |
|---|---|---|
| `01_task_and_materials/` | `brief.md`（两轮真实委托演进需求）、`materials/commission_data.json`（色板/物件/分幕参数）、`materials/reference_composition_seed.svg`、`tools/generate_scene_svg.py`（确定性原创生成脚本，seed=2838） | 标准 1：原始需求 + 输入素材 |
| `02_reference_solution/` | `index.html`、`style.css`、`app.js`、`scene.svg`、`README.md`（零外部 CDN、纯原生 ES Module 参考成品） | 标准 2：干净环境可运行参考成品 |
| `03_acceptance_rubric/` | `rubric.json`（**30 条**视觉/功能/定量布尔判据：视觉 11、功能 12、定量 7）、`score_rubric.py`（Playwright headless=True 自动交互判分脚本） | 标准 3：视觉、功能、定量是/否 rubric |
| `04_source_and_license/` | `LICENSE`（独立 MIT License 全文）、`PROVENANCE_AND_LICENSE.md`（原创溯源、明确许可允许自由使用与修改） | 标准 4：来源与授权 |
| 根目录 `scenario_identity.json` + `verify_uniqueness.py` | 单题唯一标识与场景专属校验（`#02838` / 炉边绘本馆，专属色板与布局签名） | 标准 5：场景题型专属不重复 |
| `evidence/` | 5 张 1280×800 真实 Playwright PNG 截图 + `clean_verify.log` + `rubric_report.json` | 真实复验证据 |

## 一键本地运行（无需 Docker / npm）

```bash
cd 02_reference_solution
python -m http.server 8765
# 打开 http://127.0.0.1:8765/
```

## 一键自动复验 Rubric（需本机安装 Python `playwright` 与 Chromium）

```bash
python -X utf8 03_acceptance_rubric/score_rubric.py
python -X utf8 verify_uniqueness.py
```

`score_rubric.py` 会自动启动本地 `http.server`（127.0.0.1:8879），用无头 Chromium 做真实点击、勾选、滑块调节与空格键测试，打印每条 `True/False` 并生成 `evidence/clean_verify.log` 与 5 张截图。

## 本次实测结果摘要
- `rubric` 通过数：**30 / 30 全部 True**
- 浏览器 `console.error`：**0**；`pageerror`：**0**；外部第三方域请求：**0**（完全断网可运行）
- 5 张新生成的 1280×800 截图：`01_overview_day.png`、`02_night_rain.png`、`03_layers_ink_off.png`、`04_cat_purr.png`、`05_rubric_report.png`

## 验收 5 条映射表
1. **四部分齐全同目录** → 上方四个 `01_~04_` 目录同仓并列。
2. **干净环境启动且达交付水准** → 纯静态 HTML/CSS/JS/SVG，无 CDN，`02_reference_solution/README.md` 一键说明；`evidence/01_overview_day.png` 与 `02_night_rain.png` 佐证视觉与双主题完成度。
3. **rubric 覆盖视觉/功能/定量且布尔可判** → `03_acceptance_rubric/rubric.json` 30 条，`score_rubric.py` 自动给出 30/30 True。
4. **素材来源与授权覆盖训练并允许修改与再分发** → `04_source_and_license/PROVENANCE_AND_LICENSE.md`。
5. **指定场景不与其他单重复** → `scenario_identity.json` 声明 `problem_id=#02838`、`platform_order_id=11849`、专属产品名与配色/构图特征，`verify_uniqueness.py` 校验通过。
