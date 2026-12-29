# -*- coding: utf-8 -*-
"""Deterministic synthetic dataset generator for Qianting / HarborEstate (#00344, order #8626).

Generates 48 realistic brokerage listings across 6 Hangzhou-inspired districts,
6 agents and 8 buyer/tenant client profiles. 100% synthetic, fixed seed 20268626.
"""
import json
import random
from pathlib import Path

SEED = 20268626
OUT = Path(__file__).resolve().parent / "inputs"
SOL_DATA = Path(__file__).resolve().parent.parent / "02_reference_solution" / "data"

DISTRICTS = {
    "滨江区": {"base_unit": 46500, "communities": ["江南名府", "钱塘春晓", "寰宇天下", "春江郦城", "滨康小区"]},
    "西湖区": {"base_unit": 52800, "communities": ["翠苑新村", "文鼎苑", "桂花城", "西溪诚园", "宝石山庄"]},
    "拱墅区": {"base_unit": 39800, "communities": ["运河人家", "和睦新村", "远洋公馆", "半山名府", "大关西苑"]},
    "上城区": {"base_unit": 48600, "communities": ["湖滨银泰公馆", "望江新园", "四季青公寓", "清波门邸", "御道江河汇"]},
    "余杭区": {"base_unit": 31200, "communities": ["未来悦府", "西溪北苑", "良渚文化村", "仓前梦想小镇", "五常家园"]},
    "萧山区": {"base_unit": 28500, "communities": ["钱江世纪城苑", "市心府", "湘湖壹号", "盈丰家园", "北干山语"]},
}
ORIENTATIONS = ["南北通透", "朝南", "东南", "西南", "朝东"]
DECOR = ["精装修", "豪华装修", "简装修", "毛坯"]
TAG_POOL = ["近地铁", "满五唯一", "学区房", "业主急售", "南北通透", "电梯房", "拎包入住", "随时看房"]
AGENTS = [
    {"id": "AG01", "name": "林知夏", "title": "资深置业顾问", "district": "滨江区", "deals": 34, "rating": 4.9},
    {"id": "AG02", "name": "周予安", "title": "豪宅经纪专家", "district": "西湖区", "deals": 41, "rating": 4.95},
    {"id": "AG03", "name": "陈牧野", "title": "片区店长", "district": "拱墅区", "deals": 52, "rating": 4.88},
    {"id": "AG04", "name": "苏晚晴", "title": "置业顾问", "district": "上城区", "deals": 27, "rating": 4.82},
    {"id": "AG05", "name": "何景行", "title": "新房渠道经理", "district": "余杭区", "deals": 46, "rating": 4.91},
    {"id": "AG06", "name": "沈南乔", "title": "租赁业务主管", "district": "萧山区", "deals": 63, "rating": 4.87},
]
CLIENTS = [
    {"id": "C01", "name": "张先生（改善置换）", "purpose": "buy", "budget_max_wan": 780, "districts": ["滨江区", "西湖区"], "min_rooms": 3, "min_area": 105, "max_subway_m": 1000, "decor_pref": "精装修"},
    {"id": "C02", "name": "刘女士（学区刚需）", "purpose": "buy", "budget_max_wan": 460, "districts": ["西湖区", "拱墅区"], "min_rooms": 2, "min_area": 70, "max_subway_m": 1200, "decor_pref": "不限"},
    {"id": "C03", "name": "王先生（首套婚房）", "purpose": "buy", "budget_max_wan": 350, "districts": ["余杭区", "萧山区"], "min_rooms": 2, "min_area": 80, "max_subway_m": 800, "decor_pref": "精装修"},
    {"id": "C04", "name": "赵女士（资产配置）", "purpose": "buy", "budget_max_wan": 1200, "districts": ["上城区", "滨江区"], "min_rooms": 4, "min_area": 150, "max_subway_m": 2000, "decor_pref": "豪华装修"},
    {"id": "C05", "name": "孙先生（互联网通勤）", "purpose": "rent", "budget_max_wan": 0.85, "districts": ["滨江区", "余杭区"], "min_rooms": 1, "min_area": 45, "max_subway_m": 600, "decor_pref": "精装修"},
    {"id": "C06", "name": "钱女士（家庭整租）", "purpose": "rent", "budget_max_wan": 1.2, "districts": ["萧山区", "上城区"], "min_rooms": 3, "min_area": 95, "max_subway_m": 1200, "decor_pref": "不限"},
    {"id": "C07", "name": "吴先生（老城改善）", "purpose": "buy", "budget_max_wan": 620, "districts": ["拱墅区", "上城区"], "min_rooms": 3, "min_area": 95, "max_subway_m": 1500, "decor_pref": "不限"},
    {"id": "C08", "name": "郑女士（地铁小户）", "purpose": "rent", "budget_max_wan": 0.55, "districts": ["拱墅区", "余杭区"], "min_rooms": 1, "min_area": 35, "max_subway_m": 500, "decor_pref": "精装修"},
]


