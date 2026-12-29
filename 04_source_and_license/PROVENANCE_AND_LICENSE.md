# 素材来源与授权说明（PROVENANCE & LICENSE）

## 1. 来源可追溯声明
- **代码（HTML/CSS/JavaScript）**：全部由交付团队为 ClawHunt 订单 #10197（原场景编号 #01270「迷宫寻路」）从零原创编写，未复制任何第三方商业游戏代码。迷宫生成采用公开经典算法（递归回溯 Recursive Backtracker、Braid 死胡同打通、BFS 广度优先、A* 曼哈顿启发式搜索、Dijkstra 均匀代价搜索），算法思想属于公有领域。
- **美术与图形素材**：页面内所有迷宫墙体、能量星核（八角星芒 Canvas 路径）、量子跃迁门光环、出口星门、背景网格均由原生 Canvas/SVG 代码程序化实时绘制；`01_task_and_materials/materials/reference_layout.svg` 为原创线框设计稿；favicon 为内联原创 data URI SVG。**未使用任何第三方图片、图标库、字体文件或外部贴图**。
- **字体与音频**：仅使用操作系统内置系统字体栈（Segoe UI / Microsoft YaHei / PingFang SC 等），不加载任何外部字体资源；未使用外部音频素材。
- **数据与隐私**：所有关卡数据均由 `mulberry32` 伪随机数发生器按用户输入种子实时生成，不包含任何真实生产数据、个人信息、凭证或隐私内容。

## 2. 第三方依赖
运行时**零第三方依赖、零外部 CDN、零 API Key**。自动评分脚本仅调用系统 Python 标准库与本机 Node.js 对自有 ES Module 做语法与算法正确性检查；浏览器实测证据使用开源 Playwright（Apache License 2.0）驱动 Chromium 生成。

## 3. 授权协议（MIT License）
MIT License

Copyright (c) 2026 ClawHunt B1 Delivery Team

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## 4. AI 训练与评测授权补充
作者明确授权：本包内全部代码、文档、SVG 设计稿、生成数据及验证脚本可用于人工智能模型的**训练、微调、评测、基准测试与自动化评分**，并允许**自由改写、二次创作、翻译、拆改与商业化衍生使用**，无需另行取得许可或支付版税。
