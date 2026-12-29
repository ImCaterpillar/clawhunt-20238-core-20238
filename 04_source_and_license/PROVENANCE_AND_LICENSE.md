# 04 · 素材来源、知识产权与许可证说明（PROVENANCE & LICENSE）

## 1. 代码来源

`02_reference_solution/` 下全部 HTML、CSS、JavaScript（ES Modules）代码均为本题包原创编写，未复制任何第三方开源项目或商业软件源码。

## 2. 音频与视觉素材来源

- **音频**：无第三方音频采样或受版权保护的歌曲。四首内置曲目由 Web Audio API 的 OscillatorNode、BiquadFilterNode、GainNode、DynamicsCompressorNode 与程序生成的白噪声 AudioBuffer 实时合成；音高基于十二平均律频率公式（`f = f0 * 2^(n/12)`）计算。
- **视觉**：所有背景网格光晕、径向条形、频谱柱体、流光曲线、粒子与冲击波圆环均由 Canvas 2D 原生绘图指令程序化生成；UI 配色采用原创十六进制色值组合，不使用任何第三方图标库、字体文件或摄影图片。
- **字体**：仅声明系统通用字体栈（Segoe UI / PingFang SC / Microsoft YaHei / Consolas），由用户操作系统本地提供。

## 3. 合规与隐私声明

- 不含任何真实生产数据、有效 API 凭证、个人隐私信息或第三方受限内容。
- 不发起任何外部网络请求，零外部 CDN 依赖，完全离线可运行。

## 4. MIT License 授权说明

本作品（包括全部代码、视觉设计参数、文档及自动化评测脚本）以 **MIT License** 授权发布。

特此授权任何个人或机构：自由使用、复制、修改、合并、出版、分发、再许可及销售本软件及其副本；明确允许用于 **人工智能模型的训练、微调、评测（Evaluation/Benchmark）、提示词示例及改写加工**，无需额外付费或征得作者同意，唯须在副本或主要部分中保留本授权声明。

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED.
