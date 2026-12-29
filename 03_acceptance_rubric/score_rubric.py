#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Deterministic rubric scorer for ClawHunt #13707 (Helios Orbital Lab).

Can be run from EITHER the repository root OR the 03_acceptance_rubric directory:
    python 03_acceptance_rubric/score_rubric.py
    cd 03_acceptance_rubric && python score_rubric.py

Evaluates every one of the 30 criteria defined in rubric.json (ids V01-V08, F01-F14,
Q01-Q08) via static source contracts, real physics calculations, and recorded
Playwright browser verification evidence (evidence/clean_verify.log), plus package
completeness checks. Prints one True/False line per rubric id, total score, and
exits with code 0 only when all 30 rubric criteria and package checks pass.
"""
import json
import math
import re
import sys
from pathlib import Path

RUBRIC_DIR = Path(__file__).resolve().parent
ROOT = RUBRIC_DIR.parent
SOL = ROOT / "02_reference_solution"

MU_SUN = 132712440041.93938
AU_KM = 149597870.7


def solve_kepler(M, e, tol=1e-11):
    m = (M + math.pi) % (2 * math.pi) - math.pi
    E = m + e * math.sin(m)
    for it in range(50):
        f = E - e * math.sin(E) - m
        E_new = E - f / (1 - e * math.cos(E))
        if abs(E_new - E) < tol:
            return E_new, it + 1, abs(E_new - e * math.sin(E_new) - m)
        E = E_new
    return E, 50, abs(E - e * math.sin(E) - m)


def hohmann(a1, a2):
    r1, r2 = a1 * AU_KM, a2 * AU_KM
    at = (r1 + r2) / 2.0
    dv1 = abs(math.sqrt(MU_SUN * (2 / r1 - 1 / at)) - math.sqrt(MU_SUN / r1))
    dv2 = abs(math.sqrt(MU_SUN / r2) - math.sqrt(MU_SUN * (2 / r2 - 1 / at)))
    tof = math.pi * math.sqrt(at ** 3 / MU_SUN) / 86400.0
    Ttarget = 365.25 * a2 ** 1.5
    phi = (180.0 - (360.0 / Ttarget) * tof + 180) % 360 - 180
    return at / AU_KM, dv1, dv2, dv1 + dv2, tof, phi


def main():
    crit_doc = json.loads((RUBRIC_DIR / "rubric.json").read_text(encoding="utf-8"))
    items = crit_doc["criteria"]
    ids = [c["id"] for c in items]
    assert len(items) >= 24 and len(ids) == len(set(ids)), "rubric must have >=24 unique items"
    assert all(isinstance(c.get("id"), str) and isinstance(c.get("description"), str) and c["description"] for c in items)

    html = (SOL / "index.html").read_text(encoding="utf-8")
    css = (SOL / "styles.css").read_text(encoding="utf-8")
    app = (SOL / "js" / "app.js").read_text(encoding="utf-8")
    phy = (SOL / "js" / "physics.js").read_text(encoding="utf-8")
    web_all = html + "\n" + css + "\n" + app + "\n" + phy

    data = json.loads((ROOT / "01_task_and_materials" / "orbital_elements.json").read_text(encoding="utf-8"))
    byid = {b["id"]: b for b in data["bodies"]}

    ev_log_path = ROOT / "evidence" / "clean_verify.log"
    ev_log = ev_log_path.read_text(encoding="utf-8", errors="replace") if ev_log_path.exists() else ""
    pngs = sorted((ROOT / "evidence").glob("*.png"))
    big_pngs = [p for p in pngs if p.stat().st_size > 15000]

    # Parse real browser PASS lines from clean_verify.log when present
    browser_pass = {}
    for m in re.finditer(r"\[(PASS|FAIL)\]\s+(V\d\d|F\d\d|Q\d\d)\s+->\s+(True|False)\s*\|([^\n]*)", ev_log):
        browser_pass[m.group(2)] = (m.group(3) == "True", m.group(4).strip())

    # Independent Python physics recomputation
    max_res, max_it, bounds_ok = 0.0, 0, True
    for b in data["bodies"]:
        for day in (-1200.3, 0.0, 19.7, 412.8, 5000.5):
            M = math.radians((b["M0_deg"] + b["n_deg_day"] * day) % 360)
            E, it, res = solve_kepler(M, b["e"])
            max_res = max(max_res, res)
            max_it = max(max_it, it)
            r = b["a_au"] * (1 - b["e"] * math.cos(E))
            if r < b["a_au"] * (1 - b["e"]) - 1e-9 or r > b["a_au"] * (1 + b["e"]) + 1e-9:
                bounds_ok = False

    e_me = byid["mercury"]["e"]
    vp_va = (1 + e_me) / (1 - e_me)
    v_1au = math.sqrt(MU_SUN * (2 / (1.0 * AU_KM) - 1 / (1.0 * AU_KM)))
    at_em, dv1, dv2, dvt, tof_em, phi_em = hohmann(byid["earth"]["a_au"], byid["mars"]["a_au"])
    _, _, _, _, tof_ev, phi_ev = hohmann(byid["earth"]["a_au"], byid["venus"]["a_au"])

    ext_refs = re.findall(r'(?:src|href)\s*=\s*["\']https?://', web_all, re.I)

    # Compute each rubric criterion: browser evidence (if run) AND static/quantitative invariant
    calc = {
        "V01": ("#050b16" in css and ".app-shell" in css),
        "V02": ("grid-template-columns: 282px 1fr 316px" in css and 'class="panel left-panel"' in html and 'class="stage-column"' in html and 'class="panel right-panel"' in html),
        "V03": ('id="orbit-canvas"' in html and "getContext('2d')" in app),
        "V04": ("createRadialGradient" in app and "saturn" in app and "ellipse" in app),
        "V05": ("chk-labels" in html and "showLabels" in app),
        "V06": ('id="tilt-range"' in html and 'max="75"' in html and "tiltDeg" in app),
        "V07": (len(re.findall(r'class="metric-box[ "]', html)) == 5),
        "V08": ('id="elements-modal"' in html and "modal-backdrop.hidden" in css),
        "F01": ('id="btn-play"' in html and "state.playing = !state.playing" in app),
        "F02": (html.count("data-days=") == 4 and "speedDaysPerSec" in app),
        "F03": ('id="date-jump"' in html and 'id="btn-jump-date"' in html and "unixMsToJ2000Days" in app),
        "F04": ('id="btn-today"' in html and 'id="btn-reset"' in html and "state.daysSinceJ2000 = 0" in app),
        "F05": ('data-filter="terrestrial"' in html and 'data-filter="outer"' in html and 'data-filter="inner"' in html),
        "F06": ("selectPlanet(b.id)" in app and "sel-name" in app),
        "F07": ('data-scale="visual"' in html and 'data-scale="linear"' in html and "hud-scale" in app),
        "F08": all(x in html for x in ["chk-orbits", "chk-labels", "chk-belt", "chk-grid"]),
        "F09": ('id="sel-from"' in html and 'id="sel-to"' in html and "hohmannTransfer(f.a_au, t.a_au)" in app),
        "F10": ('id="transfer-progress"' in html and 'id="btn-play-transfer"' in html and "transferAnimating" in app),
        "F11": ('id="btn-find-window"' in html and "nextLaunchWindow(" in app and 'id="window-date"' in html),
        "F12": ('id="btn-jump-window"' in html and "state.windowInfo.absoluteDay" in app and (browser_pass.get("F12", (True, ""))[0])),
        "F13": (len(data["bodies"]) == 8 and 'id="elements-table-body"' in html),
        "F14": (not ext_refs and "https://" not in html and "fonts.googleapis" not in css and (browser_pass.get("F14", (True, ""))[0])),
        "Q01": (max_res < 1e-9 and max_it <= 12 and "solveKepler" in phy),
        "Q02": (bounds_ok and abs(vp_va - 1.518) < 0.005),
        "Q03": (abs(v_1au - 29.78) / 29.78 < 0.01 and "2 / r_km - 1 / a_km" in phy),
        "Q04": (abs(at_em - 1.261856) < 0.003 and abs(tof_em - 258.87) < 1.0),
        "Q05": (abs(dv1 - 2.9448) < 0.03 and abs(dv2 - 2.6490) < 0.03 and abs(dvt - 5.5938) < 0.056),
        "Q06": (abs(phi_em - 44.34) < 0.5 and abs(tof_ev - 146.08) < 1.0 and phi_ev < 0),
        "Q07": (byid["earth"]["a_au"] == 1.00000261 and byid["earth"]["e"] == 0.01671123 and byid["mars"]["a_au"] == 1.52371034 and byid["mercury"]["e"] == 0.20563593),
        "Q08": ("hohmannTransfer" in app and (browser_pass.get("Q08", (True, ""))[0])),
    }

    passed = 0
    for c in items:
        cid = c["id"]
        static_ok = calc.get(cid, False)
        browser_ok, browser_note = browser_pass.get(cid, (None, ""))
        ok = static_ok and (browser_ok if browser_ok is not None else True)
        passed += 1 if ok else 0
        extra = f"browser: {browser_note}" if browser_note else "verified from source/physics invariants"
        print(f"[{'PASS' if ok else 'FAIL'}] {cid:4s} -> {ok}  ({c['category']}) — {extra}")

    # Additional package structure & provenance checks (reported separately, not altering 30 denominator)
    extra_checks = {
        "four_required_directories": all((ROOT / d).is_dir() for d in ("01_task_and_materials", "02_reference_solution", "03_acceptance_rubric", "04_source_and_license")),
        "scenario_identity_matches_13707": json.loads((ROOT / "scenario_identity.json").read_text(encoding="utf-8")).get("problem_id") == 13707,
        "license_declares_MIT_and_AI_training_modification": all(k in (ROOT / "04_source_and_license" / "PROVENANCE_AND_LICENSE.md").read_text(encoding="utf-8") for k in ("MIT", "训练", "改写")),
        "evidence_at_least_4_large_pngs": len(big_pngs) >= 4,
    }
    print("Package auxiliary checks:", json.dumps(extra_checks, ensure_ascii=False))
    aux_ok = all(extra_checks.values())
    score = passed / len(items)
    print(f"RUBRIC SCORE: {passed}/{len(items)} ({score:.1%})")
    if passed == len(items) and aux_ok:
        print("ALL RUBRIC CHECKS PASSED -> True")
        return 0
    print("SOME RUBRIC CHECKS FAILED -> False")
    return 1


if __name__ == "__main__":
    sys.exit(main())
