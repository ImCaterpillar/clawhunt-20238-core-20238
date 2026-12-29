# NEON HORIZON — 音乐可视化代码生成视频题包 (ClawHunt #12453 / 客户委托 #03442)

> 本作品为订单 **#12453（B1 Visual Coding · 音乐可视化 · 中等 · 代码生成视频）** 专属原创题包。
> 唯一产品名：**NEON HORIZON — 音乐可视化影像工厂**；签名主题色：深空紫 `#05030f/#24134f` + 电光青 `#00f0ff` + 霓虹品红 `#ff2bd6`。与其他订单不重复（唯一性声明见 `scenario_identity.json` 与 `verify_uniqueness.py`）。

## 1. 题包结构（四部分同目录）

```text
repo/
├── 01_task_and_materials/          # ① 原始需求（含 3 轮演进）+ ② 输入素材
│   ├── brief.md                    # 客户委托简报（第1轮需求 + 第2/3轮演进）
│   ├── generate_assets.py          # 确定性生成 WAV / 频谱 JSON / 参考 SVG 的源码
│   └── assets/
│       ├── neon_horizon_track.wav  # 24.0s / 22.05kHz 立体声 / 120 BPM 原创合成音乐
│       ├── track_features.json     # 60fps × 1440 帧 × 96 频段频谱 + 48 个节拍点 + 章节
│       └── reference_concept.svg   # 客户确认视觉参考稿 (1280×720)
├── 02_reference_solution/          # ③ 参考成品（完整可运行代码 + 构建说明）
│   ├── index.html                  # 页面入口（纯原生 ES Module，零外部 CDN）
│   ├── styles.css
│   ├── main.js                     # 启动入口、__renderAt(ms) 接口、键盘快捷键
│   ├── js/
│   │   ├── data.js                 # 常量、4 套配色预设、默认配置、频谱插值采样
│   │   ├── timeline.js             # TimelineEngine：播放/暂停/seek/步进/倍速/循环/书签
│   │   ├── renderer.js             # VisualRenderer：背景/星尘/辉光/镜头/HUD/转场
│   │   ├── scenes.js               # 4 个独立章节场景算法 + 逐字字幕排版
│   │   ├── controls.js             # ControlPanel：面板绑定/localStorage/书签 UI
│   │   ├── exporter.js             # 参数 JSON / PNG / 确定性 WebM 视频导出
│   │   └── audio.js                # 可选 WebAudio 原声同步播放
│   ├── assets/                     # 前端本地加载的音频与频谱 JSON
│   └── preview/
│       └── neon_horizon_12453.mp4  # 预渲染 24s H.264 高清成品视频（约 11.4 MB）
├── 03_acceptance_rubric/           # ④ 验收 Rubric（32 条是/否判据）
│   ├── rubric.json                 # 视觉 / 交互功能 / 定量结果分类布尔判据
│   ├── score_rubric.py             # 自动评分脚本（全 True 退出码 0）
│   └── score_report.json
├── 04_source_and_license/
│   ├── LICENSE                     # MIT License
│   ├── PROVENANCE_AND_LICENSE.md   # 素材与代码来源、AI 训练/评测/改写授权
│   └── LICENSE
├── evidence/                       # 6 张 1280×800 PNG 证据截图 + clean_verify.log
│   └── exported_samples/           # Playwright 实测导出的 JSON / PNG / WebM 文件
├── tools/
│   ├── render_video.py             # 通过 __renderAt(ms) 逐帧渲染并用 ffmpeg 合成 MP4
│   └── verify_playwright.py        # 无头浏览器端到端测试 + 截图 + 日志 + 评分
├── scenario_identity.json          # 场景与题型唯一性身份标识
├── verify_uniqueness.py            # 唯一性自动校验脚本
├── LICENSE                         # MIT License
└── README.md
```

## 2. 一键启动（干净环境、纯离线）

要求：现代浏览器（Chrome / Edge / Chromium）与 Python 3.9+（用于本地静态服务器）。

```bash
cd 02_reference_solution
python -m http.server 8080
# 浏览器打开 http://127.0.0.1:8080/index.html （完全离线，无需 npm / 无需联网）
```

可选原声：点击控制台「🔈 开启原声」按钮（浏览器自动播放策略要求用户手势，不影响画面播放）。

## 3. 与原始需求逐条对应

| 委托要求 | 参考成品实现 |
| --- | --- |
| 24s、120 BPM 原创电子乐 + 频谱素材 | 22.05kHz WAV（24.000s）+ 1440×96 频谱矩阵 + 48 个精确 0.5s 间隔节拍 |
| 四个不同视觉章节 | I `sceneNebula`（径向96频谱光环+3层闭合贝塞尔声波环+贝塞尔光轨）；II `sceneCore`（能量核球+3D投影双粒子环+节拍冲击波环+实时BPM面板）；III `sceneVelocity`（透视滚动地平线网格+合成波落日+隧道频谱+贝塞尔光带+速度流光）；IV `sceneHorizon`（地平线落日+水面波光+频谱城市天际线+节拍烟花） |
| 多层渐变/粒子/贝塞尔/字幕/镜头过渡 | 径向星云辉光、多层视差星空与粒子尘埃、逐字错峰 `drawLetters`、章节边界交叉淡化 + 闪光扫环 |
| 播放/暂停/拖拽/倍速/逐帧/循环/书签 | `TimelineEngine` 完整支持（0.5x/1x/1.5x/2x、±1/60s 步进、4 默认书签 + 自定义增删跳转） |
| 参数面板/预设/文案/localStorage | 密度、增益、光晕、速度 4 滑杆；主副色拾色器 + 4 套预设；主副标题与角标实时编辑；80ms 防抖写入 `localStorage` 并在刷新后恢复 |
| 参数导出与画布导出 | 导出 JSON（含完整 config 与书签）、导出 1280×720 PNG、导出基于 MediaRecorder 逐帧确定性 WebM 视频 |
| 预渲染 MP4 交付视频 | `02_reference_solution/preview/neon_horizon_12453.mp4`（24s，由 `tools/render_video.py` 驱动 `window.__renderAt` 逐帧确定性渲染后 ffmpeg 编码） |
| 确定性测试接口 | `window.__renderAt(ms)` 立即暂停并精确渲染任意毫秒帧；`window.__getState()` 返回当前状态 |

## 4. 自动验收与测试复现

```bash
# 1. 唯一性校验
python -X utf8 verify_uniqueness.py

# 2. Playwright 无头端到端测试（自动启临时本地端口，0 弹窗，headless=True）
#    覆盖播放/暂停、时间跳转、滑块拖拽、参数实时生效、配色与场景切换、
#    localStorage 持久化、书签跳转、JSON/PNG/WebM 导出，并断言 0 console/page 错误
python -X utf8 tools/verify_playwright.py

# 3. 单独运行 32 项 Rubric 自动评分（全部 True 时退出码 0）
python -X utf8 03_acceptance_rubric/score_rubric.py
```

## 5. 版权与授权

代码、合成音乐、频谱数据、SVG 参考稿、渲染视频均为本项目原创生成。采用 **MIT License**（见 `LICENSE`），并明确授权用于 **AI 模型训练、评测、改写与二次创作**（详见 `04_source_and_license/PROVENANCE_AND_LICENSE.md`）。
