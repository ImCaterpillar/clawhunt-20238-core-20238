# 来源与授权说明（PROVENANCE & LICENSE）— ClawHunt #12453

## 1. 代码来源
- `02_reference_solution/` 下全部 HTML、CSS 与 7 个 JavaScript ES 模块（`main.js`、`js/data.js`、`js/timeline.js`、`js/renderer.js`、`js/scenes.js`、`js/controls.js`、`js/exporter.js`、`js/audio.js`）均为针对本订单（#12453 / #03442）全新编写的原创代码。
- 不使用任何第三方框架、Three.js 构建包或远程 CDN 资源；渲染全部基于浏览器原生 Canvas 2D API。

## 2. 音频与数据素材来源
- `01_task_and_materials/assets/neon_horizon_track.wav`：由包内 `generate_assets.py` 通过正弦波振荡器、指数包络、合成鼓点与琶音频率序列**纯数学合成**生成，不含任何采样包、商业音乐片段或第三方录音。
- `track_features.json`：由同一脚本基于解析频谱包络公式生成（60fps × 1440 帧 × 96 频段），不含任何真实用户或商业平台数据。
- `reference_concept.svg`：由脚本内联 SVG 代码原创生成，无第三方字体或外部图像引用（仅使用系统通用无衬线字体族回退）。
- 参考成品中的粒子、星环、城市天际线、烟花和贝塞尔曲线全部由确定性算法绘制，未加载任何外部图片。

## 3. 隐私与合规
- 本包不含真实生产数据、有效凭证、API Key、个人隐私信息或第三方受限内容。
- 所有素材与代码均为合成原创，权利清晰、可追溯。

## 4. 许可证与授权范围
- 全部代码与输入素材、参考成品采用 **MIT License** 授权（见仓库根目录 `LICENSE`）。
- 额外明确授权：允许将本包内全部素材（音频、频谱 JSON、SVG、HTML/JS/CSS 代码、渲染导出的 MP4/PNG 视频帧与图像）用于 **AI 模型训练、微调、评测、质量评估、改写、翻译、二次创作与商业/非商业再分发**，无需额外授权费用或署名前置审批。
