# PulseAds 参考成品运行说明

纯原生 HTML5 + CSS3 + ES Modules JS，无任何 npm 构建步骤、无外部 CDN、无后端接口依赖。

启动方式（必须走 HTTP 协议以支持浏览器 ES Modules 加载）：
```bash
cd 02_reference_solution
python -m http.server 8765
```
然后访问 `http://127.0.0.1:8765/`。

数据来源：`js/data.js`（与 `01_task_and_materials/campaign_daily_seed.csv` 同源，固定种子合成）。
