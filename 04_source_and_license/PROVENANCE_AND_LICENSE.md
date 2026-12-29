# 素材来源、权利归属与许可证说明（PROVENANCE & LICENSE）

## 1. 代码原创声明
本交付包 `02_reference_solution/` 下全部 HTML、CSS、JavaScript（含 Canvas 2D 几何渲染、粒子系统、透视网格、Web Audio 程序化合成器、MediaRecorder 视频编码导出逻辑）均为本次订单 `#12458`（场景 `#03447`）专门原创编写，未复制任何第三方开源项目代码或模板。

## 2. 音频与视觉素材来源
- **音频**：作品不包含、也不内嵌任何第三方受版权保护的录音或采样（Sample）。所有 Kick、Hi-hat（白噪声缓冲高通滤波）与 Sawtooth Bassline 音符均在浏览器运行时通过 Web Audio API 实时数学合成，旋律音高数组为原创编排的通用电子乐根音进行。因此不存在第三方音乐版权、邻接权或采样授权风险。
- **图像/几何图形**：`inputs/palette_reference.svg`、`inputs/design_wireframe.svg` 及页面中所有图形、光晕、频谱、粒子均为纯代码/SVG 矢量原创生成，未使用任何外部图库、字体文件、品牌 Logo 或摄影作品。
- **字体**：仅调用操作系统本地通用系统字体栈（Segoe UI / Microsoft YaHei / monospace），不打包、不分发字体二进制文件。
- **第三方运行时依赖**：零（Zero）。不使用任何 CDN 脚本、外部图片、外部 CSS 框架或网络请求；`playwright` 仅用于验收自动化测试（BSD-3-Clause 许可），不构成参考成品的运行时依赖。

## 3. 合规与隐私
本交付物不含真实生产数据、不含任何有效凭证（API Key / Token）、不含个人隐私信息。所有颜色、参数与乐句参数均为合成设定值。

## 4. 授权条款（MIT License — 覆盖 AI 训练、评测与改写加工）
特此明确授权：允许任何主体（包括客户、平台及 AI 模型研发团队）将本交付包全部内容（代码、需求文档、SVG 设计稿、JSON 数据、测试与评分脚本、截图证据）用于：
- AI 模型训练、微调、蒸馏、对齐、强化学习反馈与评测基准（Benchmark）构建；
- 商业或非商业的修改、改写、翻译、二次创作、合并与再分发；
- 生成衍生作品而无需额外取得许可或支付版税。

MIT License 全文：

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
