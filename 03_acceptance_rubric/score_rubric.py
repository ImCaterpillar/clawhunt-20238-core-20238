# -*- coding: utf-8 -*-
"""Static part of the PulseForge Studio acceptance rubric (S01-S16).
Usage: python score_rubric.py [--json]
Runtime criteria R17-R26 live in verify_playwright.py (which imports this module).
"""
import json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def _read(p):
    fp = ROOT / p
    return fp.read_text(encoding="utf-8", errors="replace") if fp.exists() else ""


def static_checks():
    html = _read("02_reference_solution/index.html")
    js = _read("02_reference_solution/app.js")
    css = _read("02_reference_solution/styles.css")
    brief = _read("01_task_and_materials/brief.md")
    lic = _read("04_source_and_license/PROVENANCE_AND_LICENSE.md")
    ident_raw = _read("scenario_identity.json")
    wire = _read("01_task_and_materials/inputs/design_wireframe.svg")
    palette_svg = _read("01_task_and_materials/inputs/palette_reference.svg")
    track_raw = _read("01_task_and_materials/inputs/track_structure.json")
    res = {}
    res["S01"] = all((ROOT / d).is_dir() for d in
                     ["01_task_and_materials", "02_reference_solution", "03_acceptance_rubric", "04_source_and_license"])
    res["S02"] = all(f"第{n}轮" in brief for n in ("一", "二", "三"))
    try:
        tr = json.loads(track_raw)
        res["S03"] = tr.get("bpm") == 124 and tr.get("duration_seconds") == 32 and tr.get("spectrum_bins") == 64
    except Exception:
        res["S03"] = False
    res["S04"] = palette_svg.startswith("<svg") or "<svg" in palette_svg
    res["S04"] = res["S04"] and all(h in palette_svg for h in ("#00f0ff", "#ff6b1a", "#b388ff"))
    res["S05"] = 'width="1280"' in wire and 'height="800"' in wire
    res["S06"] = bool(re.search(r'<canvas[^>]*id="stage"[^>]*width="1280"[^>]*height="720"', html))
    res["S07"] = all(f'data-mode="{m}"' in html for m in ("orbit", "wave", "nebula"))
    res["S08"] = all(f'data-palette="{p}"' in html for p in ("cyber", "solar", "ultra"))
    combined = html + js + css
    res["S09"] = not re.search(r'https?://', combined) and "<script src=\"http" not in html
    res["S10"] = "createOscillator" in js and "createBuffer" in js and "createAnalyser" in js
    res["S11"] = "captureStream" in js and "MediaRecorder" in js and "video/webm" in js
    res["S12"] = "toBlob" in js and "image/png" in js
    res["S13"] = "pulseforge-preset.json" in js and "application/json" in js
    try:
        ident = json.loads(ident_raw)
        res["S14"] = (ident.get("problem_id") == 12458 and ident.get("scenario_number") == "#03447"
                      and ident.get("unique_product_name") == "PulseForge Studio")
    except Exception:
        res["S14"] = False
    res["S15"] = "MIT License" in lic and "AI" in lic and "训练" in lic and "改写" in lic
    res["S16"] = "124 BPM" in brief and "16s" in brief and "遥测" in brief
    line_count = sum(len(p.read_text(encoding="utf-8").splitlines())
                     for p in (ROOT / "02_reference_solution").glob("*")
                     if p.suffix in (".js", ".html", ".css"))
    res["S17"] = line_count >= 700
    res["S18"] = "window.__renderAt" in js and "localStorage" in js
    res["S19"] = "data-speed=" in html and "setSpeed" in js and "cue-btn" in html
    res["S20"] = (ROOT / "04_source_and_license" / "LICENSE").is_file() or "MIT" in lic
    return res


if __name__ == "__main__":
    res = static_checks()
    for k, v in res.items():
        print(f"[{'TRUE ' if v else 'FALSE'}] {k}")
    all_ok = all(res.values())
    print(f"STATIC PASS {sum(res.values())}/{len(res)} -> ALL TRUE: {all_ok}")
    if "--json" in sys.argv:
        print(json.dumps(res, ensure_ascii=False))
    sys.exit(0 if all_ok else 1)
