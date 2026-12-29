# PulseAds 智投罗盘 · 跨渠道广告投放数据看板（ClawHunt #10984 交付包）

本仓库为 ClawHunt B1 Visual Coding 订单 **#10984（广告投放 · 困难 · #02167）** 专属原创完整评测题包。本作品不与其他订单重复，唯一身份与视觉/交互特征记录于根目录 `scenario_identity.json`（可运行 `python verify_uniqueness.py` 校验）。

## 目录结构（四部分 + 证据）
1. `01_task_and_materials/`
   - `brief.md`：两轮演进的真实广告投放委托需求（12 条功能与工程要求）。
   - `campaign_daily_seed.csv`：24 条计划 × 30 天 = 720 行合成投放日报（UTF-8 BOM）。
2. `02_reference_solution/`
   - 原生 HTML5 + CSS3 + ES Modules JS 实现的精美暗色数据看板（零外部 CDN、零 API Key、离线可运行）。
   - 支持六维联动筛选、趋势指标切换与悬停 tooltip、环图点击下钻渠道、表头排序、计划创意素材抽屉、异常预警诊断、跨渠道预算调配模拟器、CSV 导出与 Toast 反馈。
3. `03_acceptance_rubric/`
   - `rubric.json`：28 条布尔验收判据（覆盖交付完整性、视觉、离线约束、交互功能、定量指标、零报错质量）。
   - `score_rubric.py`：自动评分脚本（在仓库根目录或 `03_acceptance_rubric` 目录运行均可）：
     `python -X utf8 03_acceptance_rubric/score_rubric.py`
4. `04_source_and_license/`
   - `PROVENANCE_AND_LICENSE.md`：MIT License + 合成数据无隐私声明 + 明确授权 AI 训练、评测与改写加工。
5. `evidence/`
   - 1280×800 真实 Playwright（headless=True）高清交互截图 6 张与 `clean_verify.log`（记录 28/28 True、0 控制台报错）。

## 一键启动参考成品
```bash
cd 02_reference_solution
python -m http.server 8765
# 浏览器打开 http://127.0.0.1:8765/index.html
```
