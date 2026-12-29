# -*- coding: utf-8 -*-
"""Offline rubric scorer for ClawHunt #10196 B1 package.
Runs from repo root OR 03_acceptance_rubric directory; exit code 0 iff all criteria True.
"""
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent


def score():
    rubric = json.loads((HERE / "rubric.json").read_text(encoding="utf-8"))
    p1 = ROOT / "01_task_and_materials"
    p2 = ROOT / "02_reference_solution"
    p4 = ROOT / "04_source_and_license"
    html = (p2 / "index.html").read_text(encoding="utf-8")
    css = (p2 / "style.css").read_text(encoding="utf-8")
    js_all = "\n".join(f.read_text(encoding="utf-8") for f in (p2 / "js").glob("*.js"))
    brief = (p1 / "brief.md").read_text(encoding="utf-8") if (p1 / "brief.md").exists() else ""
    lic = (p4 / "PROVENANCE_AND_LICENSE.md").read_text(encoding="utf-8") if (p4 / "PROVENANCE_AND_LICENSE.md").exists() else ""
    sid = json.loads((ROOT / "scenario_identity.json").read_text(encoding="utf-8")) if (ROOT / "scenario_identity.json").exists() else {}
    ev = ROOT / "evidence"
    shots = sorted(ev.glob("*.png")) if ev.exists() else []
    log_ok = (ev / "clean_verify.log").exists() and "0 console errors" in (ev / "clean_verify.log").read_text(encoding="utf-8")

    checks = {
        "S01": all(d.is_dir() for d in [p1, p2, HERE, p4]),
        "S02": "第二轮" in brief and (p1 / "seed_config.json").exists(),
        "S03": "MIT" in lic and ("训练" in lic and "改写" in lic),
        "S04": sid.get("clawhunt_order_id") == 10196 and "Aether Labyrinth" in sid.get("product_name", ""),
        "S05": all((p2 / f).exists() for f in ["index.html", "style.css", "js/maze.js", "js/solver.js", "js/app.js"]) and 'type="module"' in html,
        "S06": "https://" not in html and "http://" not in html,
        "S07": "fetch(" not in js_all and "XMLHttpRequest" not in js_all,
        "V01": "#070b14" in css and "#38bdf8" in css and "backdrop-filter" in css,
        "V02": "<canvas" in html and 'getContext(\'2d\')' in js_all and "shadowBlur" in js_all,
        "V03": all(x in html for x in ["gridSizeLabel", "shardHud", "stepsHud", "timeHud", "exitStatus"]),
        "V04": all(x in html for x in ["探路者", "星髓碎片", "星门出口", "巡逻哨兵", "最优提示路径"]),
        "F01": "generateMaze" in js_all and "hard: { size: 31" in js_all and "bfs" in js_all,
        "F02": "mulberry32" in js_all and "hashSeed" in js_all,
        "F03": all(k in js_all for k in ["normal: { size: 21", "hard: { size: 31", "nightmare: { size: 41"]) and "data-diff" in html,
        "F04": "ArrowUp" in js_all and "KeyW" in js_all and "grid[ny][nx] === 1" in js_all,
        "F05": 'data-dir="up"' in html and 'data-dir="down"' in html and 'data-dir="left"' in html and 'data-dir="right"' in html,
        "F06": "s.collected = true" in js_all and "shardHud" in js_all,
        "F07": "m.shards.every(s => s.collected)" in js_all and "triggerWin" in js_all,
        "F08": all(x in html for x in ["winTime", "winSteps", "winOptimal", "winEfficiency", "winRank", "playAgainBtn"]),
        "F09": "hintsLeft" in js_all and "shortestPath" in js_all and "setLineDash" in js_all,
        "F10": "state.fog" in js_all and "visRadius" in js_all and "fogToggle" in html,
        "F11": "drawMinimap" in js_all and "exploredPct" in html and "state.visited.has" in js_all,
        "F12": "wisps" in js_all and "penalizeWisp" in js_all and "state.steps += 5" in js_all,
        "A01": all(f'data-algo="{x}"' in html for x in ["bfs", "dfs", "astar"]) and 'data-algo="astar"' in html,
        "A02": "runSolver" in js_all and "shortestPath" in js_all,
        "A03": all(x in html for x in ["statVisited", "statPath", "statTime", "runSolverBtn"]),
        "A04": "stepSolverBtn" in html and "clearSolverBtn" in html and 'id="speedRange"' in html,
        "Q01": log_ok,
        "Q02": 4 <= len(shots) <= 6 and all(s.stat().st_size > 15 * 1024 for s in shots),
    }

    results = []
    all_ok = True
    for item in rubric:
        ok = bool(checks.get(item["id"], False))
        all_ok = all_ok and ok
        results.append((item["id"], ok, item["description"]))
        print(f"[{ 'TRUE' if ok else 'FALSE' }] {item['id']} ({item['category']}): {item['description']}")
    passed = sum(1 for _, ok, _ in results if ok)
    print(f"\nTOTAL: {passed}/{len(rubric)} passed, overall={'ALL TRUE' if all_ok else 'FAILED'}")
    return 0 if all_ok else 1


if __name__ == "__main__":
    sys.exit(score())
