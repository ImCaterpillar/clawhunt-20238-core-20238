#!/usr/bin/env python3
"""Automated rubric scorer for ClawHunt #12453 (NEON HORIZON).
Checks real files, source structure, audio/data quantitative metrics and
Playwright verification artifacts. Exits with code 0 iff all criteria are True.
"""
import json, sys, wave, re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOL = ROOT / "02_reference_solution"
RUBRIC = json.loads((ROOT / "03_acceptance_rubric" / "rubric.json").read_text(encoding="utf-8"))

def read(p):
    p = Path(p)
    return p.read_text(encoding="utf-8", errors="replace") if p.exists() else ""

js_files = sorted((SOL / "js").glob("*.js"))
js_all = "\n".join(read(f) for f in js_files) + "\n" + read(SOL / "main.js")
html = read(SOL / "index.html")
css = read(SOL / "styles.css")
all_code = js_all + "\n" + html + "\n" + css

results = {}
details = {}

# R01
results["R01"] = all((ROOT / d).is_dir() for d in ["01_task_and_materials", "02_reference_solution", "03_acceptance_rubric", "04_source_and_license"]) and (ROOT / "scenario_identity.json").is_file() and (ROOT / "README.md").is_file()

# R02 WAV quantitative
try:
    with wave.open(str(ROOT / "01_task_and_materials/assets/neon_horizon_track.wav"), "rb") as w:
        dur = w.getnframes() / w.getframerate()
        results["R02"] = w.getnchannels() == 2 and w.getframerate() >= 22050 and abs(dur - 24.0) <= 0.05
        details["wav"] = {"duration": round(dur, 4), "sr": w.getframerate(), "channels": w.getnchannels()}
except Exception as e:
    results["R02"] = False
    details["wav_error"] = str(e)

# R03 feature json
try:
    feat = json.loads((ROOT / "01_task_and_materials/assets/track_features.json").read_text(encoding="utf-8"))
    results["R03"] = len(feat["spectrum"]) == 1440 and all(len(r) == 96 for r in feat["spectrum"][::100]) and len(feat["beats"]) == 48 and len(feat["chapters"]) == 4 and feat["bpm"] == 120
except Exception as e:
    results["R03"] = False
    details["feat_error"] = str(e)

results["R04"] = (ROOT / "01_task_and_materials/assets/reference_concept.svg").is_file() and (ROOT / "01_task_and_materials/generate_assets.py").is_file()

# R05 zero external CDN
ext_refs = re.findall(r'(?:src|href)=["\']https?://[^"\']+["\']', html) + re.findall(r'@import\s+url\(\s*["\']?https?://', css)
results["R05"] = len(ext_refs) == 0 and "<canvas" in html and 'type="module"' in html

line_count = sum(len(read(p).splitlines()) for p in list(SOL.glob("*.js")) + list(SOL.glob("*.html")) + list(SOL.glob("*.css")) + js_files)
results["R06"] = len(js_files) >= 5 and line_count >= 900 and all("export" in read(f) for f in js_files)
details["code_lines"] = line_count
details["js_module_count"] = len(js_files)

results["R07"] = "window.__renderAt" in read(SOL / "main.js") and "engine.pause()" in read(SOL / "main.js")
results["R08"] = "window.__getState" in read(SOL / "main.js") and "window.__READY = true" in read(SOL / "main.js")

scenes = read(SOL / "js/scenes.js")
results["R09"] = all(fn in scenes for fn in ["sceneNebula", "sceneCore", "sceneVelocity", "sceneHorizon"]) and len(set(re.findall(r"function (scene\w+)", scenes))) == 4
results["R10"] = ("Math.floor(ms / 6000)" in read(SOL / "js/renderer.js")) and ("start: 0" in read(SOL / "js/data.js") and "start: 6000" in read(SOL / "js/data.js") and "start: 12000" in read(SOL / "js/data.js") and "start: 18000" in read(SOL / "js/data.js"))
results["R11"] = all(k in read(SOL / "js/renderer.js") for k in ["createRadialGradient", "drawStars", "drawNebulaGlow", "drawDust"])
results["R12"] = "bezierCurveTo" in scenes and "bezierPoint" in scenes
results["R13"] = all(k in scenes for k in ["drawLetters", "drawCue", "stagger", "cfg.title", "cfg.subtitle"])
results["R14"] = "boundaryWindow" in read(SOL / "js/renderer.js") and "globalAlpha = alpha" in read(SOL / "js/renderer.js")
results["R15"] = all(k in read(SOL / "js/renderer.js") + scenes + read(SOL / "js/data.js") for k in ["sampleBands", "bandAverage", "bass", "mid", "high"])

