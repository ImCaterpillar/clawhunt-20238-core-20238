# -*- coding: utf-8 -*-
"""Deterministic synthetic dataset generator for EstateAtlas (#00345 / #8627).
All names, communities, prices and buyer profiles are 100% fictional synthetic data.
Seed: 202600345. Re-running reproduces byte-identical JSON and JS seed bundle.
"""
import json
import random
from pathlib import Path

SEED = 202600345
ROOT = Path(__file__).resolve().parent.parent
INPUTS = ROOT / "01_task_and_materials" / "inputs"
SOL_DATA = ROOT / "02_reference_solution" / "data"
SOL_JS = ROOT / "02_reference_solution" / "js"

DISTRICTS = [
    {"id": "binjiang", "name": "滨江新区", "avgUnit": 48500, "hot": "江景改善"},
    {"id": "gaoxin", "name": "高新南区", "avgUnit": 39800, "hot": "科技置业"},
    {"id": "laocheng", "name": "老城核心", "avgUnit": 33200, "hot": "学区刚需"},
    {"id": "wanglu", "name": "望麓湖板块", "avgUnit": 27600, "hot": "生态低密"},
    {"id": "dongzhan", "name": "东站枢纽", "avgUnit": 29800, "hot": "通勤首置"},
    {"id": "yungu", "name": "云谷科学城", "avgUnit": 24500, "hot": "产业新盘"},
]

COMMUNITIES = {
    "binjiang": ["云锦东方湾", "江月澜庭", "观潮府", "铂悦水岸", "天际云邸", "澜山序", "澄江里", "望潮名邸", "锦澜湾"],
    "gaoxin": ["梧桐软件园寓", "锦城湖畔上", "天府和鸣", "科创林语", "菁蓉汇东苑", "天府锦萃", "麓山国际后湾", "桂溪云庐", "中和里"],
    "laocheng": ["鼓楼梧桐院", "文庙西街公馆", "青石巷老宅", "人民公园西", "宽窄静庐", "书院街88号", "锦官城外", "春熙北里", "骡马市印象"],
    "wanglu": ["望麓观澜", "湖畔云墅", "青野原上", "森屿洋房", "竹里馆", "浅山明月", "溪山春晓", "白鹭郡南", "麓野庄园"],
    "dongzhan": ["东站星汇", "城际之光", "枢纽悦府", "锦绣东站", "客站前街", "天际线公馆", "沙河锦庭", "东客站雅苑", "成渝高铁寓"],
    "yungu": ["云谷星辰", "智汇云庭", "蓝湾算谷", "青年科学家寓", "云栖小镇里", "光谷云著", "科创湖畔", "星河智造家", "未来云谷"],
}
ORIENTATIONS = ["南北通透", "朝南", "东南", "西南", "朝东", "朝北"]
DECORS = ["精装交付", "现代简装", "毛坯", "轻奢精装", "中式原木", "欧式翻新"]
LAYOUTS = [(1, 1, 1), (2, 2, 1), (3, 2, 1), (3, 2, 2), (4, 2, 2), (4, 3, 3), (5, 3, 3)]
TAGS_POOL = ["近地铁", "满五唯一", "学区房", "南北通透", "急售笋盘", "VR看房", "带车位", "花园露台", "江景房", "电梯洋房", "拎包入住", "业主置换"]
AGENTS = [
    {"name": "林知远", "tier": "A2", "split": 0.40, "shop": "滨江旗舰店"},
    {"name": "周清禾", "tier": "A1", "split": 0.35, "shop": "高新天府店"},
    {"name": "沈叙白", "tier": "M", "split": 0.45, "shop": "老城中心店"},
    {"name": "苏蔓青", "tier": "A2", "split": 0.40, "shop": "望麓湖店"},
    {"name": "陈砚秋", "tier": "A0", "split": 0.30, "shop": "东站枢纽店"},
    {"name": "顾云舟", "tier": "A1", "split": 0.35, "shop": "云谷科学城店"},
    {"name": "温时雨", "tier": "A2", "split": 0.40, "shop": "高新天府店"},
    {"name": "陆景行", "tier": "M", "split": 0.45, "shop": "滨江旗舰店"},
]
PURPOSES = ["刚需首置", "改善置换", "学区置业", "资产配置", "养老宜居"]
STAGES = ["初步咨询", "实地带看", "复看议价", "意向签约", "按揭审批"]
SOURCES = ["线上平台", "门店自然到访", "老客户转介绍", "直播看房", "社区巡展"]
SURNAMES = ["陈", "周", "吴", "郑", "王", "冯", "褚", "卫", "蒋", "沈", "韩", "杨", "朱", "秦", "许", "何", "吕", "施", "孔", "曹", "严", "华", "金", "魏"]


