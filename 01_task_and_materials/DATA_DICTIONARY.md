# 数据字典（Qianting #00344）

## listings.json 字段

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `id` / `code` | string | 房源编号（如 `QTA-1001`） |
| `title` / `community` | string | 房源标题与小区名 |
| `district` | string | 城区（滨江/西湖/拱墅/上城/余杭/萧山） |
| `biz_type` | string | `resale` 二手房 / `new` 新房 / `rent` 租赁 |
| `rooms` / `halls` / `baths` | int | 室 / 厅 / 卫数量 |
| `area_sqm` | float | 建筑面积（㎡） |
| `price_wan` | float | 归一化价格（万元）：买卖为总价，租赁为月租/10000 |
| `display_price` | number | 展示价格：买卖为万元总价，租赁为元/月 |
| `price_unit_label` | string | 带单位价格标签（如 `520.5 万` / `6500 元/月`） |
| `unit_price` | number | 买卖：元/㎡；租赁：元/㎡·月 |
| `floor` / `total_floors` | int | 所在楼层 / 总楼层 |
| `orientation` / `decoration` | string | 朝向 / 装修标准 |
| `build_year` | int | 建成年份 |
| `elevator` | bool | 是否有电梯 |
| `subway_dist_m` | int | 最近地铁站步行距离（米） |
| `tags` | string[] | 标签（近地铁、满五唯一、学区房等） |
| `agent_id` | string | 负责经纪人编号（AG01–AG06） |
| `status` | string | `active` 在架 / `negotiating` 洽谈中 / `contracted` 已签约 / `archived` 已归档 |
| `urgency` | string | 业主心态（正常 / 急售 / 急租 / 惜售） |
| `commission_rate` | float | 买卖佣金费率（0.015/0.02/0.025）；租赁为 0.5（半月租金） |
| `views` / `favorites_base` | int | 浏览量与初始人气收藏数 |

## clients.json 字段

`id`、`name`、`purpose`（buy/rent）、`budget_max_wan`（万元或万元/月，与 `price_wan` 同口径比较）、`districts[]`、`min_rooms`、`min_area`、`max_subway_m`、`decor_pref`。

## 匹配分公式（Match Score，满分 100）

- 预算 40：`p <= max` 得 40；`max < p <= 1.15*max` 得 `40 * (1 - (p-max)/(0.15*max))`；`p > 1.15*max` 得 0。
- 区位 20：`district ∈ districts` 得 20，否则 0。
- 户型面积 20：室数达标得 10，面积达标得 10。
- 通勤与品质 20：`d <= max_subway` 得 12，`max_subway < d <= 1.5*max_subway` 得 `12 * (1 - (d-max_subway)/(0.5*max_subway))`；装修满足偏好或偏好为“不限”得 8。
- 结果四舍五入到 1 位小数。
