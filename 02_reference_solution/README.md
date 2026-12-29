# PulseForge · 脉冲锻造（参考成品）

## 一键启动（纯离线，零 npm / 零 CDN）
在仓库根目录执行：
```bash
python -m http.server 8080
```
浏览器打开 `http://127.0.0.1:8080/02_reference_solution/`。
若仅直接双击 `index.html`（file:// 协议），ES Module 会被浏览器 CORS 策略拦截，请使用上述任意静态 HTTP 服务（VS Code Live Server / npx serve / python http.server 均可）。

## 模块架构（手写源码 1200+ 行，另含自动生成的确定性频谱数据模块 audio_data.js）
- `index.html` / `css/style.css`：暗色专业导演工作站 UI，主舞台 16:9 Canvas + 顶部状态芯片 + 右侧参数检查器 + 底部时间轴。
- `js/timeline.js`：`TransportClock` 播放时钟、四段落划分、480ms 交叉过渡包络、拍点相位计算、时间码格式化、3 条关键帧轨道数据。
- `js/keyframes.js`：缓动函数、配色板（Nebula/Inferno/Glacier/Aurora）RGB 插值、随段落与节拍呼吸的镜头推拉升降/横摇/旋转求值。
- `js/particles.js`：无状态哈希确定性粒子系统（位置仅为 `ms` 与粒子索引的函数，可任意跳帧而不漂移），含放射星芒光束。
- `js/scene.js`：四大视觉母题（透视多边形隧道、超新星核心+冲击波+频谱王冠、合成器波地平线+晶体频柱、利萨茹谐波光笼+极光丝带）、径向频谱环、波形线、动态排版与片尾定版。
- `js/ui.js`：Canvas 时间轴标尺（段落色带+能量缩略图+拍点刻度+3 轨道关键帧菱形标记+自定义书签）、全部按钮/滑块/快捷键/localStorage/可选 WAV 音频监听。
- `js/main.js`：主循环与 `window.__renderAt(ms)`、`window.__getState()` 测试接口。

## 快捷键
`Space` 播放/暂停 · `←`/`→` 逐帧后退/前进 · `L` 切换循环 · `1`~`4` 跳转四大段落起点。
