# 参考动效复刻映射表（Reference-to-Replica Mapping）

本表对照 `reference_frames/` 输入参考关键帧图与 `motion_spec.json` 运动参数稿，说明参考成品（`02_reference_solution/`）的逐条复刻还原关系，属于「动效复刻」场景的标准交付映射。

| 参考关键帧图 | 时间 t | 参考形态 / 参数 | 参考成品复刻实现 |
|---|---|---|---|
| `01_helix_awaken_0.0s.png` | 0.0s | helix 双螺旋初醒，glow=0.7, burst=0.15 | `engine.js` `buildHelix()` + `particleWeights()`（t=0 时 helix=1） |
| `02_helix_surge_2.8s.png` | 2.8s | helix 涌动，glow=1.0, burst=0.85 | `nominalWeights()` + `effectiveBurst()` 插值，点击 `#kf-1` 或时间轴 scrub 精确还原 |
| `03_torus_fold_5.6s.png` | 5.6s | torus 环面折叠，glow=0.8 | `buildTorus()` 参数方程目标点阵 + 0~0.35s 逐粒子错峰扫掠 |
| `04_orbital_ring_8.8s.png` | 8.8s | orbital ring 高速环绕，glow=0.9, burst=0.45 | torus 形态旋转相位 + `computeCamera()` 推拉升降 |
| `05_brand_reveal_11.2s.png` | 11.2s | glyph 品牌字样 AURELIA，glow=0.6 | `buildGlyph()` 离屏字体像素采样点阵，点击 `#kf-4` 直达 |
| `06_supernova_13.8s.png` | 13.8s | supernova 球壳爆发，glow=1.2, burst=1.0 | `buildSupernova()` 斐波那契球面 + 冲击波环 `triggerPulse()` |

确定性接口：`window.__STAGE__.seek(t)` 可逐帧精确复现上述任一参考时刻的粒子权重、辉光与运镜参数。
