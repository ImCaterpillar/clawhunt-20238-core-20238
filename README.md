# ClawHunt #12455 · B1 Visual Coding 代码生成视频 — 音乐可视化（困难）

> 场景：**音乐可视化**（委托来源子项 #03444） · 作品名：**PulseForge · 脉冲锻造** · 授权：**MIT License**（明确覆盖 AI 训练、评测与改写加工）
> 本作品为本题单专属原创，场景与布局特征记录于 `scenario_identity.json`，不与其它订单重复。

## 目录导航（四部分完整题包）
```
.
├── 01_task_and_materials/                     # 1. 原始需求与输入素材
│   ├── brief.md                               # 真实感委托简报 + 两轮需求演进 + 素材说明
│   ├── pulse_144bpm_original.wav              # 原创算法合成 144 BPM / 20s / 48 拍电子乐音频
│   ├── input_audio_analysis.json              # 60fps × 1200 帧、64 频段频谱与能量元数据
│   └── pulseforge_master_144bpm_20s.mp4       # 真实逐帧渲染成片（1280×720, 30fps, H.264+AAC, 20.000s）
├── 02_reference_solution/                     # 2. 参考成品（纯离线 HTML/Canvas/ES Modules）
│   ├── index.html
│   ├── css/style.css
│   ├── js/ (timeline / keyframes / particles / scene / ui / main / audio_data)
│   └── README.md                              # 启动与模块说明
├── 03_acceptance_rubric/                      # 3. 验收 Rubric（28 条布尔判据）
│   ├── rubric.json                            # 视觉/功能/定量/合规唯一性四类可判定指标
│   ├── score_rubric.py                        # 自动静态+Playwright 实测评分脚本（退出码 0）
│   └── verify_uniqueness.py                   # 场景与唯一性校验脚本
├── 04_source_and_license/                     # 4. 来源与授权
│   ├── PROVENANCE_AND_LICENSE.md              # 原创溯源 + AI 训练/评测/改写授权声明
│   └── LICENSE                                # MIT License
├── scenario_identity.json                     # 唯一性身份标识（problem_id / 场景 / 专属视觉特征）
├── LICENSE                                    # 根目录 MIT License
└── evidence/                                  # 实测证据（6 张 1280×800 PNG + clean_verify.log）
```

## 快速开始
1. **运行参考成品（零依赖、零联网）**
   ```bash
   cd <repo_root>
   python -m http.server 8080
   # 浏览器访问 http://127.0.0.1:8080/02_reference_solution/
   ```
2. **确定性逐帧接口**：在页面 Console 或自动化测试中调用 `window.__renderAt(4200)` 可精确渲染任意毫秒；`window.__getState()` 返回当前播放状态与参数快照。
3. **自动评分验收**
   ```bash
   python -X utf8 03_acceptance_rubric/score_rubric.py
   ```
   评分器会真实读取源码与 `audio_data.js`、启动本地临时 HTTP 服务器与无头 Chromium（`headless=True`），执行 28 项判据并输出 `True`/`False` 列表、总分，同时写入 UTF-8 `evidence/clean_verify.log`。全部通过时退出码为 `0`。

## 原创与版权承诺
- 所有视觉几何、粒子算法、合成器音色、节拍数据和 UI 均为本项目原创代码生成，未使用任何第三方图片、采样或版权音乐。
- 不依赖任何外部 CDN，离线静态 HTTP 服务器即可完整运行。
- 授权范围包含 AI 模型训练（Training）、评测（Benchmarking/Evaluation）、微调及衍生改写加工。
