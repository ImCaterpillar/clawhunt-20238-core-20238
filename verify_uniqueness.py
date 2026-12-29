# -*- coding: utf-8 -*-
import json
from pathlib import Path

root = Path(__file__).resolve().parent
ident = json.loads((root / "scenario_identity.json").read_text(encoding="utf-8"))
assert ident["problem_id"] == 12454, "problem_id mismatch"
assert ident["platform_problem_code"] == "#03443"
assert "音乐可视化" in ident["scene"]
assert "PulseForge" in ident["product_name"]
assert "音乐可视化" in (root / "01_task_and_materials" / "brief.md").read_text(encoding="utf-8")
assert (root / "02_reference_solution" / "index.html").is_file()
print("UNIQUENESS PASS: PulseForge Studio bound uniquely to #12454 (#03443).")
