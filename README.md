# ClawHunt #8626 · 房产中介 Visual Coding 网站开发题包（困难 · 客户场景 #00344）

**参考成品产品名**：栖庭 Qianting · 房产中介选房与客需匹配工作台
**题包规格**：完整四部分同仓库交付；纯原生 HTML5 + CSS3 + 模块化 JavaScript（6 个核心源码文件合计 **1388 行**）；零外部 CDN / 零在线 API / 零 npm 依赖；支持完全断网本地 HTTP 运行。

---

## 一、四部分目录与订单 5 条验收标准对照

| 目录 / 文件 | 内容说明 |
| --- | --- |
| `01_task_and_materials/` | **第 1 部分：原始需求与输入素材** —— `brief.md`（三轮真实委托需求演进：基础房源工作台 → 客源匹配与性价比图表 → 议价测算与对比篮）、`DATA_DICTIONARY.md`、`reference_wireframe.svg` 参考布局线框图、`inputs/`（48 套房源 `listings.json`、6 经纪人 `agents.json`、8 客户画像 `clients.json`、`dataset_meta.json`）与固定种子 `20268626` 的可复现脚本 `generate_seed.py` |
| `02_reference_solution/` | **第 3 部分：参考成品** —— 完整可离线运行的原生 HTML5/CSS/模块化 JS（`index.html`、`styles.css`、`js/app.js`、`js/store.js`、`js/charts.js`、`js/views.js`、`data/bundle.js`）与运行说明 `README.md` |
| `03_acceptance_rubric/` | **第 4 部分：验收 Rubric** —— `rubric.json`（**32 条严格「是/否」布尔判据**：视觉 V01–V08、功能 F01–F16、定量 Q01–Q08）与 `score_rubric.py`（Playwright Chromium 无头真实点击交互 + 独立 Python 定量公式交叉比对） |
| `04_source_and_license/` | **素材来源与授权说明** —— `PROVENANCE_AND_LICENSE.md`（MIT License、100% 原创代码与内联 SVG、种子合成数据无隐私无凭证、明确授权覆盖 AI 训练与评测并允许改写加工）、`LICENSE`（MIT 全文） |
| `scenario_identity.json` & `verify_uniqueness.py` | **单题专属身份标识与唯一性校验**（验收第 5 条：`problem_id=8626`、`scenario_id="#00344"`、专属产品名「栖庭 Qianting」、墨绿铜金视觉签名、专属匹配公式与种子） |
| `evidence/` | **真实无头浏览器实测证据**：6 张 1280×800 PNG 高清截图（每张 >130KB）+ `clean_verify.log`（32/32 全 True、0 console error、0 pageerror）+ `rubric_results.json` |

### 验收标准 5 条逐条满足情况
1. **原始需求、输入素材、参考成品、rubric 四部分齐全，放一个目录/仓库**：见 `01_` ~ `04_` 四个一级目录及完整清单。
2. **参考成品能在干净环境启动运行，与原始需求逐条对应，达可交付水准**：`python -m http.server` 即可离线运行，完整实现三轮 brief 全部 12 项功能与墨绿铜金高端地产视觉体系，核心代码 1388 行。
3. **rubric 对视觉、功能、定量结果各有可判定（是/否）达标条件**：32 条布尔判据覆盖三类；定量项（匹配分、KPI 均价、筛选计数、折后议价等）由 `score_rubric.py` 内置的独立纯 Python 实现直接读取 `inputs/` 原始 JSON 复算并与 DOM 实际值比对。
4. **附素材来源与授权说明（覆盖训练并允许改写）**：见 `04_source_and_license/PROVENANCE_AND_LICENSE.md` 与 MIT 全文 `LICENSE`。
5. **属指定场景与题型，不与其他单重复**：`scenario_identity.json` + `verify_uniqueness.py`（10 项专属校验）确保本题身份唯一。

---

## 二、一键启动与离线验证命令

