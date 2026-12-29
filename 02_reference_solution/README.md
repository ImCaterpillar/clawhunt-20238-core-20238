# 02_reference_solution — AURELIA / KINETIC STAGE 05360

本目录为 B1「动效复刻」题包的完整可运行参考成品，严格对应 `../01_task_and_materials/brief.md` 两轮需求与 `motion_spec.json`。

## 一键启动（离线、零依赖）

无需 `npm install`、无需任何外部网络/CDN。在**本目录**（`02_reference_solution/`）下启动任意静态 HTTP 服务即可（不要直接用 `file://` 打开，因为 ES Module 与 `fetch` 需要 HTTP 协议）：

```bash
cd 02_reference_solution
python -m http.server 8765
# 浏览器访问 http://127.0.0.1:8765/
```

## 核心实现要点
- `js/engine.js`：`KineticEngine` 确定性运动引擎。2600 粒子四种参数形态（Helix / Torus / Glyph / Supernova），所有时间轴姿态、形变、爆发、辉光、相机推拉旋转均为 `clock` 的纯函数；逐粒子 0~0.35s 空间错峰形变（`seeds[i*4+2]` 归一化位置 + 随机相位）；空间哈希网格 O(N) 连线检索；半分辨率离屏 Canvas `blur` + 加色混合 bloom；冲击波环与鼠标弹簧引力/斥力场。
- `js/main.js`：HUD、左侧玻璃拟态 Stage Console、底部 16s 主时间轴（6 个关键帧标记可点击跳转）、播放/暂停、0.25x~2x 倍速、滑块实时调节、主题切换、键盘快捷键、`prefers-reduced-motion` 支持，以及 `window.__STAGE__` 测试接口。
- `motion_spec.json`：与 `01_task_and_materials/motion_spec.json` 完全一致的参数源副本，保证参考成品独立目录也可运行。

## 测试接口速查
```js
window.__STAGE__.seek(11.2)        // 跳至 BRAND REVEAL 关键帧
window.__STAGE__.setForm('torus')  // 手动形态覆盖
window.__STAGE__.getState()        // 返回 clock/form/weights/bloom/activeLinks 等状态
window.__STAGE__.triggerPulse()    // 触发冲击波环
window.__STAGE__.reset()           // 重置时间与参数
```
