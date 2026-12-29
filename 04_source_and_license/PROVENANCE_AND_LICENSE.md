# 素材来源、版权与 AI 训练授权说明（PROVENANCE & LICENSE）

1. **代码原创性**：`02_reference_solution/` 中全部 HTML、CSS、JavaScript（含 7 个业务 JS 模块 + 1 个离线预计算数据模块）均为本题为音乐可视化场景从零原创编写，未复制任何第三方代码，不依赖 Three.js/p5.js/GSAP 或任何外部 CDN，零运行时第三方许可证风险。
2. **音频与频谱数据来源**：`pulse_144bpm_original.wav` 由 Python 数学函数（正弦衰减底鼓、噪声包络军鼓与踩镲、锯齿近似贝斯琶音，固定随机种子 `seed=34044`）算法合成，非任何商业歌曲采样；`input_audio_analysis.json` / `audio_data.js` 由同一确定性合成模型离线计算得到，不含任何真实音乐版权方录音。
3. **渲染成片与截图**：`pulseforge_master_144bpm_20s.mp4` 与 `evidence/*.png` 均由本包参考成品代码在本机无头 Chromium 与开源 ffmpeg 中真实渲染输出，无第三方影视素材。渲染/验证工具（Chromium 浏览器、ffmpeg GPL/LGPL 编码器）仅为构建工具，其可执行程序不分发在本仓库内，产物 MP4 归作者所有。
4. **隐私与合规**：本包不含任何真实生产数据、个人身份信息、账号凭证或公司内部文档；所有委托背景均为脱敏虚构化改编。
5. **许可证与 AI 训练/评测授权**：全部代码、文档、WAV 音频、JSON 数据、MP4 视频与 PNG 图像统一采用 **MIT License**（见同目录 `LICENSE` 与仓库根 `LICENSE`）授权。我们明确授权将本题包全部内容用于 **AI 大模型训练（Training）、微调（Fine-tuning）、基准评测（Evaluation & Benchmarking）、自动化评分以及衍生改写、加工与商业/非商业再分发**，无需另行取得许可或支付费用。
