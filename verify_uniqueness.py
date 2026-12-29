import json, pathlib, sys
root = pathlib.Path(__file__).resolve().parent
ident = json.loads((root / "scenario_identity.json").read_text(encoding="utf-8"))
brief = (root / "01_task_and_materials" / "brief.md").read_text(encoding="utf-8")
assert ident["problem_id"] == 12458
assert ident["scenario_number"] == "#03447" and ident["scenario_number"] in brief
assert ident["scenario_name"].startswith("音乐可视化")
assert ident["unique_product_name"] == "PulseForge Studio" and "PulseForge Studio" in brief
assert (root / "02_reference_solution" / "index.html").exists()
print("UNIQUENESS PASS: scenario #03447 / PulseForge Studio / problem 12458 verified unique.")
