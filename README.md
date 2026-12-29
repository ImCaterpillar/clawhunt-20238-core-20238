# PulseForge Studio — 音乐可视化 · Visual Coding 代码生成视频题包

- **订单**：ClawHunt #12458（B1 Visual Coding · 音乐可视化 · 困难 · 场景编号 #03447）
- **作品唯一标识**：PulseForge Studio / 曲目《Aurora Pulse》（124 BPM）/ 深空霓虹三模态工作台

## 目录结构（四大必备部分齐全）
1. `01_task_and_materials/`：原始需求委托 `brief.md`（含第一/二/三轮真实演进）+ 输入素材 `inputs/`（`track_structure.json`、`palette_reference.svg`、`design_wireframe.svg`）。
2. `02_reference_solution/`：完整可运行参考成品（`index.html`、`styles.css`、`app.js`，纯原生 JS Canvas + Web Audio + MediaRecorder，**零外部 CDN 依赖**）+ 启动说明。
3. `03_acceptance_rubric/`：`rubric.json`（**26 条布尔判据**，覆盖结构/视觉/功能/定量指标）+ `score_rubric.py`（静态判据 S01–S16）。
4. `04_source_and_license/`：`PROVENANCE_AND_LICENSE.md`（MIT License，明确授权覆盖 AI 模型训练、评测与改写加工，音频与 SVG 全部原创无版权风险）。
- 唯一性声明：`scenario_identity.json` 与 `verify_uniqueness.py`。
- 实测证据：`evidence/`（6 张全新 1280×800 PNG 截图、真实导出的 4 秒 WebM 样本视频、预设样本、`clean_verify.log`、`rubric_results.json`）。

## 参考成品一键启动
```bash
cd 02_reference_solution
python -m http.server 8080
# 浏览器打开 http://127.0.0.1:8080/index.html
```
操作说明：点击「▶ 播放」启动 Web Audio 合成器（Kick/Hi-hat/Saw Bass）与节拍同步视觉；切换 `轨道频谱 / 波形隧道 / 粒子星云` 三种模式与三套配色；点击「跳转高潮 Drop (16s)」进入高能段落；点击「● 渲染视频 (4s)」通过 `canvas.captureStream(30)` + `MediaRecorder` 实时渲染并下载 `.webm` 视频文件；也可导出 PNG 静帧与预设 JSON。

## 一键验收复验（本机 Python + Playwright Chromium）
```bash
python verify_uniqueness.py
python score_rubric.py
python verify_playwright.py
```
`verify_playwright.py` 自动启动随机空闲端口本地 HTTP server，在 1280×800 视口下进行真实点击、滑块、模式/配色切换与 4 秒视频录制下载，生成全新截图到 `evidence/` 并写入 `clean_verify.log`。

## 干净环境实测结论（见 evidence/clean_verify.log）
- Rubric 判据：**30/30 全部 True**（布尔 True；独立静态脚本 20/20 退出码 0）
- 浏览器 Console 错误：**0**；PageError：**0**
- 视频生成实测：生成 `video/webm;codecs=vp9` 文件大小 **约 1.4 MB（每次实测动态生成，>500KB）**，EBML 文件头魔数 `1a45dfa3` 校验通过（非空假文件）。
- 时间轴跳转：Drop 跳转至 16.00s 精确生效；三种视觉模式画布像素签名两两不同；遥测面板 FPS/帧计数/三频能量实时更新。
