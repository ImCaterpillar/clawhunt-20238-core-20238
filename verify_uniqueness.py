# -*- coding: utf-8 -*-
"""Verify scenario_identity.json matches the brief and reference solution uniquely."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def main():
    ident = json.loads((ROOT / "scenario_identity.json").read_text(encoding="utf-8"))
    brief = (ROOT / "01_task_and_materials" / "brief.md").read_text(encoding="utf-8")
    html = (ROOT / "02_reference_solution" / "index.html").read_text(encoding="utf-8")
    checks = {
        "problem_id_tag": ident["problem_id"] == "#04476",
        "order_id": ident["clawhunt_problem_id"] == 13487,
        "scenario": ident["scenario"] == "抛体运动",
        "category_b1": "B1 Visual Coding" in ident["category"],
        "tag_in_brief": ident["problem_id"] in brief,
        "product_in_html": "ATLAS-9" in html and ident["scenario"] not in ("手绘插画动画", "房产中介", "走迷宫"),
        "physics_signature_rk4": "RK4" in ident["physics_signature"] and "BallisticEngine" in (ROOT / "02_reference_solution" / "engine.js").read_text(encoding="utf-8"),
    }
    for k, v in checks.items():
        print(f"{k}: {'True' if v else 'False'}")
    ok = all(checks.values())
    print(f"UNIQUENESS_OK: {ok}")
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