tl = read(SOL / "js/timeline.js")
ctrl = read(SOL / "js/controls.js")
results["R16"] = "play()" in tl and "pause()" in tl and "toggle()" in tl and "playBtn" in ctrl
results["R17"] = "timelineSlider" in ctrl and "seek(" in ctrl
results["R18"] = all(r in html for r in ['data-rate="0.5"', 'data-rate="1"', 'data-rate="1.5"', 'data-rate="2"']) and "setRate" in ctrl
results["R19"] = "1000 / 60" in tl and "stepFrames(-1)" in ctrl and "stepFrames(1)" in ctrl
results["R20"] = "this.loop" in tl and "this.timeMs % this.duration" in tl and "loopBtn" in ctrl
results["R21"] = "DEFAULT_BOOKMARKS" in read(SOL / "main.js") and "addBookmark" in tl and "removeBookmark" in tl and "addBookmarkBtn" in html
results["R22"] = all(k in html + ctrl for k in ["densityInput", "gainInput", "glowInput", "speedInput"])
results["R23"] = all(p in read(SOL / "js/data.js") for p in ["neon:", "solar:", "aurora:", "violet:"]) and "primaryColor" in html and "secondaryColor" in html
results["R24"] = all(k in ctrl for k in ["titleInput", "subtitleInput", "tagInput"])
results["R25"] = "localStorage.setItem" in ctrl and "localStorage.getItem" in read(SOL / "main.js") and "resetBtn" in ctrl
results["R26"] = "exportParamsJSON" in read(SOL / "js/exporter.js") and "toBlob" in read(SOL / "js/exporter.js")
results["R27"] = all(k in read(SOL / "js/exporter.js") for k in ["MediaRecorder", "captureStream", "exportDeterministicVideo", "onProgress"])

mp4 = SOL / "preview/neon_horizon_12453.mp4"
results["R28"] = mp4.is_file() and mp4.stat().st_size > 1_000_000 and (ROOT / "tools/render_video.py").is_file()
details["mp4_bytes"] = mp4.stat().st_size if mp4.exists() else 0

ev = ROOT / "evidence"
pngs = sorted(ev.glob("*.png")) if ev.is_dir() else []
log = ev / "clean_verify.log"
results["R29"] = 4 <= len(pngs) <= 6 and all(p.stat().st_size > 20_000 for p in pngs) and log.is_file() and len(read(log)) > 500
results["R30"] = log.is_file() and "console_errors=0" in read(log) and "page_errors=0" in read(log) and "ALL_BROWSER_TESTS_PASS" in read(log)

results["R31"] = "MIT License" in read(ROOT / "LICENSE") and "训练" in read(ROOT / "04_source_and_license/PROVENANCE_AND_LICENSE.md") and "改写" in read(ROOT / "04_source_and_license/PROVENANCE_AND_LICENSE.md")

try:
    sid = json.loads((ROOT / "scenario_identity.json").read_text(encoding="utf-8"))
    results["R32"] = sid["problem_id"] == "12453" and "音乐可视化" in sid["scene"] and "NEON HORIZON" in sid["product_name"]
except Exception:
    results["R32"] = False

out_lines = []
passed = 0
for c in RUBRIC["criteria"]:
    ok = bool(results.get(c["id"], False))
    passed += 1 if ok else 0
    line = f"{'PASS' if ok else 'FAIL'} | {c['id']} | [{c['category']}] {c['statement']}"
    out_lines.append(line)
    print(line)

summary = f"TOTAL: {passed}/{len(RUBRIC['criteria'])} criteria True"
print(summary)
print("DETAILS:", json.dumps(details, ensure_ascii=False))
(ROOT / "03_acceptance_rubric/score_report.json").write_text(json.dumps({"passed": passed, "total": len(RUBRIC["criteria"]), "all_true": passed == len(RUBRIC["criteria"]), "results": results, "details": details}, ensure_ascii=False, indent=2), encoding="utf-8")
sys.exit(0 if passed == len(RUBRIC["criteria"]) else 1)
