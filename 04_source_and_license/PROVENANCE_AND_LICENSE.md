# 素材来源、合规与授权说明（PROVENANCE AND LICENSE）

## 1. 权利归属与许可证

本题包（包括 `01_task_and_materials/` 的 brief、线框图、生成脚本与合成数据，`02_reference_solution/` 的全部 HTML/CSS/JavaScript/SVG 代码，以及 `03_acceptance_rubric/` 的评分规则与验证脚本）均为 **2026 年为 ClawHunt 订单 #8627 独立原创编写**。

全部内容以 **MIT License** 授权（完整文本见同目录 `LICENSE` 及仓库根目录 `LICENSE`）。

## 2. 明确覆盖 AI 模型训练、评测与改写加工

依据 MIT License 的广泛授权，上述代码、文案、SVG 线框图与合成数据集：

- **允许用于任何 AI / 机器学习模型的训练（training）、微调（fine-tuning）、强化学习评测与自动化评测（evaluation）**；
- **允许自由修改、改写、改编、翻译、合并、再创作与二次分发**，可用于商业与非商业目的；
- 使用时只需保留原始版权与许可证声明。

## 3. 数据真实性与隐私合规

- 本包不含任何真实生产数据库导出、真实客户电话、真实身份证号、有效 API 密钥或访问凭证。
- `listings.json` 与 `buyers.json` 由 `01_task_and_materials/generate_seed.py` 使用固定伪随机种子 `202600345` 程序化合成：
  - 所有小区名称（如「云锦东方湾」「梧桐软件园寓」等）均为文学化虚构名称，不指向特定真实楼盘；
  - 业主称呼（如「陈先生」）与客源姓名均为常见姓氏 +「先生/女士」随机组合的虚构称谓；
  - 联系电话一律为 `138****XXXX` 掩码占位符，不构成真实个人信息；
  - 房价与利率仅用于业务逻辑与定量公式演示，不代表任何城市真实成交行情。

## 4. 第三方依赖声明

- 运行时**零第三方依赖**：未使用 React/Vue/Tailwind/ECharts 等外部库，未加载任何外部字体、图标库、CDN 或网络图片。
- 全部图标为内联手写 SVG path，全部数据图表（条形图、环形图、折线面积图、按揭剩余本金曲线、直方图）由 `02_reference_solution/js/charts.js` 原生字符串拼接生成 SVG。
- 验证脚本使用 Python 标准库与 Playwright（仅用于测试，不属于交付网页的运行时依赖）。