def build():
    rng = random.Random(SEED)
    listings = []
    statuses = ["active"] * 27 + ["negotiating"] * 11 + ["contracted"] * 7 + ["archived"] * 3
    rng.shuffle(statuses)
    for i in range(48):
        lid = f"QTA-{1001 + i}"
        dist_name, dcfg = rng.choice(list(DISTRICTS.items()))
        # 12 rentals (indices every 4th), rest sale
        is_rent = (i % 4 == 3)
        biz_type = "rent" if is_rent else rng.choice(["resale", "resale", "new"])
        rooms = rng.choice([1, 2, 3, 3, 4]) if is_rent else rng.choice([2, 3, 3, 4, 4])
        halls = 1 if rooms <= 2 else rng.choice([1, 2])
        baths = 1 if rooms <= 2 else rng.choice([1, 2])
        area = round(rng.uniform(36, 62) if is_rent and rooms == 1 else rng.uniform(68, 188), 1)
        unit = dcfg["base_unit"] * rng.uniform(0.86, 1.15)
        floor = rng.randint(2, 32)
        total_floors = max(floor + rng.randint(0, 8), rng.randint(18, 33))
        elevator = total_floors >= 12 or rng.random() > 0.55
        subway = rng.choice([280, 420, 560, 690, 850, 1100, 1450, 1900])
        decor = rng.choice(DECOR)
        year = rng.randint(2003, 2025)
        orient = rng.choice(ORIENTATIONS)
        urgency = rng.choice(["正常", "正常", "急售", "惜售"]) if not is_rent else rng.choice(["正常", "急租"])
        status = statuses[i]
        if biz_type == "rent" and status == "negotiating":
            pass
        if biz_type == "rent":
            rent_yuan = round(unit * area * 0.0014 / 100) * 100  # ~ monthly rent realistic
            rent_yuan = max(2600, min(18800, rent_yuan))
            price_wan = round(rent_yuan / 10000.0, 3)  # normalized 万元/月 for budget math
            display_price = rent_yuan
            unit_price = round(rent_yuan / area, 1)  # 元/㎡·月
            commission_rate = 0.5  # 半个月租金（月租折算万）
            ref_area = area
        else:
            price_wan = round(unit * area / 10000.0, 1)
            display_price = price_wan
            unit_price = round(price_wan * 10000.0 / area, 0)
            commission_rate = rng.choice([0.015, 0.02, 0.025])
            ref_area = area
        tags = []
        if subway <= 700:
            tags.append("近地铁")
        if elevator:
            tags.append("电梯房")
        if orient == "南北通透":
            tags.append("南北通透")
        if decor in ("精装修", "豪华装修"):
            tags.append("拎包入住")
        if urgency in ("急售", "急租"):
            tags.append("业主急售" if biz_type != "rent" else "业主急租")
        if biz_type != "rent" and rng.random() > 0.5:
            tags.append("满五唯一")
        if biz_type != "rent" and year >= 2012 and rng.random() > 0.55:
            tags.append("学区房")
        tags = list(dict.fromkeys(tags))[:4]
        views = rng.randint(120, 2600)
        favs = rng.randint(6, 210)
        follow_n = rng.randint(0, 14)
        listed_days = rng.randint(2, 150)
        community = rng.choice(dcfg["communities"])
        purpose_label = "租赁" if biz_type == "rent" else ("新房" if biz_type == "new" else "二手房")
        listings.append({
            "id": lid,
            "code": lid,
            "title": f"{community} · {rooms}室{halls}厅 {orient} {'整租' if is_rent else purpose_label}好房",
            "community": community,
            "district": dist_name,
            "biz_type": biz_type,
            "biz_label": purpose_label,
            "rooms": rooms,
            "halls": halls,
            "baths": baths,
            "layout": f"{rooms}室{halls}厅{baths}卫",
            "area_sqm": area,
            "price_wan": price_wan,
            "display_price": display_price,
            "price_unit_label": f"{display_price} 元/月" if is_rent else f"{price_wan} 万",
            "unit_price": unit_price,
            "floor": floor,
            "total_floors": total_floors,
            "orientation": orient,
            "decoration": decor,
            "build_year": year,
            "elevator": elevator,
            "subway_dist_m": subway,
            "tags": tags,
            "agent_id": AGENTS[i % len(AGENTS)]["id"],
            "status": status,
            "urgency": urgency,
            "key_hold": rng.choice(["有钥匙", "密码锁", "需预约"]),
            "verified": rng.random() > 0.18,
            "views": views,
            "favorites_base": favs,
            "followups_count": follow_n,
            "listed_days": listed_days,
            "commission_rate": commission_rate,
            "ref_area": ref_area,
        })

    meta = {
        "seed": SEED,
        "scenario_id": "#00344",
        "problem_id": 8626,
        "generated_by": "01_task_and_materials/generate_seed.py",
        "listing_count": len(listings),
        "districts": list(DISTRICTS.keys()),
        "district_base_unit": {k: v["base_unit"] for k, v in DISTRICTS.items()},
        "note": "All listings, people and metrics are synthetic and do not correspond to real properties or individuals.",
    }
    OUT.mkdir(parents=True, exist_ok=True)
    SOL_DATA.mkdir(parents=True, exist_ok=True)
    (OUT / "listings.json").write_text(json.dumps(listings, ensure_ascii=False, indent=2), encoding="utf-8")
    (OUT / "agents.json").write_text(json.dumps(AGENTS, ensure_ascii=False, indent=2), encoding="utf-8")
    (OUT / "clients.json").write_text(json.dumps(CLIENTS, ensure_ascii=False, indent=2), encoding="utf-8")
    (OUT / "dataset_meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    bundle = {"listings": listings, "agents": AGENTS, "clients": CLIENTS, "meta": meta}
    (SOL_DATA / "listings.json").write_text(json.dumps(listings, ensure_ascii=False, indent=2), encoding="utf-8")
    (SOL_DATA / "bundle.js").write_text(
        "// Auto-generated synthetic dataset (seed 20268626). Do not edit manually.\nwindow.SEED_DATA = "
        + json.dumps(bundle, ensure_ascii=False)
        + ";\n",
        encoding="utf-8",
    )
    print(f"Generated {len(listings)} listings -> {OUT}")


if __name__ == "__main__":
    build()
