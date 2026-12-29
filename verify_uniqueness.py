#!/usr/bin/env python3
"""Verify scenario_identity.json matches the assigned music-visualization brief (#12453)."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sid = json.loads((ROOT / "scenario_identity.json").read_text(encoding="utf-8"))
checks = {
    "problem_id_12453": sid["problem_id"] == "12453",
    "scene_music_visualization": "音乐可视化" in sid["scene"],
    "b1_type": "B1" in sid["task_type"] and "视频" in sid["task_type"],
    "unique_product_name": "NEON HORIZON" in sid["product_name"],
    "signature_colors": "#00f0ff" in sid["signature_theme"] and "#ff2bd6" in sid["signature_theme"],
    "brief_present": "NEON HORIZON" in (ROOT / "01_task_and_materials/brief.md").read_text(encoding="utf-8")
}
for k, v in checks.items():
    print(f"{'PASS' if v else 'FAIL'} {k}")
assert all(checks.values()), checks
print("UNIQUENESS_VERIFIED")
