# 墨潮工坊 InkTide Studio — 参考成品运行说明

## 一键启动（零外部依赖 / 离线可用）

由于作品使用原生 ES Module (`type="module"`)，请通过任意本地静态 HTTP 服务器启动（不要直接双击 `file://`）：

```bash
cd 02_reference_solution
python -m http.server 8765
# 浏览器打开 http://127.0.0.1:8765/index.html
```

完全离线可用，不请求任何外部字体、CDN 或图片资源。

## 模块结构

| 文件 | 职责 |
| --- | --- |
| `index.html` / `styles.css` | 三栏工作台布局、主题 CSS 变量、原生 SVG CSS keyframes |
| `js/sceneData.js` | 3 个场景元数据、3 套配色 Token、四阶段时间轴定义 |
| `js/svgScene.js` | 原生 SVG DOM 构建器（`defs` 渐变/水彩滤镜/投影/clipPath、墨线、晕染、运动轨迹、笔尖） |
| `js/timeline.js` | 基于 `requestAnimationFrame` 的主时钟：播放、暂停、重播、seek、倍速 |
| `js/animations.js` | 逐帧确定性渲染：`stroke-dashoffset` 勾线、水彩淡入、光束旋转、`getPointAtLength` 轨迹巡航 |
| `js/controls.js` | 播放控制、滑块、画廊、主题、tooltip、键盘快捷键、`localStorage` 持久化 |
| `js/exportSvg.js` | 将当前帧序列化为独立 SVG（内联样式与动画参数）并 Blob 下载 |
| `js/app.js` | 入口装配与 `window.__inktide` 调试/测试接口 |

## 快捷键

`Space` 播放/暂停 · `R` 重播 · `←`/`→` 快退/快进 0.5s · `1`/`2`/`3` 切换场景 · `T` 切换主题 · `E` 导出当前帧 SVG。
