# 原始委托 Brief — AURELIA KINETICS 发布秀主舞台动效复刻（B1 · 动效复刻 · 困难）

## 客户与背景
客户是一家先锋电子音乐与空间艺术厂牌 **AURELIA KINETICS**，将在年度发布秀主舞台 LED 大屏与线上预热页同步播放一段品牌开场交互视觉。设计团队已完成视觉定稿（见 `reference_frames/` 六张关键帧参考图与 `design_tokens.json`）及运动参数规范（`motion_spec.json`），现委托前端创意开发按参考稿与参数表 **1:1 复刻动效与舞台控制台**。

## 第 1 轮需求（基础舞台与粒子系统）
1. 纯前端交付：使用 HTML5 Canvas 2D + SVG + 原生 ES Module JavaScript（**禁止依赖任何外部 CDN、字体服务或构建后未打包的网络资源**），在本地 HTTP 服务下离线可运行。
2. 舞台主视觉：深空黑底（`#07080D`）+ 微噪点/扫描线质感 + 四色霓虹体系（电青 `#00F0FF`、磁紫 `#7B61FF`、品红 `#FF2E93`、琥珀 `#FFB800`）。
3. **2600 粒子流场编队（Particle Morphing）**：粒子需在以下 4 种目标形态之间平滑插值变形：
   - `helix`：双螺旋 DNA 光带（正弦/余弦相位缠绕，带纵向流动偏移）；
   - `torus`：环面磁场结（环形管面参数方程 + 绕 Y 轴旋转）；
   - `glyph`：品牌字样「AURELIA」采样点阵（离屏 Canvas 绘制文字后像素采样生成目标点）；
   - `supernova`：球壳爆发星云（斐波那契球面分布 + 径向脉冲动效）。
4. **动态连线网络（Constellation Links）**：空间距离小于阈值（默认 58px）的粒子之间绘制半透明连线，线宽与透明度随距离衰减；连线开关可切换。
5. **鼠标引力/斥力场**：鼠标靠近画布时，半径 150px 内粒子受到可切换方向的径向力（Attract 引力 / Repel 斥力），产生局部形变并在松开后弹性回位。

## 第 2 轮演进（关键帧轨道、运镜、后处理与舞台控制台）
设计总监评审第 1 轮后追加：
6. **主时间轴（Master Timeline）**：时长 **16.0 秒**，循环播放；底部时间轴含 6 个关键帧标记：
   - `t=0.0s` `HELIX AWAKEN`（helix，burst=0.15, glow=0.7）
   - `t=2.8s` `HELIX SURGE`（helix，burst=0.85, glow=1.0）
   - `t=5.6s` `TORUS FOLD`（torus，burst=0.1, glow=0.8）
   - `t=8.8s` `ORBITAL RING`（torus，burst=0.45, glow=0.9，高速旋转）
   - `t=11.2s` `BRAND REVEAL`（glyph，burst=0.0, glow=0.6，清晰字形）
   - `t=13.8s` `SUPERNOVA`（supernova，burst=1.0, glow=1.2）
7. **确定性时钟（Deterministic Clock）**：粒子运动、形态插值、脉冲环、运镜必须全部由 `clock`（秒）决定，不能依赖帧间累加漂移；必须支持：
   - Play / Pause、重新开始（Reset 回 0s）；
   - 0.25x / 0.5x / 1x / 2x 倍速切换；
   - 拖动进度条 Scrub 到任意时刻，画面立即精确跳变到该时刻的形态与姿态（在 `window.__STAGE__.seek(t)` 后画面状态可完全复现）；
   - 点击时间轴上的关键帧标记直接跳转并应用该关键帧参数。
8. **形态形变错峰（Stagger）**：形态切换不能全场同时线性插值，每个粒子须依据其空间位置（索引或 X 坐标）获得 **0~0.35s 的错峰延迟**，形成「扫掠式」变形波前。
9. **后处理与氛围层**：
   -  bloom 辉光强度随关键帧 `glow` 插值变化；
   - 全屏 HUD 叠加层（左上品牌标识与实时 FPS/粒子数读数、右上当前形态徽章、底部时间轴控制条）；
   - 冲击波脉冲环（Shockwave Rings）：每次关键帧切换或手动点击「Pulse Trigger」按钮时，从舞台中心向外扩散 2~3 道衰减光环；
   - 运镜（Camera Rig）：根据时间轴产生轻微推拉升降（zoom 在 0.88~1.18 之间周期变化）与旋转（rotation 在 -0.18~0.18 rad 之间变化），可在控制面板中切换「Auto Cam」。
10. **舞台控制台（Stage Console）交互面板**：右侧/左侧控制抽屉或侧栏，包含：
    - 形态直达按钮：`Helix` / `Torus` / `Glyph` / `Supernova`；
    - 滑块实时调节：粒子间连线距离（20~120px）、辉光强度（0~1.5）、粒子尺寸（1~4px）、斥力/引力半径（60~260px）；
    - 模式开关：连线显示（Links）、鼠标场极性（Attract/Repel）、自动运镜（Auto Cam）、色彩主题（Neon / Monochrome / Solar）；
    - 键盘快捷键：`Space` 播放/暂停，`R` 重置，`1/2/3/4` 直达四种形态，`ArrowLeft/ArrowRight` 快退/快进 0.5s（`Shift` 加速为 2s）。
11. **调试与可测试接口**：暴露 `window.__STAGE__` 对象，至少包含：
    - `seek(seconds: number): void`（确定性跳转时间并立即渲染一帧）
    - `setPlaying(playing: boolean): void`
    - `setForm(formName: string): void`（直达形态，写入覆盖状态）
    - `getState(): object`（返回 `{ clock, duration, playing, speed, form, weights: {helix, torus, glyph, supernova}, bloom, linkDistance, pointerMode, autoCam, particleCount, activeLinks, rings }`）
    - `triggerPulse(): void`
    - `reset(): void`
12. **无障碍与响应式**：`prefers-reduced-motion: reduce` 时默认暂停自动播放并显示提示徽标；在 1280×800 分辨率下无横向滚动条、无控件遮挡画布主视觉中心。

## 随附输入素材
- `motion_spec.json`：时长、关键帧、形态参数、颜色令牌、粒子参数、阈值——验收脚本与参考实现共享的唯一事实源。
- `design_tokens.json`：色板、字体栈、面板毛玻璃与描边参数。
- `reference_frames/`：由本设计规范离线确定性渲染导出的 6 张目标关键帧参考图（1280×800 PNG），作为视觉复刻比对基准。
