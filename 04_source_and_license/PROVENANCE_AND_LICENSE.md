# 来源、许可证与合规授权说明（PROVENANCE & LICENSE）

## 1. 素材与数据来源可追溯性
- **开普勒轨道根数（orbital_elements.json / data.js）**：半长轴 a、偏心率 e、轨道倾角 i、平黄经 L、近日点黄经 ϖ、升交点黄经 Ω 以及对应每儒略世纪变化率，全部取自 NASA Jet Propulsion Laboratory (JPL) Solar System Dynamics 工作组发布的公开参考表 *Keplerian Elements for Approximate Positions of the Major Planets*（Standish 1989/2000，适用历元区间 1800 AD – 2050 AD）。
  - 原始页面：https://ssd.jpl.nasa.gov/planets/approx_pos.html （仅作学术出处标注，本作品运行时**绝不发起任何外部网络请求**）。
  - 该表由美国政府机构 NASA/JPL 工作人员在其官方职责范围内编制，属于美国公有领域（Public Domain / 17 U.S.C. §105），可自由使用、转载与改编。
  - 本包所做的加工：将 ϖ 转换为近心点幅角 ω = ϖ − Ω、将平黄经转换为初始平近点角 M₀ = L − ϖ、将每世纪平黄经速率 L_rate 换算为每平均太阳日平均运动 n_deg_day = L_rate / 36525，并补充行星赤道半径、公转周期与展示配色（基于 NASA 行星概况手册公开数值）。
- **参考视觉构图图（reference_chart.svg）**：为本委托第 1 轮需求专门原创绘制的 SVG 线框示意图（渐变、椭圆几何坐标均由脚本与手写路径原创构建），不引用任何第三方图标库或商业设计稿。
- **前端代码、Canvas 渲染与样式（02_reference_solution/）**：HTML5、CSS3 与 ES Module JavaScript 全部为本次任务原创编写；星空背景与主小行星带由确定性伪随机种子 `mulberry32(469613707)` 在代码内程序化生成，零外部图片素材。

## 2. 合规性声明
- 不含任何真实企业/机构内部生产数据、账号密码、API Key 或其他有效凭证。
- 不含真实个人姓名、电话、住址、身份证号等个人隐私信息（场景中的客户仅以匿名「航天科普馆客户」角色出现）。
- 不打包、不修改、再许可任何第三方专有代码；未使用任何外部 npm 包或 CDN 脚本。

## 3. 许可证（MIT License）与 AI 训练/评测专项授权
本交付包中的全部原创内容（包括但不限于题面文档、参考图 SVG、参考实现源代码、rubric、评分脚本与验证脚本）均采用 **MIT License** 授权：

> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
> The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

**AI 模型训练与评测专项授权**：版权所有人特此明确授予 ClawHunt 平台及其客户永久、全球范围、免版税、不可撤销的非独占许可，允许将本交付包全部内容用于 **AI 大模型训练、微调、强化学习奖励信号计算、自动化评测基准（Benchmark）构建、人工/模型评审对照、数据蒸馏，以及在此基础上进行自由修改、裁剪、翻译、重构与二次创作（改写加工）**，并允许对上述衍生成果进行商业或非商业分发。第三方公有领域数值数据（NASA JPL 轨道根数）亦不受任何额外限制。
