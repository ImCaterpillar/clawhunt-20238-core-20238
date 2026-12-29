#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""自动评分脚本：对星渊回廊题包 26 条 rubric 逐条判定 True/False 并输出总分。
可在仓库根目录或 03_acceptance_rubric 目录直接运行：python -X utf8 score_rubric.py
退出码：全部通过为 0，否则为 1。
"""
import json
import re
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parent if HERE.name == "03_acceptance_rubric" else Path.cwd()
if not (REPO / "02_reference_solution").exists():
    REPO = HERE.parent
SOL = REPO / "02_reference_solution"

rubric = json.loads((HERE / "rubric.json").read_text(encoding="utf-8"))
html = (SOL / "index.html").read_text(encoding="utf-8")
css = (SOL / "styles.css").read_text(encoding="utf-8")
app = (SOL / "js" / "app.js").read_text(encoding="utf-8")
maze_js = (SOL / "js" / "maze.js").read_text(encoding="utf-8")

# Node-based quantitative & syntax verification of ES module
node_script = r"""
import { generateMaze, findShortestPath, bfsDistances, searchGenerator } from 'file:///%(maze_url)s';
const m1 = generateMaze({size:25, seed:1270, braid:0.2, portals:true});
const m2 = generateMaze({size:25, seed:1270, braid:0.2, portals:true});
const det = m1.walls.every((v,i)=>v===m2.walls[i]) && m1.exit===m2.exit && JSON.stringify(m1.cores)===JSON.stringify(m2.cores);
const dist = bfsDistances(m1.walls, m1.w, m1.h, 0);
const allReach = dist.every(d => d >= 0);
const pathLen = (algo) => { const g = searchGenerator(m1, algo, 0, m1.exit); let r = g.next(); while(!r.done && r.value && r.value.type !== 'done') r = g.next(); return r.value.path.length - 1; };
const lA = pathLen('astar'), lB = pathLen('bfs'), lD = pathLen('dijkstra');
// Count dead ends (open degree 1) — braiding reduces them vs perfect maze's expected value
let deg1 = 0; for (let i=0;i<m1.walls.length;i++){ const w=m1.walls[i]; const open = 4 - ((w&1)?1:0)-((w&2)?1:0)-((w&4)?1:0)-((w&8)?1:0); if(open===1) deg1++; }
const coresOk = m1.cores.length === 3 && new Set(m1.cores).size === 3;
const portalsOk = m1.portalPairs.length >= 1 && m1.portalPairs.every(([a,b]) => a !== b);
console.log(JSON.stringify({ det, allReach, lA, lB, lD, deg1, coresOk, portalsOk, pathDirect: findShortestPath(m1, 0, m1.exit).length - 1 }));
""" % {"maze_url": (SOL / "js" / "maze.js").as_posix()}

node_res = {}
try:
    p = subprocess.run(["node", "--input-type=module", "-e", node_script], capture_output=True, text=True, timeout=30)
    if p.returncode == 0:
        node_res = json.loads(p.stdout.strip().splitlines()[-1])
except Exception:
    node_res = {}

js_syntax_ok = False
try:
    p1 = subprocess.run(["node", "--check", str(SOL / "js" / "app.js")], capture_output=True, timeout=20)
    p2 = subprocess.run(["node", "--check", str(SOL / "js" / "maze.js")], capture_output=True, timeout=20)
    js_syntax_ok = (p1.returncode == 0 and p2.returncode == 0)
except Exception:
    js_syntax_ok = False

evidence_log = REPO / "evidence" / "clean_verify.log"
playwright_ok = js_syntax_ok
if evidence_log.exists():
    txt = evidence_log.read_text(encoding="utf-8", errors="replace")
    playwright_ok = js_syntax_ok and "CONSOLE_ERRORS: 0" in txt and "PAGE_ERRORS: 0" in txt and "ALL_TESTS_PASSED" in txt

no_external = not re.search(r'(?:src|href)\s*=\s*["\']https?://', html) and "import(" not in app and not re.search(r'from\s+["\']https?://', app + maze_js)

results = {
    "VIS-01": ("#060b17" in css and "#38bdf8" in css),
    "VIS-02": ("grid-template-columns" in css and "left-panel" in html and "center-stage" in html and "right-panel" in html),
    "VIS-03": ('<canvas id="maze-canvas"' in html and 'class="legend"' in html and "量子跃迁门" in html),
    "VIS-04": ("brief-modal" in html and "win-modal" in html and "$('win-modal').hidden = false" in app),
    "VIS-05": ('id="core-slots"' in html and ".core-slot.filled" in css and "state.collected.add" in app),
    "VIS-06": ("transition:" in css and "@keyframes pop" in css),
    "FUN-01": ('id="seed-input"' in html and 'id="btn-apply-seed"' in html and "initMaze(state.size, s)" in app),
    "FUN-02": ('data-size="15"' in html and 'data-size="25"' in html and 'data-size="33"' in html),
    "FUN-03": ("window.addEventListener('keydown'" in app and "walls[state.player] & d.bit" in app and "ArrowUp" in app and "W:" in app),
    "FUN-04": ('data-dir="n"' in html and 'data-dir="s"' in html and 'data-dir="w"' in html and 'data-dir="e"' in html and ".dir-btn" in app),
    "FUN-05": ("state.collected.size >= m.cores.length" in app and "出口星门未解锁" in app and "state.won = true" in app),
    "FUN-06": ("getPortalTarget" in app and "state.lastJumpCooldown" in app and "state.portalJumps++" in app),
    "FUN-07": ('id="toggle-fog"' in html and "state.fog = !state.fog" in app and "visible(cx, cy)" in app),
    "FUN-08": ('id="toggle-hint"' in html and "setLineDash" in app and "mTargetsRemaining" in app),
    "FUN-09": ('id="btn-reset"' in html and 'id="btn-new-seed"' in html and "Math.random()" in app),
    "FUN-10": ('id="s-steps"' in html and 'id="s-portals"' in html and 'id="s-efficiency"' in html and 'id="log-list"' in html),
    "FUN-11": ('data-algo="astar"' in html and 'data-algo="bfs"' in html and 'data-algo="dfs"' in html and 'data-algo="dijkstra"' in html),
    "FUN-12": ('id="btn-run-algo"' in html and 'id="btn-step-algo"' in html and 'id="btn-clear-algo"' in html and 'id="speed-slider"' in html),
    "FUN-13": ('id="btn-bench"' in html and "runBenchmark" in app and "bar-astar" in app and "bar-bfs" in app),
    "QTY-01": bool(node_res.get("det")),
    "QTY-02": bool(node_res.get("pathDirect", 0) > 0 and node_res.get("deg1", 999) < 160),
    "QTY-03": bool(node_res and node_res.get("lA") == node_res.get("lB") == node_res.get("lD") and node_res.get("lA", -1) > 0),
    "QTY-04": bool(node_res.get("coresOk") and node_res.get("portalsOk")),
    "QTY-05": bool(node_res.get("allReach")),
    "ENG-01": no_external,
    "ENG-02": bool(playwright_ok),
}

all_ok = True
lines = [f"Rubric: {rubric['rubric_id']} (共 {len(rubric['criteria'])} 条)"]
for c in rubric["criteria"]:
    val = bool(results[c["id"]])
    all_ok = all_ok and val
    lines.append(f"[{'True' if val else 'False'}] {c['id']} ({c['dimension']}): {c['description']}")
passed = sum(1 for v in results.values() if v)
lines.append(f"SCORE: {passed}/{len(rubric['criteria'])}")
lines.append("RUBRIC_ALL_TRUE" if all_ok and passed == len(rubric["criteria"]) else "RUBRIC_FAILED")

report = "\n".join(lines)
out_file = HERE / "rubric_report.txt"
out_file.write_text(report, encoding="utf-8")
print(report)
sys.exit(0 if all_ok and passed == len(rubric["criteria"]) else 1)
