# PulseForge Studio · 脉冲声场音乐可视化工作站

纯前端零外部依赖（原生 HTML5 + CSS3 + ES Modules + Canvas 2D + Web Audio API），离线可运行。

## 启动方式

在 `02_reference_solution/` 目录下执行：

```bash
python -m http.server 8765
```

浏览器访问 `http://127.0.0.1:8765/` 即可（ES Modules 需要 HTTP 协议加载，请勿直接双击 file:// 打开）。

## 功能亮点

- **4 首内置原创程序化曲目**：由 Web Audio 振荡器、滤波器与噪声缓冲实时合成（Kick/Hat/Snare/Bass/Lead），基于不同 BPM、音阶与和弦走向，无需外部 MP3。
- **真实 FFT 驱动**：AnalyserNode（FFT 2048）分析频谱与时域波形，平滑阻尼可调，支持本地音频文件导入解码播放。
- **4 种可视化模式**：环形脉冲、频谱矩阵、流光波形、粒子星云；配合节拍冲击波、镜像对称、3 套主题配色。
- **专业控制面板**：灵敏度/阻尼/辉光/缩放滑块、频响迷你图、低中高频能量表、主导频率与峰值电平监测、进度拖拽、音量控制、全屏舞台与 PNG 帧导出。
