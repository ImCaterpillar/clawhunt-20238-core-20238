# ClawHunt #10196 · B1 Visual Coding 迷宫寻路（困难）— 星穹迷宫 Aether Labyrinth

本仓库为订单 **#10196**（题号 #01269，题型：B1 Visual Coding 网页游戏 · 迷宫寻路 · 困难）的专属原创完整评测题包。`scenario_identity.json` 记录唯一场景标识，可运行 `python verify_uniqueness.py` 校验。

## 目录结构

- `01_task_and_materials/`：原始需求委托书 `brief.md`（含两轮真实需求演进）与迷宫参数 `seed_config.json`（素材为纯程序化生成，无第三方素材）。
- `02_reference_solution/`：完整可离线运行的参考成品（原生 HTML5 + CSS3 + ES Modules JS，零外部 CDN / 零后端 API / 零 Key）。
- `03_acceptance_rubric/`：`rubric.json`（30 条覆盖结构、依赖、视觉、功能、算法、质量维度的「是/否」判据）与 `score_rubric.py` 自动评分脚本。
- `04_source_and_license/`：来源与 MIT 授权说明（明确覆盖 AI 模型训练、评测与改写加工）。
- `evidence/`：Python Playwright（headless=True）实测产生的 6 张 1280×800 高清交互截图与 `clean_verify.log`。

## 一键启动参考成品

```bash
cd 02_reference_solution
python -m http.server 8765
# 浏览器打开 http://127.0.0.1:8765
```

## 运行自动评分

```bash
python 03_acceptance_rubric/score_rubric.py
```
退出码为 0 表示全部判据为 True（Q01/Q02 依赖 `evidence/` 中已生成的验证日志与截图）。

## 核心玩法与算法特性

1. **种子可复现迷宫**：Mulberry32 随机数 + 递归回溯 carving + 少量 braid 开口；标准 21×21 / 困难 31×31 / 梦魇 41×41。
2. **星髓收集与星门解锁**：3 枚远端星髓碎片全部回收后激活出口；巡逻哨兵光灵往返巡逻，碰撞折跃回起点并 +5 步。
3. **战争迷雾与探索雷达**：圆形视野光照 + 已探索迷雾记忆 + 仅显示已探索区域的小地图。
4. **寻路算法实验室**：BFS / DFS / A* 在真实迷宫拓扑上搜索最近未收集星髓（集齐后指向出口），动画绘制访问前沿与最终路径，实时统计访问节点、路径长度与计算耗时；另提供有限次数最短路径提示。
