# -*- coding: utf-8 -*-
"""ATLAS-9 B1 Visual Coding automated rubric scorer.
Launches local HTTP server + real Playwright Chromium (1280x800), performs real
mouse/keyboard/range-input interactions, checks physics against independent Python
RK4 reference data, saves 5 fresh 1280x800 PNG screenshots to evidence/ and writes
evidence/clean_verify.log + evidence/rubric_results.json.
"""
import functools
import http.server
import json
import math
import socketserver
import threading
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SOL = ROOT / "02_reference_solution"
EVID = ROOT / "evidence"
EVID.mkdir(exist_ok=True)


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def main():
    rubric = json.loads((ROOT / "03_acceptance_rubric" / "rubric.json").read_text(encoding="utf-8"))
    ref_table = json.loads((ROOT / "01_task_and_materials" / "materials" / "ballistic_reference_table.json").read_text(encoding="utf-8"))
    results = {}
    console_errors = []
    page_errors = []
    extra_stats = {}

    handler = functools.partial(QuietHandler, directory=str(SOL))
    socketserver.TCPServer.allow_reuse_address = True
    srv = socketserver.TCPServer(("127.0.0.1", 0), handler)
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 1280, "height": 800}, device_scale_factor=1)
        page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: page_errors.append(str(e)))
        page.goto(f"http://127.0.0.1:{port}/index.html", wait_until="networkidle")
        page.wait_for_timeout(600)

        # ---- Screenshot 01: home overview ----
        page.screenshot(path=str(EVID / "01_home_overview.png"), full_page=False)

        # V01 background & canvas
        bg = page.evaluate("getComputedStyle(document.body).backgroundColor")
        results["V01"] = bg == "rgb(7, 13, 26)" and page.locator("#rangeCanvas").count() == 1

        # V02 canvas size & telemetry in first screen
        boxes = page.evaluate("({cv: document.getElementById('rangeCanvas').getBoundingClientRect().toJSON(), tb: document.querySelector('.telemetry-bar').getBoundingClientRect().toJSON()})")
        results["V02"] = boxes["cv"]["width"] >= 700 and boxes["cv"]["bottom"] <= 800 and boxes["tb"]["bottom"] <= 800

        # V03 canvas pixel richness (variance & cyan pixels)
        pix = page.evaluate("""() => {
          const c = document.getElementById('rangeCanvas');
          const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
          let n = 0, sum = 0, sum2 = 0, cyan = 0;
          for (let i = 0; i < d.length; i += 64) {
            const r = d[i], g = d[i+1], b = d[i+2];
            const lum = 0.299*r + 0.587*g + 0.114*b;
            sum += lum; sum2 += lum*lum; n++;
            if (b > 150 && g > 120 && r < 120) cyan++;
          }
          const mean = sum / n;
          return { variance: sum2/n - mean*mean, cyanCount: cyan, n };
        }""")
        results["V03"] = pix["variance"] > 100 and pix["cyanCount"] > 10
        extra_stats["pixel_variance"] = round(pix["variance"], 2)
        extra_stats["cyan_pixel_samples"] = pix["cyanCount"]

        # V04 sections
        v04_ids = ["v0Slider", "windSlider", "solveBtn", "mcBtn", "historyList"]
        results["V04"] = all(page.locator(f"#{i}").count() == 1 for i in v04_ids) and page.locator("#windCanvas").count() == 1 and page.locator("#cepCanvas").count() == 1

        # V05 preset button
        page.click('.preset-btn[data-preset="tailwind"]')
        page.wait_for_timeout(200)
        active_preset = page.get_attribute('.preset-btn[data-preset="tailwind"]', "class")
        wtop = page.inner_text("#windTopReadout")
        results["V05"] = "active" in active_preset and "m/s" in wtop and not wtop.startswith("10km 处 0.0")
        # Reset to calm
        page.click('.preset-btn[data-preset="calm"]')
        page.wait_for_timeout(150)

        # V06 theme colors & telemetry cards
        css_text = (SOL / "styles.css").read_text(encoding="utf-8")
        vis_cards = page.locator(".tele-card:visible").count()
        results["V06"] = vis_cards == 5 and "#38bdf8" in css_text and "#fbbf24" in css_text

        # V07 overflow
        ov = page.evaluate("({sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth})")
        results["V07"] = ov["sw"] <= ov["cw"] + 1

        # V08 materials presence
        mat = ROOT / "01_task_and_materials" / "materials"
        svg_ok = (mat / "ballistic_reference_schematic.svg").stat().st_size > 2000 and "<svg" in (mat / "ballistic_reference_schematic.svg").read_text(encoding="utf-8")
        ref_ok = len(ref_table.get("cases", [])) == 11
        pres = json.loads((mat / "mission_presets.json").read_text(encoding="utf-8"))
        results["V08"] = svg_ok and ref_ok and len(pres["target_presets"]) == 4

        # F01 slider interaction (real DOM input event)
        page.locator("#v0Slider").evaluate("el => { el.value = 300; el.dispatchEvent(new Event('input', {bubbles:true})); }")
        results["F01"] = page.evaluate("window.__atlas.state.params.v0") == 300 and float(page.input_value("#v0Input")) == 300

        # F02 number input via fill + change
        page.fill("#angleInput", "35")
        page.locator("#angleInput").evaluate("el => el.dispatchEvent(new Event('change', {bubbles:true}))")
        results["F02"] = page.evaluate("window.__atlas.state.params.angleDeg") == 35 and float(page.input_value("#angleSlider")) == 35

        # F03 play / pause via real click
        page.click("#playBtn")
        t_a = page.evaluate("window.__atlas.state.playTime")
        page.wait_for_timeout(450)
        t_b = page.evaluate("window.__atlas.state.playTime")
        playing_mid = page.evaluate("window.__atlas.state.playing")
        page.click("#playBtn")
        playing_after = page.evaluate("window.__atlas.state.playing")
        results["F03"] = playing_mid and not playing_after and t_b > t_a

        # F04 scrubber
        page.locator("#timeScrubber").evaluate("el => { el.value = 500; el.dispatchEvent(new Event('input', {bubbles:true})); }")
        st_ft = page.evaluate("({pt: window.__atlas.state.playTime, ft: window.__atlas.getTrajectory().flightTime, txt: document.getElementById('timeReadout').textContent})")
        results["F04"] = abs(st_ft["pt"] - st_ft["ft"] * 0.5) < 0.06 and st_ft["pt"].__format__(".2f") in st_ft["txt"]

        # F05 fire & history stacking
        page.click('.preset-btn[data-preset="calm"]')
        page.click("#stepFireBtn")
        page.evaluate("window.__atlas.setParam('angleDeg', 60)")
        page.click("#stepFireBtn")
        page.wait_for_timeout(200)
        hist_n = page.evaluate("window.__atlas.state.history.length")
        li_n = page.locator("#historyList li").count()
        results["F05"] = hist_n == 2 and li_n == 2

        # Screenshot 02 (side-shear live flight) done later; first F06 clear
        page.click("#clearTrajBtn")
        results["F06"] = page.evaluate("window.__atlas.state.history.length") == 0 and page.evaluate("window.__atlas.state.playTime") == 0

        # F07 vacuum toggle
        v_before = page.evaluate("window.__atlas.state.showVacuum")
        page.click("#vacuumToggle")
        v_after = page.evaluate("window.__atlas.state.showVacuum")
        cls_after = page.get_attribute("#vacuumToggle", "class")
        page.click("#vacuumToggle")
        results["F07"] = (v_before != v_after) and ("active" not in cls_after)

        # F08 crosswind preset + mid-flight screenshot 02
        page.click('.preset-btn[data-preset="cross_shear"]')
        page.evaluate("window.__atlas.state.playTime = window.__atlas.getTrajectory().flightTime * 0.55; window.__atlas.renderAll();")
        page.wait_for_timeout(200)
        m_drift_txt = page.inner_text("#mDrift")
        p_cross = page.evaluate("({cw: window.__atlas.state.params.crosswindMs, sh: window.__atlas.state.params.shearPerKm, drift: window.__atlas.getTrajectory().drift})")
        results["F08"] = p_cross["cw"] == 14 and p_cross["sh"] == 16 and abs(p_cross["drift"]) > 10 and "m" in m_drift_txt
        page.screenshot(path=str(EVID / "02_crosswind_shear_live.png"), full_page=False)

        # F09 bisection fire control speed mode (real button click)
        page.click('.preset-btn[data-preset="calm"]')
        page.click('.target-chip[data-dist="2550"]')
        page.select_option("#solveMode", "speed")
        v0_before = page.evaluate("window.__atlas.state.params.v0")
        page.click("#solveBtn")
        page.wait_for_timeout(200)
        ls1 = page.evaluate("window.__atlas.state.lastSolve")
        v0_after = page.evaluate("window.__atlas.state.params.v0")
        results["F09"] = ls1 is not None and abs(ls1["residual_m"]) < 1.0 and abs(v0_after - v0_before) < 20 and float(page.input_value("#v0Input")) == round(v0_after, 2)
        page.screenshot(path=str(EVID / "03_fire_control_solved.png"), full_page=False)

        # F10 bisection angle mode (set target 2400 so angle shifts noticeably)
        page.fill("#targetInput", "2400")
        page.locator("#targetInput").evaluate("el => el.dispatchEvent(new Event('change', {bubbles:true}))")
        page.select_option("#solveMode", "angle")
        ang_before = page.evaluate("window.__atlas.state.params.angleDeg")
        page.click("#solveBtn")
        page.wait_for_timeout(200)
        ls2 = page.evaluate("window.__atlas.state.lastSolve")
        ang_after = page.evaluate("window.__atlas.state.params.angleDeg")
        results["F10"] = ls2 is not None and abs(ls2["residual_m"]) < 1.0 and ang_after != ang_before

        # F11 Monte Carlo via real button click
        page.click("#mcBtn")
        page.wait_for_timeout(300)
        mc_state = page.evaluate("window.__atlas.state.mc")
        cep_txt = page.inner_text("#cepVal")
        hit_txt = page.inner_text("#hitRateVal")
        results["F11"] = mc_state is not None and mc_state["count"] == 100 and mc_state["cep"] > 0 and "m" in cep_txt and "%" in hit_txt
        page.screenshot(path=str(EVID / "04_monte_carlo_cep.png"), full_page=False)

        # ---- Quantitative physics checks in browser engine ----
        # Q01 vacuum closed form
        q01 = page.evaluate("""() => {
          const tr = window.BallisticEngine.simulate({v0:200, angleDeg:45, cd:0, windMs:0, shearPerKm:0, crosswindMs:0}, {flatGround:true, dt:0.005});
          return { simR: tr.range, vacR: tr.vacuumRange, flightT: tr.flightTime };
        }""")
        # flatGround=True lands at launch height y0=30m -> R = v0^2 * sin(2*theta) / g
        exact_flat_vac = (200 ** 2 * math.sin(math.radians(90))) / 9.80665
        exact_elev_vac = 200 * math.cos(math.radians(45)) * (200 * math.sin(math.radians(45)) + math.sqrt((200 * math.sin(math.radians(45))) ** 2 + 2 * 9.80665 * 30)) / 9.80665
        results["Q01"] = abs(q01["simR"] - exact_flat_vac) / exact_flat_vac < 0.0005 and abs(q01["vacR"] - exact_elev_vac) < 0.01

        # Q02 & Q03 & Q04 vs Python reference table
        py_check = page.evaluate("""(table) => {
          const E = window.BallisticEngine;
          const mapKey = {area_m2:'areaM2', mass_kg:'massKg', wind_ms:'windMs', shear_per_km:'shearPerKm', crosswind_ms:'crosswindMs', density_scale:'densityScale', spin_magnus:'spinMagnus', cd:'cd'};
          const out = [];
          for (const c of table.cases) {
            const params = {gravity: table.gravity_ms2, v0: c.v0, angleDeg: c.angle_deg};
            for (const k in (c.params || {})) {
              params[mapKey[k] || k] = c.params[k];
            }
            const r = E.simulate(params, {dt: 0.005, sampleEvery: 2});
            out.push({name: c.name, kind: c.kind, range: r.range, drift: r.drift, vacR: r.vacuumRange, expR: c.expected.range_m, expD: c.expected.drift_m || 0});
          }
          return out;
        }""", ref_table)
        vac_rows = [r for r in py_check if r["kind"] == "closed_form_vacuum"]
        drag_rows = [r for r in py_check if r["kind"] != "closed_form_vacuum"]
        results["Q02"] = len(vac_rows) == 4 and all(abs(r["vacR"] - r["expR"]) < 0.5 for r in vac_rows)
        results["Q03"] = len(drag_rows) == 7 and all(abs(r["range"] - r["expR"]) < 5.0 for r in drag_rows)
        cs_row = next(r for r in py_check if r["name"] == "crosswind_shear")
        results["Q04"] = abs(cs_row["drift"] - cs_row["expD"]) < 1.0
        extra_stats["max_rk4_range_diff_m"] = round(max(abs(r["range"] - r["expR"]) for r in drag_rows), 5)
        extra_stats["max_vacuum_diff_m"] = round(max(abs(r["vacR"] - r["expR"]) for r in vac_rows), 5)
        extra_stats["crosswind_drift_diff_m"] = round(abs(cs_row["drift"] - cs_row["expD"]), 5)

        # Q05 density scale monotonicity
        q05 = page.evaluate("""() => {
          const E = window.BallisticEngine;
          const r1 = E.simulate({v0:240, angleDeg:50, densityScale:1.0});
          const r2 = E.simulate({v0:240, angleDeg:50, densityScale:0.55});
          return {r1: r1.range, r2: r2.range};
        }""")
        results["Q05"] = (q05["r2"] - q05["r1"]) > 250
        extra_stats["density_thin_range_gain_m"] = round(q05["r2"] - q05["r1"], 2)

        # Q06 wind shear directionality
        q06 = page.evaluate("""() => {
          const E = window.BallisticEngine;
          const rp = E.simulate({v0:240, angleDeg:50, windMs:5, shearPerKm:20});
          const rn = E.simulate({v0:240, angleDeg:50, windMs:5, shearPerKm:-20});
          return {rp: rp.range, rn: rn.range};
        }""")
        results["Q06"] = q06["rp"] > q06["rn"] + 50

        # Q07 engine solver precision
        q07 = page.evaluate("""() => {
          const E = window.BallisticEngine;
          const s1 = E.solveFire({v0:240, angleDeg:52}, 3000, 'speed', 40, 0.8);
          const s2 = E.solveFire({v0:260, angleDeg:52}, 2600, 'angle', 40, 0.8);
          return {s1, s2};
        }""")
        results["Q07"] = q07["s1"]["iterations"] <= 40 and abs(q07["s1"]["residual_m"]) < 1 and q07["s2"]["iterations"] <= 40 and abs(q07["s2"]["residual_m"]) < 1

        # Q08 MC determinism & CEP monotonicity
        q08 = page.evaluate("""() => {
          const E = window.BallisticEngine;
          const a = E.runMonteCarlo({v0:240, angleDeg:52}, 100, 2.5, 0.25, 4476, 80);
          const b = E.runMonteCarlo({v0:240, angleDeg:52}, 100, 2.5, 0.25, 4476, 80);
          const low = E.runMonteCarlo({v0:240, angleDeg:52}, 100, 1.0, 0.1, 4476, 80);
          const high = E.runMonteCarlo({v0:240, angleDeg:52}, 100, 8.0, 0.1, 4476, 80);
          return {same: a.cep === b.cep && a.points[5].x === b.points[5].x, cepLow: low.cep, cepHigh: high.cep};
        }""")
        results["Q08"] = q08["same"] and q08["cepHigh"] > q08["cepLow"]

        # Screenshot 05: multi-trajectory comparison with 6 stacked shots
        page.click('.preset-btn[data-preset="calm"]')
        page.evaluate("window.__atlas.clearTrajectories()")
        for ang, v0 in [(30, 260), (40, 250), (48, 240), (58, 235), (68, 230)]:
            page.evaluate(f"window.__atlas.setParam('angleDeg', {ang}); window.__atlas.setParam('v0', {v0}); window.__atlas.fireShot();")
        page.click('.preset-btn[data-preset="tailwind"]')
        page.evaluate("window.__atlas.state.playing = false; window.__atlas.state.playTime = 0; window.__atlas.state.history.forEach(()=>{}); window.__atlas.renderAll();")
        page.evaluate("window.__atlas.setParam('angleDeg', 46); window.__atlas.fireShot(); window.__atlas.state.playing = false; window.__atlas.state.playTime = window.__atlas.getTrajectory().flightTime; window.__atlas.renderAll();")
        page.wait_for_timeout(250)
        page.screenshot(path=str(EVID / "05_history_comparison.png"), full_page=False)

        # Q09 clean run + package completeness
        required = [
            ROOT / "01_task_and_materials" / "brief.md",
            ROOT / "01_task_and_materials" / "materials" / "ballistic_reference_table.json",
            ROOT / "02_reference_solution" / "index.html",
            ROOT / "02_reference_solution" / "engine.js",
            ROOT / "02_reference_solution" / "app.js",
            ROOT / "03_acceptance_rubric" / "rubric.json",
            ROOT / "04_source_and_license" / "PROVENANCE_AND_LICENSE.md",
            ROOT / "scenario_identity.json",
        ]
        ident = json.loads((ROOT / "scenario_identity.json").read_text(encoding="utf-8"))
        results["Q09"] = (len(console_errors) == 0 and len(page_errors) == 0
                          and all(p.exists() for p in required)
                          and ident["problem_id"] == "#04476" and ident["clawhunt_problem_id"] == 13487)

        browser.close()
    srv.shutdown()

    lines = [
        "ClawHunt #13487 (Tag #04476) B1 Visual Coding - Ballistic & Wind-Field Simulation",
        f"Run timestamp: {time.strftime('%Y-%m-%d %H:%M:%S')} (local)",
        "Environment: Python Playwright + Chromium, viewport=1280x800, offline local HTTP server",
        "",
    ]
    passed = 0
    ordered = []
    for c in rubric["criteria"]:
        ok = bool(results.get(c["id"], False))
        passed += 1 if ok else 0
        lines.append(f"{c['id']} [{c['category']}] {'True' if ok else 'False'} - {c['desc']}")
        ordered.append({"id": c["id"], "category": c["category"], "ok": ok, "desc": c["desc"]})
    lines += [
        "",
        f"Console errors: {len(console_errors)} {console_errors}",
        f"Page errors: {len(page_errors)} {page_errors}",
        f"Canvas pixel variance: {extra_stats.get('pixel_variance')}",
        f"Max Python-vs-Browser RK4 range diff (m): {extra_stats.get('max_rk4_range_diff_m')}",
        f"Max vacuum closed-form diff (m): {extra_stats.get('max_vacuum_diff_m')}",
        f"Crosswind drift diff vs Python (m): {extra_stats.get('crosswind_drift_diff_m')}",
        f"Density scale 0.55 range gain (m): {extra_stats.get('density_thin_range_gain_m')}",
        f"TOTAL: {passed}/{len(rubric['criteria'])} passed",
        f"ALL_TRUE: {passed == len(rubric['criteria']) and not console_errors and not page_errors}",
    ]
    log_text = "\n".join(lines) + "\n"
    (EVID / "clean_verify.log").write_text(log_text, encoding="utf-8")
    (EVID / "rubric_results.json").write_text(json.dumps({
        "passed": passed, "total": len(rubric["criteria"]), "all_true": passed == len(rubric["criteria"]),
        "results": ordered, "console_errors": console_errors, "page_errors": page_errors, "stats": extra_stats
    }, ensure_ascii=False, indent=2), encoding="utf-8")
    print(log_text)
    return 0 if passed == len(rubric["criteria"]) and not console_errors and not page_errors else 1


if __name__ == "__main__":
    raise SystemExit(main())
