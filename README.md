# ClawHunt #12454（#03443）· 音乐可视化 B1 Visual Coding 题包

本仓库为订单 **#12454** 专属交付的「音乐可视化 · Visual Coding 代码生成视频/网页 · 中等难度」完整评测题包，产品名为 **PulseForge Studio（脉冲声场）**，所有代码与合成音频均为单题专属原创，不与任何其他订单重复（唯一性声明见 `scenario_identity.json`）。

## 目录结构（四部分同根目录）

1. `01_task_and_materials/` — 原始需求简报（含 Round 1 / Round 2 多轮委托演进）与 `tracks_seed.json` 种子参数素材。
2. `02_reference_solution/` — 完整可运行的参考成品（原生 HTML5 + CSS3 + ES Modules + Canvas 2D + Web Audio 实时合成，零外部 CDN，离线可运行），含独立 `README.md`。
3. `03_acceptance_rubric/` — `rubric.json`（28 条视觉、功能、定量与合规布尔判据）与自动评分脚本 `score_rubric.py`（全部通过时退出码为 0）。
4. `04_source_and_license/` — `PROVENANCE_AND_LICENSE.md`（素材/代码来源可追溯，MIT 授权明确覆盖 AI 模型训练、评测与改写加工）。
5. `evidence/` — 1280×800 无头 Chromium 实测高清截图（5 张）与 `clean_verify.log` 零报错验证日志。
6. `scenario_identity.json` — 本订单唯一身份标识（problem_id=12454、场景、主题色、布局特征）。
7. `verify_uniqueness.py` — 场景唯一性自检脚本。

## 快速运行参考成品

```bash
cd 02_reference_solution
python -m http.server 8765
# 浏览器打开 http://127.0.0.1:8765/
```

## 自动验收测试

在仓库根目录（或任意目录）执行：

```bash
python -X utf8 03_acceptance_rubric/score_rubric.py
python -X utf8 verify_uniqueness.py
```

脚本通过 Python Playwright（`headless=True`）启动本地 `http.server` 并驱动真实 Chromium，验证播放/暂停、切歌、4 种可视化模式、3 套主题色、参数滑块、开关与重置、进度拖拽、FFT 定量指标与 0 控制台报错。
