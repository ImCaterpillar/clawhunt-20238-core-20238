# -*- coding: utf-8 -*-
"""Scenario uniqueness & identity verifier for order #8627 / scenario #00345."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def main():
    ident = json.loads((ROOT / "scenario_identity.json").read_text(encoding="utf-8"))
    checks = []
    checks.append(("problem_id_is_8627", ident.get("problem_id") == 8627))
    checks.append(("scenario_id_is_00345", ident.get("scenario_id") == "#00345"))
    checks.append(("scenario_name_realestate", "房产中介" in ident.get("scenario_name", "")))
    checks.append(("difficulty_hard", ident.get("difficulty") == "hard"))
    checks.append(("product_name_estateatlas", "EstateAtlas" in ident.get("product_name", "")))
    checks.append(("theme_deep_green", "#123C33" in ident.get("unique_features", {}).get("theme", "")))
    checks.append(("unique_district_set_6", len(ident.get("unique_features", {}).get("district_set", [])) == 6))
    checks.append(("seed_202600345", ident.get("unique_features", {}).get("synthetic_seed") == 202600345))
    html = (ROOT / "02_reference_solution" / "index.html").read_text(encoding="utf-8")
    css = (ROOT / "02_reference_solution" / "styles.css").read_text(encoding="utf-8")
    brief = (ROOT / "01_task_and_materials" / "brief.md").read_text(encoding="utf-8")
    checks.append(("brand_in_index_html", "EstateAtlas" in html and "栖岸房产" in html))
    checks.append(("brand_hex_in_css", "#123C33" in css and "#C28E3B" in css))
    checks.append(("brief_four_parts_aligned", all(k in brief for k in ["第一轮需求", "第二轮演进", "第三轮演进", "佣金", "按揭"])))
    passed = sum(1 for _, ok in checks if ok)
    for name, ok in checks:
        print(f"{'PASS' if ok else 'FAIL'}: {name}")
    print(f"Uniqueness checks: {passed}/{len(checks)} PASS")
    sys.exit(0 if passed == len(checks) else 1)


if __name__ == "__main__":
    main()
