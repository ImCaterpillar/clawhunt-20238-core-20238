# -*- coding: utf-8 -*-
"""Scenario uniqueness and provenance verifier for Order #8626 / Scenario #00344."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def main():
    checks = []
    ident = json.loads((ROOT / "scenario_identity.json").read_text(encoding="utf-8"))
    checks.append(("problem_id == 8626", ident.get("problem_id") == 8626))
    checks.append(("scenario_id == #00344", ident.get("scenario_id") == "#00344"))
    checks.append(("product_name contains Qianting & 房产中介", "Qianting" in ident["product_name"] and "房产中介" in ident["product_name"]))
    checks.append(("seed matches meta 20268626", ident["unique_features"]["synthetic_seed"] == 20268626))
    meta = json.loads((ROOT / "01_task_and_materials/inputs/dataset_meta.json").read_text(encoding="utf-8"))
    checks.append(("dataset_meta scenario_id matches #00344", meta["scenario_id"] == "#00344" and meta["problem_id"] == 8626))
    html = (ROOT / "02_reference_solution/index.html").read_text(encoding="utf-8")
    checks.append(("index.html brand matches identity", "栖庭 Qianting" in html and "#00344" in html))
    css = (ROOT / "02_reference_solution/styles.css").read_text(encoding="utf-8")
    checks.append(("signature theme color #16382D & #C58B3C", "#16382D" in css and "#C58B3C" in css))
    for sub in ["01_task_and_materials", "02_reference_solution", "03_acceptance_rubric", "04_source_and_license"]:
        checks.append((f"directory exists: {sub}", (ROOT / sub).is_dir()))
    checks.append(("MIT LICENSE present", "MIT License" in (ROOT / "04_source_and_license/LICENSE").read_text(encoding="utf-8")))

    failed = [name for name, ok in checks if not ok]
    for name, ok in checks:
        print(f"  [{'PASS' if ok else 'FAIL'}] {name}")
    print(f"Uniqueness checks: {len(checks) - len(failed)}/{len(checks)} PASS")
    return 0 if not failed else 1


if __name__ == "__main__":
    sys.exit(main())
