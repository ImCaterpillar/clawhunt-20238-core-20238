# 星穹迷宫（Aether Labyrinth）参考成品启动说明

纯原生 HTML5 + CSS3 + ES Modules JavaScript，无任何外部 CDN 与后端依赖。

```bash
python -m http.server 8765
```
访问 `http://127.0.0.1:8765`。

- 方向键 / WASD 或左下方向盘移动；中央 ✦ 按钮使用最短路径提示（3 次）。
- 右侧实验室切换 BFS / DFS / A*，点击「运行演示」或「单步推进」观察路径搜索。
- 顶部可输入种子、切换三档难度；集齐 3 枚星髓后抵达星门通关。
