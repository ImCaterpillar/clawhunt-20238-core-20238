# 数据字典（DATA_DICTIONARY）

## listings.json（54 条，由 `generate_seed.py` 种子 `202600345` 确定性生成）

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `id` | string | 主键，如 `L0001` |
| `code` | string | 房源编号，如 `XH-2603-0001` |
| `title` / `community` | string | 标题与虚构小区名 |
| `districtId` / `district` | string | 板块 ID 与中文名（6 板块之一） |
| `businessArea` | string | 细分商圈 |
| `type` | string | 物业类型：住宅 / 公寓 / 商铺 / 写字楼 |
| `rooms` / `halls` / `baths` | number | 室 / 厅 / 卫数量，`layoutText` 为组合文本 |
| `area` | number | 建筑面积（㎡，1 位小数） |
| `totalPrice` | number | 挂牌总价（万元，整数或 5 的倍数） |
| `unitPrice` | number | 挂牌单价（元/㎡，= round(totalPrice×10000/area)） |
| `floor` / `totalFloors` | number | 所在楼层 / 总层数 |
| `orientation` / `decoration` / `elevator` / `yearBuilt` | — | 朝向、装修、电梯、建成年份 |
| `tags` | string[] | 标签（近地铁、满五唯一、学区房、急售笋盘等） |
| `status` | string | 在售 / 已预定 / 已成交 / 下架 |
| `listedDate` / `listingDaysAgo` | string / number | 挂牌日期与挂牌天数（基准日 2026-12-29） |
| `ownerName` | string | 脱敏称谓（如「陈先生」，纯随机虚构） |
| `commissionRate` / `negotiablePct` | number | 建议佣金率（0.018–0.027）与议价空间 |
| `mortgageStatus` / `verification` | string | 抵押情况与房源核验状态 |
| `views` / `favoritesCount` | number | 浏览与关注热度 |
| `agent` / `agentTier` / `agentSplit` / `shop` | string / number | 维护人、职级（A0/A1/A2/M）、提成比例、门店 |
| `dealProbability` | number | 预估成交概率（0.12–0.95，用于预期佣金加权） |
| `priceHistory` | array | 近 6 个月挂牌价 `{monthOffset, priceWan}`，末点等于 `totalPrice` |

## buyers.json（28 条）

`id, name(虚构姓氏+称谓), phoneMasked(138****XXXX 假号), purpose(置业目的), budgetMinWan/budgetMaxWan(万元), preferredDistricts[], minRooms, areaMin/areaMax, wantedTags[], urgency(高/中/低), stage(五阶段之一), source(获客渠道), followNote, lastActiveDaysAgo`。
