#!/usr/bin/env python3
"""Verify scenario_identity.json consistency & uniqueness declaration for #11846."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def main() -> int:
    sid_path = ROOT / "scenario_identity.json"
    brief_path = ROOT / "01_task_and_materials" / "brief.md"
    ok = True
    if not sid_path.exists():
        print("[FAIL] scenario_identity.json missing")
        return 1
    sid = json.loads(sid_path.read_text(encoding="utf-8"))
    if sid.get("problem_id") != 11846:
        print("[FAIL] problem_id != 11846")
        ok = False
    if "手绘插画动画" not in (sid.get("scenario", "") + sid.get("scene_domain", "")):
        print("[FAIL] scenario does not mention 手绘插画动画")
        ok = False
    product = sid.get("product_name", "")
    if "InkTide" not in product and "墨潮工坊" not in product:
        print("[FAIL] product_name mismatch with reference solution branding")
        ok = False
    html = (ROOT / "02_reference_solution" / "index.html").read_text(encoding="utf-8")
    if "墨潮工坊" not in html or "InkTide" not in html:
        print("[FAIL] index.html product branding mismatch")
        ok = False
    brief = brief_path.read_text(encoding="utf-8")
    if "墨潮工坊" not in brief or "第 2 轮" not in brief:
        print("[FAIL] brief.md missing rounds or branding")
        ok = False
    print(f"[{'PASS' if ok else 'FAIL'}] scenario uniqueness & identity check for #11846 ({product})")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
