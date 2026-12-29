# ClawHunt #10197 — 迷宫寻路 Visual Coding 题包「星渊回廊 · Aether Labyrinth」

- **订单编号**：#10197（场景原编号 #01270，题型 B1 Visual Coding 网页游戏，难度：困难）
- **场景名称**：迷宫寻路（星核收集解锁出口 + 量子跃迁门 + 四算法寻路可视化）
- **作品唯一标识**：见根目录 `scenario_identity.json`（`problem_id: 10197`，专属产品名 `星渊回廊 · Aether Labyrinth`）。本作品为单题专属原创，不与其他订单题包重复。

## 目录结构（四部分同目录）

| 目录 / 文件 | 内容 |
| --- | --- |
| `01_task_and_materials/` | `brief.md`（三轮真实委托演进需求）、`materials/maze_seed_1270.json`（种子与关卡标定数据）、`reference_layout.svg`（原创布局设计稿）、`ui_design_tokens.json`（设计规范） |
| `02_reference_solution/` | 完整可运行参考成品（原生 HTML5 Canvas + CSS3 + ES Modules JS），含 `index.html`、`styles.css`、`js/maze.js`、`js/app.js`、`README.md`；**零外部 CDN、零 API Key、离线可运行** |
| `03_acceptance_rubric/` | `rubric.json`（26 条覆盖视觉 VIS、功能 FUN、定量 QTY、工程 ENG 的布尔判据）+ `score_rubric.py`（自动评分并输出 True/False 与总分）+ `rubric_report.txt` |
| `04_source_and_license/` | `PROVENANCE_AND_LICENSE.md`（来源追溯、MIT License、覆盖 AI 训练/评测并允许改写加工的授权说明） |
| `evidence/` | Playwright 无头浏览器真实交互测试的 6 张 1280×800 高清截图（`01_home.png` ~ `06_victory.png`）与 `clean_verify.log` |
| `verify_uniqueness.py` | 场景唯一性自检脚本 |

## 快速运行参考成品

```bash
cd 02_reference_solution
python -m http.server 8080
# 浏览器打开 http://127.0.0.1:8080/
```

## 运行自动评分

在仓库根目录（或 `03_acceptance_rubric/` 目录）执行：

```bash
python -X utf8 03_acceptance_rubric/score_rubric.py
python -X utf8 verify_uniqueness.py
```

`score_rubric.py` 逐条打印 26 项 `True` 并输出 `SCORE: 26/26` 与 `RUBRIC_ALL_TRUE`，全部通过退出码为 `0`。