### 1. 启动参考成品（无需联网）
```bash
cd 02_reference_solution
python -m http.server 8765
# 打开 http://127.0.0.1:8765/index.html
```

### 2. 一键运行 32 项 Rubric 自动评分并重新生成证据（在仓库根目录运行）
```bash
python -X utf8 score_rubric.py
# 或带日志与截图输出：
python -X utf8 03_acceptance_rubric/score_rubric.py --capture --log evidence/clean_verify.log
```
退出码为 `0` 即代表 32 条判据全部判为 `True`。脚本全程使用 `headless=True` Chromium，不弹窗、不联网。

### 3. 场景唯一性与数据可复现自检
```bash
python -X utf8 verify_uniqueness.py
python -X utf8 01_task_and_materials/generate_seed.py
```

---

## 三、交互功能清单（均可人工点击或自动测试复现）

1. **数据规模**：48 套合成房源（买卖 36 套：二手房/新房；租赁 12 套），6 大城区、4 种状态全覆盖。
2. **搜索与多维筛选**：关键词（小区/标题/编号/城区）、业务类型 Chip、城区下拉、室数 Chip、价格区间（买卖按万元、租赁自动切换元/月口径）、地铁距离上限、特色标签、只看收藏。
3. **排序**：综合推荐、匹配分、价格、单价、面积、地铁距离、关注度，支持升序/降序切换。
4. **三种视图**：卡片（参数化 SVG 建筑插画）、紧凑表格、按 6 位经纪人分栏的聚合看板。
5. **详情抽屉**：SVG 户型平面图、8 项规格栅格、0–8% 议价滑块实时联动折后价/节省额/预估佣金、一键保存议价方案至跟进、4 档状态流转按钮、跟进备注添加。
6. **客源匹配模式**：下拉选择 8 组客户画像后，按「预算40+区位20+户型面积20+通勤品质20」计算 0–100 分并显示彩色徽标，KPI 与 CSV 同步展示匹配分。
7. **SVG 数据图表**：城区挂牌均价横向柱状图（点击柱子直接筛选该城区）、房源状态 Donut 图、价格-面积散点图（点击圆点打开详情）。
8. **收藏与并排对比**：星标收藏 + 顶部「只看收藏」；勾选「对比」（上限 4 套，超出有 Toast 提示）弹出底部浮条与并排对比弹窗。
9. **持久化**：筛选条件、视图模式、收藏、对比篮、状态覆盖、跟进备注、议价记录及导入的房源全部存入 `localStorage`，刷新后完整恢复。
10. **导入/导出**：支持文件选择或粘贴 JSON（带字段级错误提示，非法数据不污染原仓库），导出当前筛选结果为带 UTF-8 BOM 的 CSV（Excel 直接可读）与 JSON。
11. **键盘与边界状态**：`/` 聚焦搜索、`Esc` 关闭抽屉/弹窗、`1/2/3` 切视图；零结果展示专属 SVG 空状态插画与一键重置按钮。

## 四、本机实测结论摘要（`evidence/clean_verify.log`）
- Rubric：**32 / 32 True**（视觉 8/8、功能 16/16、定量 8/8）
- 未捕获 `pageerror`：**0**；`console.error`：**0**
- 6 张 1280×800 证据截图：
  - `01_overview_card_dashboard.png`：默认卡片全景（KPI + 3 图表 + 卡片栅格）
  - `02_client_match_mode.png`：客户画像匹配模式与匹配分排序
  - `03_agent_kanban_board.png`：6 位经纪人分栏聚合看板
  - `04_compare_modal.png`：多房源并排对比弹窗
  - `05_detail_drawer_bargain.png`：详情抽屉（户型图 + 议价 5% 测算 + 状态流转）
  - `06_rubric_score_report.png`：32 项 Rubric 全 PASS 报告卡

授权：MIT License（见 `LICENSE` 与 `04_source_and_license/`），覆盖 AI 训练、评测与改写加工。
