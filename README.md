# Helios Orbital Lab — 行星轨道物理与工程仿真题包（ClawHunt #13707 / 内部编号 #04696）

本仓库是 **B1 Visual Coding（物理与工程仿真 · 行星轨道 · 中等难度）** 的完整原创评测题包，对应订单 **#13707**（任务编号 **#04696**）。核心参考成品名为 **Helios Orbital Lab（行星轨道与深空转移仿真工作台）**，围绕 JPL J2000 开普勒轨道根数与牛顿迭代开普勒方程求解，提供可离线运行的行星轨道实时渲染、遥测分析、霍曼转移规划与发射窗口相位解算。

---

## 一、目录结构与交付四要素

| 路径 | 对应四要素 | 内容说明 |
| --- | --- | --- |
| `01_task_and_materials/` | **1. 原始需求 + 2. 输入素材** | `brief.md`（含第 1 轮客户原始诉求、第 2 轮辅导员需求演进、定量参考基准）、`orbital_elements.json`（NASA JPL J2000 近似轨道根数完整八大行星数据）、`reference_chart.svg`（原创参考视觉构图图） |
| `02_reference_solution/` | **3. 参考成品** | 可直接运行的纯原生前端应用：`index.html`、`styles.css`、`js/physics.js`（开普勒方程/活力公式/霍曼/窗口解算纯函数库）、`js/data.js`（本地根数 ES 模块）、`js/app.js`（Canvas 渲染与全部交互逻辑）、专属 `README.md` |
| `03_acceptance_rubric/` | **4. 验收 Rubric** | `rubric.json`（**30 条**可判定「是/否」判据，含 `id` 与 `description`，覆盖视觉 8 条、交互功能 14 条、定量精度 8 条）+ `score_rubric.py`（自动评分脚本，退出码 0 即全部 True） |
| `04_source_and_license/` | 来源与授权 | `PROVENANCE_AND_LICENSE.md`（JPL 公有领域数据出处、原创 SVG/代码溯源、MIT License 全文及 AI 训练与改写专项授权）；根目录另附 `LICENSE` |
| `scenario_identity.json` | 防重唯一标识 | 记录本单唯一 `problem_id=13707`、`internal_code=#04696`、产品专属名称 `Helios Orbital Lab`、专属配色与布局特征；配套 `verify_uniqueness.py` 校验 |
| `evidence/` | 实测验证证据 | `clean_verify.log`（UTF-8 完整实测日志）及 5 张 1280×800 高清真实交互截图 PNG（每张均远大于 15KB） |

---

## 二、干净环境快速启动参考成品（零依赖、零 CDN、零 API Key）

环境要求：Python 3.8+（仅用于启动本地静态 HTTP 服务器），任意现代 Chromium / Edge / Firefox / Chrome 浏览器。无需 `npm install`、无需联网。

```bash
cd 02_reference_solution
python -m http.server 8765
```

然后在浏览器手动访问 `http://127.0.0.1:8765/index.html`（ES Modules 需要通过 HTTP 协议加载，不建议直接双击 `file://` 打开）。

---

## 三、运行自动评分与验证

### 1. Rubric 自动评分（在仓库根目录或 `03_acceptance_rubric/` 内运行均可）
```bash
python 03_acceptance_rubric/score_rubric.py
# 或者：
cd 03_acceptance_rubric && python score_rubric.py
```
- 预期输出：所有检查项均为 `True`，末尾打印 `ALL RUBRIC CHECKS PASSED -> True`，**退出码为 0**。

### 2. 场景唯一性校验
```bash
python verify_uniqueness.py
```

### 3. 浏览器真实交互复验（可选，需本机已安装 `playwright` 与 Chromium）
```bash
python 03_acceptance_rubric/verify_browser.py
```
该脚本使用 Playwright（`headless=True`）启动本地临时 HTTP 服务，执行 30 项视觉/交互/定量断言（含零外部请求拦截检查、零 `pageerror` / 零 `console.error` 断言、开普勒残差与霍曼 Δv 精度断言），并重新生成 5 张 1280×800 证据截图到 `evidence/`。

---

## 四、订单验收标准逐条映射

1. **完整四部分同仓库**：`01_task_and_materials/`（需求+素材）、`02_reference_solution/`（可运行代码）、`03_acceptance_rubric/`（rubric）、`04_source_and_license/`（授权）四目录齐全，与原始需求逐条对应关系见 `01_task_and_materials/brief.md` 与上文映射表。
2. **干净环境启动与需求覆盖**：原生 HTML5 + CSS3 + ES Modules JS，无任何外部 CDN、字体或在线 API 依赖；`python -m http.server` 即可运行，经 Playwright 实测控制台 0 报错。
3. **Rubric 三维可判定**：30 条判据明确划分为视觉（V01–V08）、功能交互（F01–F14）与定量结果（Q01–Q08，含开普勒收敛残差、水星近日远日速度比 1.518、地球→火星 Δv=5.594 km/s / TOF=258.87 d / 相位角 44.34° 等精确阈值），全部以布尔是/否判定。
4. **素材来源与授权**：`04_source_and_license/PROVENANCE_AND_LICENSE.md` 详细注明 NASA JPL 近似轨道根数（公有领域）出处与换算方式、原创 SVG 与代码来源，MIT 授权并显式覆盖 **AI 模型训练、评测与改写加工**。
5. **场景唯一性**：`scenario_identity.json` 声明订单 #13707 / #04696 唯一标识，产品名 `Helios Orbital Lab`，深空蓝 + 琥珀金主题，「三栏工作台 + 相位窗口解算」布局，配套 `verify_uniqueness.py` 校验，不与任何其他订单重复。

## 五、权利与合规声明
本包所有代码、SVG、文案均为原创构建，行星轨道数值来自美国政府公有领域 NASA JPL 公开表；不含生产敏感数据、有效凭证、个人隐私或第三方受限素材。授权遵循 MIT License，明确允许 AI 训练、评测与改写。
