# ClawHunt #8627 · 房产中介 Visual Coding 网站开发（困难 · 客户场景 #00345）完整题包

**产品名称**：栖岸房产 EstateAtlas · 门店数字化操盘工作台  
**场景与题型**：房产中介（ brokerage 门店经营：房源库管理 + 客源五维智能匹配 + 佣金三级拆账与商业按揭测算沙盘）  
**交付形态**：B1 Visual Coding 完整评测题包（原始需求与素材 / 参考成品 / 验收 Rubric / 来源与授权四部分齐全），100% 原创，零 npm、零外部 CDN、零在线字体或图片依赖，可完全离线运行。

---

## 一、四部分目录与验收标准 5 条逐条对照

| 目录 / 文件 | 内容与作用 |
| --- | --- |
| `01_task_and_materials/` | **第 1 部分：原始需求与输入素材** —— `brief.md`（真实委托三轮需求演进：店长房源与客源库 → 总监状态流转与五维匹配规则 → 财务佣金拆账、按揭沙盘与导入导出）、`DATA_DICTIONARY.md`、`reference_wireframe.svg`（原创矢量线框参考图）、`inputs/`（`listings.json` 54 套、`buyers.json` 28 位、`districts.json` 6 板块、`dataset_meta.json`）与可 100% 复现的 `generate_seed.py`（固定种子 `202600345`） |
| `02_reference_solution/` | **第 3 部分：参考成品** —— 原生 HTML5 + CSS3 + 模块化 ES JS（6 个业务模块：`app.js`、`store.js`、`engine.js`、`views.js`、`charts.js`、`icons.js` 加自动生成的 `seed.js`），核心 HTML/CSS/JS 非空代码 **1684 行**（远超 900 行要求）；内置原生 SVG 数据图表与程序化楼栋插画、详情抽屉、键盘快捷键、localStorage 持久化、JSON/CSV 导入导出；附专属 `README.md` |
| `03_acceptance_rubric/` | **第 4 部分：验收 Rubric** —— `rubric.json`（**34 条严格「是/否」判据**：视觉 V01–V08 共 8 条、功能 F01–F18 共 18 条、定量与工程质量 Q01–Q08 共 8 条）与 `score_rubric.py`（真实无头 Chromium 交互 + 独立纯 Python 公式实现交叉核对，退出码 0 代表全 True） |
| `04_source_and_license/` | **素材来源与授权说明** —— `PROVENANCE_AND_LICENSE.md`（100% 原创与合成数据、无个人隐私或凭证、明确授权覆盖 AI 训练与评测并允许改写加工）、`LICENSE`（完整 MIT 全文）、`RUBRIC_DESIGN.md`；仓库根目录亦放置同名 `LICENSE` |
| `scenario_identity.json` & `verify_uniqueness.py` | **单题唯一身份与专属特征声明**（订单 `#8627`、场景 `#00345`、专属品牌 EstateAtlas、深墨绿 `#123C33` + 黄铜金 `#C28E3B` 配色、专属五维匹配与佣金拆账算法、独立随机种子 `202600345`），对应验收第 5 条「不与其他单重复」 |
| `evidence/` | **真实干净环境实测证据**：6 张 1280×800 高清 PNG 截图（每张 >140KB）+ UTF-8 `clean_verify.log`（34 项全部 True，0 console error，0 pageerror）+ `rubric_results.json` |

### 验收标准 5 条逐条回应