def round_price(v):
    return int(round(v / 5.0) * 5)


def gen_listings(rng):
    out = []
    idx = 0
    for d in DISTRICTS:
        for k in range(9):
            idx += 1
            l, w, b = rng.choice(LAYOUTS)
            base_area = {1: 52, 2: 82, 3: 112, 4: 148, 5: 192}[l]
            area = round(base_area + rng.uniform(-8, 18), 1)
            if d["id"] in ("wanglu", "yungu"):
                area = round(area * rng.uniform(0.95, 1.12), 1)
            unit_price = d["avgUnit"] * rng.uniform(0.88, 1.14)
            total_wan = round_price(area * unit_price / 10000.0)
            ptype = "住宅"
            if l == 1 and rng.random() < 0.45:
                ptype = "公寓"
                area = round(area * 0.82, 1)
                total_wan = round_price(area * unit_price * 0.86 / 10000.0)
            elif rng.random() < 0.08:
                ptype = "商铺" if rng.random() < 0.6 else "写字楼"
                area = round(rng.uniform(68, 260), 1)
                total_wan = round_price(area * unit_price * 1.18 / 10000.0)
            unit_price = round(total_wan * 10000 / area)
            total_floor = rng.choice([6, 11, 18, 26, 33, 42])
            floor_no = rng.randint(2, total_floor)
            tags = rng.sample(TAGS_POOL, rng.randint(2, 4))
            if "南北通透" in tags:
                orientation = "南北通透"
            else:
                orientation = rng.choice(ORIENTATIONS)
            # Status distribution: ~62% on sale, 12% reserved, 18% sold, 8% off-shelf
            r_stat = rng.random()
            status = "在售" if r_stat < 0.62 else ("已预定" if r_stat < 0.74 else ("已成交" if r_stat < 0.92 else "下架"))
            days_ago = rng.randint(5, 210)
            month0_price = round(total_wan * rng.uniform(1.0, 1.09))
            price_history = []
            p = month0_price
            for m in range(6):
                price_history.append({"monthOffset": m - 5, "priceWan": p})
                p = round_price(p * rng.uniform(0.975, 1.005))
            price_history[-1]["priceWan"] = total_wan
            views = rng.randint(180, 9800)
            favs = rng.randint(6, 640)
            verif = rng.choices(["核验通过", "待核验", "产证待补"], weights=[0.78, 0.16, 0.06])[0]
            out.append({
                "id": f"L{idx:04d}",
                "code": f"XH-2603-{idx:04d}",
                "title": f"{rng.choice(COMMUNITIES[d['id']])} · {l}室{w}厅 {'江景臻选' if d['id']=='binjiang' else ('学府雅居' if d['id']=='laocheng' else '南向美宅')}",
                "community": rng.choice(COMMUNITIES[d["id"]]),
                "districtId": d["id"],
                "district": d["name"],
                "businessArea": f"{d['name'][:2]}{rng.choice(['核心', '东岸', '西苑', '中央', '地铁口'])}",
                "type": ptype,
                "rooms": l, "halls": w, "baths": b,
                "layoutText": f"{l}室{w}厅{b}卫",
                "area": area,
                "totalPrice": total_wan,
                "unitPrice": unit_price,
                "floor": floor_no,
                "totalFloors": total_floor,
                "orientation": orientation,
                "decoration": rng.choice(DECORS),
                "elevator": total_floor >= 11 or rng.random() < 0.4,
                "yearBuilt": rng.randint(1998, 2025),
                "tags": tags,
                "status": status,
                "listingDaysAgo": days_ago,
                "listedDate": f"2026-{(12 - days_ago // 30) if days_ago < 360 else 1:02d}-{(days_ago % 27) + 1:02d}",
                "ownerName": rng.choice(SURNAMES) + rng.choice(["先生", "女士"]),
                "commissionRate": round(rng.uniform(0.018, 0.027), 4),
                "negotiablePct": round(rng.uniform(0.015, 0.065), 4),
                "mortgageStatus": rng.choice(["无抵押", "商业贷款未结清", "公积金组合贷"]),
                "verification": verif,
                "views": views,
                "favoritesCount": favs,
                "agent": AGENTS[(idx - 1) % len(AGENTS)]["name"],
                "agentTier": AGENTS[(idx - 1) % len(AGENTS)]["tier"],
                "agentSplit": AGENTS[(idx - 1) % len(AGENTS)]["split"],
                "shop": AGENTS[(idx - 1) % len(AGENTS)]["shop"],
                "dealProbability": round(min(0.95, max(0.12, 0.82 - days_ago / 320.0 + (0.12 if "急售笋盘" in tags else 0))), 2),
                "priceHistory": price_history,
                "highlights": f"{d['hot']}热门板块，{orientation}，{rng.choice(DECORS)}，业主诚意出售，看房方便。",
            })
    # Fix listedDate to clean YYYY-MM-DD around 2026-12 using days_ago offset
    import datetime
    base_date = datetime.date(2026, 12, 29)
    for item in out:
        dt = base_date - datetime.timedelta(days=item["listingDaysAgo"])
        item["listedDate"] = dt.isoformat()
        item["community"] = item["title"].split(" · ")[0]
    return out


