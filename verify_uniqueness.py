# -*- coding: utf-8 -*-
import json
from pathlib import Path

root = Path(__file__).resolve().parent
sid = json.loads((root / "scenario_identity.json").read_text(encoding="utf-8"))
brief = (root / "01_task_and_materials" / "brief.md").read_text(encoding="utf-8")
assert sid["clawhunt_order_id"] == 10196
assert "迷宫寻路" in sid["scenario_name"] and "迷宫" in brief
assert "Aether Labyrinth" in sid["product_name"]
print("PASS: scenario_identity.json matches #10196 maze pathfinding brief and unique product identity.")
