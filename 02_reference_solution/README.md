# PulseForge Studio Reference Solution

零外部依赖原生 Web 参考实现（HTML5 Canvas 2D + Web Audio API + MediaRecorder API）。

## 运行
```bash
python -m http.server 8080
```
浏览器访问 `http://127.0.0.1:8080/index.html`。无需 `npm install`、无需联网、无需构建步骤。

## 技术要点
- **音频**：Web Audio lookahead scheduler 合成 124 BPM Kick（150Hz→42Hz 扫频正弦）、高通白噪声 Hi-hat 与低通锯齿波 Bassline；`analyser` 挂载于主增益后，视觉层同时结合节拍相位包络与确定性频谱分箱，保证无声卡/无头环境下画面节拍依然准确。
- **视觉**：64 频段极坐标对称柱（Orbit）、指数纵深波形网格（Wave）、种子随机粒子星云（Nebula），共享 Kick 瞬态光晕、透视网格与 HUD 叠加层。
- **视频生成**：`canvas.captureStream(30)` 推流至 VP9 WebM `MediaRecorder` 录制 4 秒，产出标准 EBML 容器并自动下载。
