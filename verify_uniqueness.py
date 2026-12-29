#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""校验 scenario_identity.json 与本单迷宫寻路场景一致。"""
import json
from pathlib import Path

root = Path(__file__).resolve().parent
ident = json.loads((root / "scenario_identity.json").read_text(encoding="utf-8"))
assert ident["problem_id"] == 10197, "problem_id 必须为 10197"
assert ident["scenario"] == "迷宫寻路", "场景必须为迷宫寻路"
assert "Aether Labyrinth" in ident["unique_product_name"]
for d in ["01_task_and_materials", "02_reference_solution", "03_acceptance_rubric", "04_source_and_license"]:
    assert (root / d).is_dir(), f"缺少目录 {d}"
print("UNIQUENESS_VERIFIED: #10197 迷宫寻路 星渊回廊 · Aether Labyrinth")
