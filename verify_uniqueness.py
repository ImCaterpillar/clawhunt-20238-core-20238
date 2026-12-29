#!/usr/bin/env python3
"""Verify scenario_identity.json matches this unique order (#14372) and brief."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def main() -> int:
    ident = json.loads((ROOT / "scenario_identity.json").read_text(encoding="utf-8"))
    brief = (ROOT / "01_task_and_materials" / "brief.md").read_text(encoding="utf-8")
    spec = json.loads((ROOT / "01_task_and_materials" / "motion_spec.json").read_text(encoding="utf-8"))
    checks = [
        ident.get("problem_id") == "#14372",
        ident.get("scene") == "动效复刻",
        ident.get("brand") == spec.get("brand") == "AURELIA KINETICS",
        spec.get("product") == ident.get("product_name"),
        ident.get("brand") in brief,
        len(ident.get("layout_features", [])) >= 3,
        len(ident.get("unique_signature", "")) >= 40,
        ident.get("theme_colors", {}).get("primary", "").upper() == "#00F0FF",
    ]
    for i, ok in enumerate(checks, 1):
        print(f"uniqueness_check_{i}: {'PASS' if ok else 'FAIL'}")
    if all(checks):
        print("SCENARIO UNIQUENESS: PASS")
        return 0
    print("SCENARIO UNIQUENESS: FAIL")
    return 1


if __name__ == "__main__":
    sys.exit(main())