1. **一道完整的「房产中介·Visual Coding 网站开发·困难」题，四部分齐全放同一仓库**：`01_task_and_materials` 至 `04_source_and_license` 四个一级目录齐全，brief 具备真实客户口吻与三轮需求演进。
2. **参考成品能在干净环境启动运行，与原始需求逐条对应，达可交付水准**：`cd 02_reference_solution && python -m http.server 8765` 即可离线启动。54 套房源与 28 位客源、多维搜索筛选排序、卡片/表格视图、收藏与状态流转持久化、五维客源 Top3/Top8 匹配、佣金三级拆账、等额本息/等额本金按揭与 SVG 曲线、JSON/CSV 导入导出、`/` 与 `Esc` 快捷键、空状态与导入异常 Toast 提示均完整闭环。
3. **rubric 对视觉、功能、定量结果各有可判定（是/否）达标条件**：34 条布尔判据全部由 `score_rubric.py` 自动执行并打印 True/False；定量项由独立 Python 公式（不执行 JS）重算并与浏览器真实渲染数值交叉比对。
4. **附素材来源与授权说明（覆盖训练并允许改写）**：见 `04_source_and_license/PROVENANCE_AND_LICENSE.md` 与 `LICENSE`，采用 MIT License，明确允许用于 AI 模型训练、评测及修改加工。
5. **属指定场景与题型，不与其他单重复**：场景为「房产中介」、题型为「Visual Coding 网站开发」，产品品牌「栖岸房产 EstateAtlas」、视觉体系、领域算法与数据种子均为本单专属原创；`verify_uniqueness.py` 11/11 自动校验通过。

---

## 二、快速启动与自动验证命令

### 1. 启动参考成品（无需联网）
```bash
cd 02_reference_solution
python -m http.server 8765
# 浏览器访问 http://127.0.0.1:8765/
```

### 2. 一键运行 34 项自动 Rubric 评分（需本机 Python + Playwright Chromium）
在**仓库根目录**执行：
```bash
python -X utf8 03_acceptance_rubric/score_rubric.py --capture
```
脚本会启动随机空闲端口的本地静态服务器，以 `headless=True` 的 Chromium（视口 1280×800）完成全部真实鼠标/键盘操作，校验 34 条判据并打印结果，退出码为 `0` 即全部通过；同时重新生成 `evidence/` 下 6 张 PNG 截图与 UTF-8 `evidence/clean_verify.log`。也可不带参数运行 `python -X utf8 03_acceptance_rubric/score_rubric.py` 仅执行断言检查。

### 3. 场景唯一性与种子数据复现
```bash
python -X utf8 verify_uniqueness.py
python -X utf8 01_task_and_materials/generate_seed.py
```

---

## 三、本单实测结果摘要（详见 `evidence/clean_verify.log`）

- **核心 HTML/CSS/JS 非空代码行数（不含 `seed.js` 数据包）**：**1684 行**；非 seed 业务 ES 模块数：**6 个**（`app/store/engine/views/charts/icons`）。
- **Rubric 布尔判据**：**34 / 34 True**（视觉 8/8、功能 18/18、定量与工程 8/8）。
- **控制台错误 `console.error`**：**0**；未捕获 `pageerror`：**0**；原生 `alert/confirm/prompt` 弹窗调用：**0**（所有提示均为应用内 Toast）。
- **定量交叉验证**：
  - 28 位客户的 Top 3 匹配房源及得分与 Python 五维模型 **100% 一致**；
  - 四维组合筛选结果集合与 Python 对原始 JSON 过滤结果 **完全一致且非空**；
  - 佣金三级拆账（折后价 → 总佣金 → 扣 15% 平台管理费 → 按 A0/A1/A2/M 比例分成）与 Python 重算误差 `< 1e-6`；
  - 等额本息月供 `16549.09` 元、等额本金首月 `21031.11` 元与独立 Python 公式误差 `< 0.01` 元，剩余本金曲线采样 37 点且末期归零。

## 四、证据截图清单（全部为本次 1280×800 真实截取）

1. `evidence/01_dashboard_overview.png`：经营驾驶舱首屏（4 KPI、板块均价条形图、交易状态环形图、总价分布与页脚合规声明）。
2. `evidence/02_listings_grid.png`：房源库 54 套多维筛选与三列房源卡片全景。
3. `evidence/03_listing_drawer_status.png`：房源详情抽屉（参数档案、近 6 月 SVG 价格走势、状态流转为「已预定」与日志记录）。
4. `evidence/04_buyers_matching.png`：28 位客源卡片与每客 Top 3 智能推荐、阶段漏斗筛选。
5. `evidence/05_calculator_sandbox.png`：佣金拆账面板（议价与佣金率滑块联动）与等额本息按揭剩余本金曲线沙盘。
6. `evidence/06_rubric_all_pass_report.png`：自动生成的 34 项 Rubric 验收报告截图（34 / 34 True）。

授权：MIT License（见根目录 `LICENSE` 与 `04_source_and_license/LICENSE`）。
