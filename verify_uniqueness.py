"""Verify scenario_identity.json matches the specified scenario and unique theme."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
ident = json.loads((ROOT / "scenario_identity.json").read_text(encoding="utf-8"))
brief = (ROOT / "01_task_and_materials" / "brief.md").read_text(encoding="utf-8")

assert ident["problem_id"] == "#02838", "problem_id mismatch"
assert ident["platform_order_id"] == 11849
for kw in ["手绘插画动画", "炉边绘本馆"]:
    assert kw in ident["scenario_name"] or kw in brief, kw
assert "炉边绘本馆" in brief
html_txt = (ROOT / "02_reference_solution" / "index.html").read_text(encoding="utf-8")
assert all(part in html_txt for part in ident["product_name"].split()), "product name not in page"
print("UNIQUENESS CHECK PASSED:", ident["problem_id"], ident["product_name"])
