#!/usr/bin/env python3
# -*- coding: utf-8 -*-
import json
import sys
from pathlib import Path

root = Path(__file__).resolve().parent.parent
s = json.loads((root / "scenario_identity.json").read_text(encoding="utf-8"))
brief = (root / "01_task_and_materials" / "brief.md").read_text(encoding="utf-8")
ok = (
    s.get("problem_id") == "#12455"
    and s.get("scenario") == "音乐可视化"
    and "音乐可视化" in brief
    and s.get("product_name") == "PulseForge · 脉冲锻造"
    and "144" in brief
)
print("scenario uniqueness check:", "PASS" if ok else "FAIL")
sys.exit(0 if ok else 1)