def gen_buyers(rng):
    buyers = []
    districts = DISTRICTS
    for i in range(28):
        purp = rng.choice(PURPOSES)
        if purp == "学区置业":
            prefs = ["老城核心", "高新南区"]
        elif purp == "改善置换":
            prefs = ["滨江新区", "望麓湖板块"]
        elif purp == "资产配置":
            prefs = ["高新南区", "云谷科学城", "东站枢纽"]
        else:
            prefs = rng.sample([d["name"] for d in districts], 2)
        l_min = rng.choice([1, 2, 3, 3, 4])
        area_min = {1: 45, 2: 72, 3: 98, 4: 135}[l_min]
        area_max = area_min + rng.choice([35, 50, 70])
        mid_area = (area_min + area_max) / 2
        ref_unit = sum(d["avgUnit"] for d in districts if d["name"] in prefs) / len(prefs)
        center_budget = mid_area * ref_unit / 10000.0
        bmin = round_price(center_budget * 0.85)
        bmax = round_price(center_budget * 1.12)
        wants = rng.sample(TAGS_POOL, 3)
        stage = STAGES[min(4, int(rng.expoviews(1/2.2)) if hasattr(rng, 'expoviews') else int(min(4, rng.expovariate(1/1.6))))]
        buyers.append({
            "id": f"B{i+1:03d}",
            "name": SURNAMES[i % len(SURNAMES)] + rng.choice(["女士", "先生"]),
            "phoneMasked": f"138****{rng.randint(1000,9999)}",
            "purpose": purp,
            "budgetMinWan": bmin,
            "budgetMaxWan": bmax,
            "preferredDistricts": prefs,
            "minRooms": l_min,
            "areaMin": area_min,
            "areaMax": area_max,
            "wantedTags": wants,
            "urgency": rng.choices(["高", "中", "低"], weights=[0.32, 0.48, 0.2])[0],
            "stage": stage,
            "source": rng.choice(SOURCES),
            "followNote": f"关注{purp}，希望 1 个月内确定房源，倾向{prefs[0]}。",
            "lastActiveDaysAgo": rng.randint(0, 14),
        })
    return buyers


def main():
    rng = random.Random(SEED)
    INPUTS.mkdir(parents=True, exist_ok=True)
    SOL_DATA.mkdir(parents=True, exist_ok=True)
    SOL_JS.mkdir(parents=True, exist_ok=True)
    listings = gen_listings(rng)
    buyers = gen_buyers(rng)
    meta = {
        "datasetName": "EstateAtlas 栖岸房产门店仿真房源与客源库",
        "seed": SEED,
        "asOfDate": "2026-12-29",
        "listingCount": len(listings),
        "buyerCount": len(buyers),
        "privacyNote": "所有小区名、经纪人、业主与客源姓名均为虚构脱敏合成数据，无任何真实个人信息或生产数据。",
    }
    (INPUTS / "listings.json").write_text(json.dumps(listings, ensure_ascii=False, indent=2), encoding="utf-8")
    (INPUTS / "buyers.json").write_text(json.dumps(buyers, ensure_ascii=False, indent=2), encoding="utf-8")
    (INPUTS / "districts.json").write_text(json.dumps(DISTRICTS, ensure_ascii=False, indent=2), encoding="utf-8")
    (INPUTS / "dataset_meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    for name, obj in [("listings", listings), ("buyers", buyers), ("districts", DISTRICTS)]:
        (SOL_DATA / f"{name}.json").write_text(json.dumps(obj, ensure_ascii=False, indent=2), encoding="utf-8")
    seed_js = "// Auto-generated deterministic seed data (MIT License, synthetic).\n"
    seed_js += "export const DISTRICTS = " + json.dumps(DISTRICTS, ensure_ascii=False) + ";\n\n"
    seed_js += "export const INITIAL_LISTINGS = " + json.dumps(listings, ensure_ascii=False, indent=2) + ";\n\n"
    seed_js += "export const INITIAL_BUYERS = " + json.dumps(buyers, ensure_ascii=False, indent=2) + ";\n"
    (SOL_JS / "seed.js").write_text(seed_js, encoding="utf-8")
    print(f"Generated {len(listings)} listings and {len(buyers)} buyers (seed={SEED}).")


if __name__ == "__main__":
    main()
