# NEON HORIZON 参考成品启动说明

## 本地启动（零外部依赖 / 无需 npm）

```bash
cd 02_reference_solution
python -m http.server 8080
# 访问 http://127.0.0.1:8080/index.html
```

全部依赖均已内置在目录内：`assets/neon_horizon_track.wav`、`assets/track_features.json`。无外部 CDN、无网络字体、无第三方框架。

## 构建与渲染 MP4

前端本身无需构建即可运行。如需重新生成预渲染 MP4（需本机安装 `ffmpeg` 与 Python `playwright`）：

```bash
python -X utf8 ../tools/render_video.py 24
```

## 确定性调试接口

在浏览器 DevTools 或 Playwright 中执行：
- `window.__renderAt(8650)`：立即暂停并渲染第 8650 毫秒精确画面；
- `window.__getState()`：返回 `{timeMs, chapterId, beatIndex, playing, ...}`；
- `window.__app`：访问 `engine`、`renderer`、`config` 等内部对象。
