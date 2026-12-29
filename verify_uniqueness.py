#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Verify scenario_identity.json matches ClawHunt #11846 and its unique product signature."""
import json
import sys
from pathlib import Path

root = Path(__file__).resolve().parent
ident = json.loads((root / "scenario_identity.json").read_text(encoding="utf-8"))
assert ident["problem_id"] == 11846, "problem_id mismatch"
assert ident["problem_code"] == "#02835", "problem_code mismatch"
assert "手绘插画动画" in ident["scenario"], "scenario mismatch"
assert "InkScroll" in ident["product_name"], "unique product signature missing"
assert ident["order_unique_tag"] == "CH-11846-SVG-HANDDRAWN-BAIZE"
readme = (root / "README.md").read_text(encoding="utf-8")
assert "单题专属原创" in readme, "README originality statement missing"
print("UNIQUENESS PASS:", ident["product_name"], "| problem_id=", ident["problem_id"])
sys.exit(0)
