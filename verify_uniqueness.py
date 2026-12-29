#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Validate scenario_identity.json matches this specific order & scenario."""
import json
import sys
from pathlib import Path

root = Path(__file__).resolve().parent
sid = json.loads((root / "scenario_identity.json").read_text(encoding="utf-8"))
errors = []
if sid.get("problem_id") != 13707 and sid.get("order_id") != 13707:
    errors.append("problem_id/order_id must identify ClawHunt order 13707")
if sid.get("internal_code") != "#04696":
    errors.append("internal_code must be #04696")
if "行星轨道" not in sid.get("scene_name", ""):
    errors.append("scene_name must contain 行星轨道")
if sid.get("product_name") != "Helios Orbital Lab":
    errors.append("product_name must be Helios Orbital Lab")
brief = (root / "01_task_and_materials" / "brief.md").read_text(encoding="utf-8")
if "行星轨道" not in brief or "霍曼" not in brief:
    errors.append("brief.md does not match planetary orbit scenario")
if errors:
    print("UNIQUENESS FAILED:", errors)
    sys.exit(1)
print(f"UNIQUENESS PASS: {sid['product_name']} — {sid['scene_name']} (order #{sid.get('problem_id', sid.get('order_id'))})")
