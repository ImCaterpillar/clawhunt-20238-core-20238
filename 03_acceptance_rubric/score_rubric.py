#!/usr/bin/env python3
"""
Automated B1 rubric scorer for Order #14372 (AURELIA / KINETIC STAGE 05360).

Usage:
  python 03_acceptance_rubric/score_rubric.py
  python 03_acceptance_rubric/score_rubric.py --target-dir <candidate_solution_dir> --no-screenshots

Starts a local ephemeral HTTP server (offline, no external network), opens headless
Chromium via Python Playwright at 1280x800, executes real mouse/keyboard/DOM/API
interactions, evaluates all 30 boolean criteria in rubric.json, optionally writes
fresh evidence PNG screenshots, and writes clean_verify.log + rubric_report.json.
"""
import argparse
import functools
import http.server
import json
import threading
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
RUBRIC_DIR = Path(__file__).resolve().parent


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


def run_scoring(target_dir: Path, evidence_dir: Path | None = None, write_log: bool = True) -> dict:
    rubric = json.loads((RUBRIC_DIR / "rubric.json").read_text(encoding="utf-8"))
    criteria = rubric["criteria"]
    results = {}
    console_errors = []
    page_errors = []
    external_requests = []
    notes = {}

    handler = functools.partial(QuietHandler, directory=str(target_dir))
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    base_url = f"http://127.0.0.1:{port}"
    server_thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    server_thread.start()

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            context = browser.new_context(viewport={"width": 1280, "height": 800}, device_scale_factor=1)
            page = context.new_page()

            def on_console(msg):
                if msg.type == "error":
                    console_errors.append(msg.text)

            def on_pageerror(err):
                page_errors.append(str(err))

            def on_request(req):
                if not (req.url.startswith(base_url) or req.url.startswith("data:") or req.url.startswith("blob:")):
                    external_requests.append(req.url)

            page.on("console", on_console)
            page.on("pageerror", on_pageerror)
            page.on("request", on_request)

            page.goto(f"{base_url}/", wait_until="networkidle", timeout=20000)
            page.wait_for_function("window.__STAGE_READY__ === true || typeof window.__STAGE__ !== 'undefined'", timeout=15000)
            page.wait_for_timeout(500)

            api_ok = page.evaluate("""() => {
                const s = window.__STAGE__;
                return !!s && ['seek','setPlaying','setForm','getState','triggerPulse','reset'].every(k => typeof s[k] === 'function');
            }""")
            results["F01"] = bool(api_ok)

            # V01: dark stage background & viewport fill
            bg_info = page.evaluate("""() => {
                const bodyBg = getComputedStyle(document.body).backgroundColor;
                const appBg = getComputedStyle(document.querySelector('.app') || document.body).backgroundColor;
                const c = document.getElementById('stage-canvas');
                const r = c.getBoundingClientRect();
                return {bodyBg, appBg, w: r.width, h: r.height};
            }""")
            results["V01"] = (
                (bg_info["bodyBg"] == "rgb(7, 8, 13)" or bg_info["appBg"] == "rgb(7, 8, 13)")
                and abs(bg_info["w"] - 1280) < 2 and abs(bg_info["h"] - 800) < 2
            )
            notes["V01_bg"] = bg_info

            # Pause & seek to t=0 for deterministic screenshot & checks
            page.evaluate("window.__STAGE__.setPlaying(false); window.__STAGE__.reset(); window.__STAGE__.seek(0)")
            page.wait_for_timeout(120)

            # Pixel analysis helper via canvas readback on a sampled 2D grid
            pixel_stats = page.evaluate("""() => {
                const c = document.getElementById('stage-canvas');
                const ctx = c.getContext('2d');
                const data = ctx.getImageData(0, 0, c.width, c.height).data;
                let bright = 0, cyanish = 0, colored = 0;
                const w = c.width;
                let minX = w, maxX = 0, minY = c.height, maxY = 0;
                for (let y = 0; y < c.height; y += 2) {
                    for (let x = 0; x < w; x += 2) {
                        const idx = (y * w + x) * 4;
                        const r = data[idx], g = data[idx+1], b = data[idx+2];
                        if (r > 40 || g > 40 || b > 40) {
                            bright++;
                            if (x < minX) minX = x;
                            if (x > maxX) maxX = x;
                            if (y < minY) minY = y;
                            if (y > maxY) maxY = y;
                            if (b > 100 || g > 120) colored++;
                            if (g > r + 40 && b > r + 40) cyanish++;
                        }
                    }
                }
                return {bright, colored, cyanish, minX, maxX, minY, maxY, spanX: maxX-minX, spanY: maxY-minY, w};
            }""")
            notes["pixel_t0"] = pixel_stats
            results["V02"] = pixel_stats["colored"] > 3750  # sample every 2px -> ~15000 full-res colored pixels

            # V03: HUD brand and metrics
            hud_text = page.inner_text(".hud-top-left")
            hud_ok = "AURELIA" in hud_text.upper() and all(
                page.locator(sel).count() > 0 for sel in ["#metric-fps", "#metric-particles", "#metric-links", "#metric-clock"]
            )
            results["V03"] = bool(hud_ok)

            # V04: form badge matches dominant form at 4 keyframe times
            badge_matches = []
            for tsec, expected in [(0.0, "HELIX"), (5.6, "TORUS"), (11.2, "GLYPH"), (13.8, "SUPERNOVA")]:
                page.evaluate(f"window.__STAGE__.seek({tsec})")
                page.wait_for_timeout(60)
                txt = page.inner_text("#current-form-name").strip().upper()
                st = page.evaluate("window.__STAGE__.getState()")
                badge_matches.append(txt == expected and st["form"].upper() == expected)
            notes["badge_matches"] = badge_matches
            results["V04"] = all(badge_matches)

            # V05: Stage console controls
            console_visible = page.locator("#stage-console").is_visible()
            form_btns = page.locator(".form-btn").count()
            range_sliders = page.locator("#stage-console input[type='range']").count()
            checkboxes = page.locator("#stage-console input[type='checkbox']").count()
            results["V05"] = bool(console_visible and form_btns >= 4 and range_sliders >= 4 and checkboxes >= 2)

            # V06: timeline 6 markers + labels + progress
            markers_count = page.locator("#kf-markers .kf-marker").count()
            labels_count = page.locator("#kf-markers .lbl").count()
            timeline_vis = page.locator(".timeline-bar").is_visible()
            results["V06"] = bool(markers_count == 6 and labels_count == 6 and timeline_vis)

            # V07: no overflow, canvas center not covered by panels
            layout = page.evaluate("""() => {
                const de = document.documentElement;
                const el = document.elementFromPoint(window.innerWidth * 0.56, window.innerHeight * 0.44);
                return {sw: de.scrollWidth, cw: de.clientWidth, sh: de.scrollHeight, ch: de.clientHeight, centerTag: el && el.id};
            }""")
            notes["layout"] = layout
            results["V07"] = (
                layout["sw"] <= layout["cw"] and layout["sh"] <= layout["ch"]
                and layout["centerTag"] == "stage-canvas"
            )

            # V08: glyph aspect ratio (horizontal text band)
            page.evaluate("window.__STAGE__.seek(11.2)")
            page.wait_for_timeout(80)
            glyph_px = page.evaluate("""() => {
                const c = document.getElementById('stage-canvas');
                const ctx = c.getContext('2d');
                const data = ctx.getImageData(0, 0, c.width, c.height).data;
                const w = c.width;
                let minX = w, maxX = 0, minY = c.height, maxY = 0, cnt = 0;
                for (let y = 80; y < c.height - 140; y += 2) {
                    for (let x = 280; x < w - 20; x += 2) {
                        const idx = (y * w + x) * 4;
                        if (data[idx] + data[idx+1] + data[idx+2] > 210) {
                            cnt++;
                            if (x < minX) minX = x; if (x > maxX) maxX = x;
                            if (y < minY) minY = y; if (y > maxY) maxY = y;
                        }
                    }
                }
                return {cnt, ratio: (maxX - minX) / Math.max(1, (maxY - minY))};
            }""")
            notes["glyph_px"] = glyph_px
            results["V08"] = glyph_px["cnt"] > 300 and glyph_px["ratio"] > 3.2

            # F02: duration 16s and 2600 particles
            s_init = page.evaluate("window.__STAGE__.reset(); window.__STAGE__.getState()")
            results["F02"] = abs(s_init["duration"] - 16.0) < 1e-6 and s_init["particleCount"] == 2600

            # F03: Play/Pause via button and API
            page.evaluate("window.__STAGE__.seek(1.0); window.__STAGE__.setPlaying(true)")
            c0 = page.evaluate("window.__STAGE__.getState().clock")
            page.wait_for_timeout(350)
            c1 = page.evaluate("window.__STAGE__.getState().clock")
            page.evaluate("document.getElementById('btn-play').click()")
            page.wait_for_timeout(60)
            cp0 = page.evaluate("window.__STAGE__.getState().clock")
            page.wait_for_timeout(250)
            cp1 = page.evaluate("window.__STAGE__.getState().clock")
            results["F03"] = (c1 > c0 + 0.1) and (abs(cp1 - cp0) < 0.02)

            # F04: speed 2x and 0.5x
            page.evaluate("window.__STAGE__.seek(0); window.__STAGE__.setSpeed(2); window.__STAGE__.setPlaying(true)")
            page.wait_for_timeout(120)
            c20 = page.evaluate("window.__STAGE__.getState().clock")
            t20 = time.monotonic()
            page.wait_for_timeout(1000)
            c21 = page.evaluate("window.__STAGE__.getState().clock")
            dt2 = time.monotonic() - t20
            adv2 = (c21 - c20) / max(dt2, 0.001)

            page.evaluate("window.__STAGE__.seek(0); window.__STAGE__.setSpeed(0.5); window.__STAGE__.setPlaying(true)")
            page.wait_for_timeout(120)
            c50 = page.evaluate("window.__STAGE__.getState().clock")
            t50 = time.monotonic()
            page.wait_for_timeout(1000)
            c51 = page.evaluate("window.__STAGE__.getState().clock")
            dt05 = time.monotonic() - t50
            adv05 = (c51 - c50) / max(dt05, 0.001)
            notes["speed_adv_per_sec"] = {"2x": round(adv2, 3), "0.5x": round(adv05, 3)}
            results["F04"] = (1.5 <= adv2 <= 2.5) and (0.35 <= adv05 <= 0.65)
            page.evaluate("window.__STAGE__.setSpeed(1); window.__STAGE__.setPlaying(false)")

            # F05: scrub input updates time and readout
            page.evaluate("""() => {
                const el = document.getElementById('timeline-scrub');
                el.value = '8.40';
                el.dispatchEvent(new Event('input', {bubbles: true}));
                el.dispatchEvent(new Event('change', {bubbles: true}));
            }""")
            page.wait_for_timeout(100)
            s_scrub = page.evaluate("window.__STAGE__.getState()")
            t_readout = page.inner_text("#time-current")
            results["F05"] = abs(s_scrub["clock"] - 8.4) < 0.05 and "08.4" in t_readout

            # F06: click keyframe marker #kf-4
            page.evaluate("document.getElementById('kf-4').click()")
            page.wait_for_timeout(100)
            s_kf4 = page.evaluate("window.__STAGE__.getState()")
            results["F06"] = abs(s_kf4["clock"] - 11.2) < 0.05 and s_kf4["weights"]["glyph"] > 0.8

            # F07: four form override buttons
            override_results = []
            for form_name in ["helix", "torus", "glyph", "supernova"]:
                page.evaluate(f"window.__STAGE__.setForm('{form_name}')")
                page.locator(f'.form-btn[data-target-form="{form_name}"]').dispatch_event('click', timeout=10000)
                page.wait_for_timeout(150)
                st = page.evaluate("window.__STAGE__.getState()")
                active_btn = page.locator(f'.form-btn[data-target-form="{form_name}"].active').count()
                override_results.append(st["form"] == form_name and st["weights"][form_name] > 0.95 and active_btn == 1)
            notes["override_results"] = override_results
            results["F07"] = all(override_results)

            # Reset and test F08 sliders
            page.evaluate("window.__STAGE__.reset()")
            page.evaluate("""() => {
                const setS = (id, v) => { const e = document.getElementById(id); e.value = String(v); e.dispatchEvent(new Event('input', {bubbles:true})); };
                setS('slider-link', 96);
                setS('slider-glow', 1.25);
                setS('slider-size', 2.8);
                setS('slider-radius', 210);
            }""")
            page.wait_for_timeout(80)
            s_sl = page.evaluate("window.__STAGE__.getState()")
            results["F08"] = (
                s_sl["linkDistance"] == 96 and abs(s_sl["bloom"] - 1.25) < 0.02
                and abs(s_sl["particleSize"] - 2.8) < 0.01 and s_sl["pointerRadius"] == 210
            )

            # F09: Links toggle
            page.evaluate("window.__STAGE__.setPlaying(false); window.__STAGE__.seek(0)")
            page.evaluate("const e=document.getElementById('toggle-links'); e.checked=false; e.dispatchEvent(new Event('change',{bubbles:true}))")
            page.evaluate("window.__STAGE__.seek(0)")
            s_l_off = page.evaluate("window.__STAGE__.getState()")
            page.evaluate("const e=document.getElementById('toggle-links'); e.checked=true; e.dispatchEvent(new Event('change',{bubbles:true}))")
            page.evaluate("window.__STAGE__.seek(0)")
            s_l_on = page.evaluate("window.__STAGE__.getState()")
            results["F09"] = (
                (s_l_off["links"] is False and (s_l_off["activeLinks"] == 0))
                and (s_l_on["links"] is True)
            )

            # F10: pointer field repulsion + Attract polarity toggle
            page.evaluate("window.__STAGE__.reset(); window.__STAGE__.setPlaying(false); window.__STAGE__.seek(11.2)")
            before_ptr = page.evaluate("Array.from(window.__ENGINE__.screenPoints.slice(0, 400))")
            # Move mouse to canvas center (cx ~ 0.56*1280=716, cy ~ 352)
            page.mouse.move(700, 340)
            page.mouse.move(716, 352, steps=8)
            page.wait_for_timeout(500)
            after_ptr = page.evaluate("Array.from(window.__ENGINE__.screenPoints.slice(0, 400))")
            max_shift = max(
                ((after_ptr[i] - before_ptr[i]) ** 2 + (after_ptr[i + 1] - before_ptr[i + 1]) ** 2) ** 0.5
                for i in range(0, 400, 2)
            )
            page.evaluate("document.querySelector('[data-pointer=\"attract\"]').click()")
            pm = page.evaluate("window.__STAGE__.getState().pointerMode")
            page.mouse.move(0, 0)
            page.evaluate("document.querySelector('[data-pointer=\"repel\"]').click()")
            notes["max_pointer_shift"] = round(max_shift, 2)
            results["F10"] = max_shift > 4.0 and pm == "attract"

            # F11: Auto Cam Rig
            page.evaluate("window.__STAGE__.reset(); window.__STAGE__.seek(0)")
            z0 = page.evaluate("window.__STAGE__.getState().zoom")
            page.evaluate("window.__STAGE__.seek(4.0)")
            z1 = page.evaluate("window.__STAGE__.getState().zoom")
            page.evaluate("const e=document.getElementById('toggle-cam'); e.checked=false; e.dispatchEvent(new Event('change',{bubbles:true}))")
            page.evaluate("window.__STAGE__.seek(4.0)")
            cam_off = page.evaluate("window.__STAGE__.getState()")
            page.evaluate("const e=document.getElementById('toggle-cam'); e.checked=true; e.dispatchEvent(new Event('change',{bubbles:true}))")
            results["F11"] = (0.88 <= z0 <= 1.18 and 0.88 <= z1 <= 1.18 and abs(z1 - z0) > 0.01
                              and abs(cam_off["zoom"] - 1.0) < 1e-3 and abs(cam_off["rotation"]) < 1e-3)

            # F12: Keyboard shortcuts Space, R, 1-4, ArrowRight
            page.evaluate("window.__STAGE__.reset()")
            page.evaluate("window.__STAGE__.setPlaying(true)")
            page.locator("body").click(position={"x": 640, "y": 70})
            page.keyboard.press("Space")
            kb_playing = page.evaluate("window.__STAGE__.getState().playing")
            page.keyboard.press("3")
            page.wait_for_timeout(1300)
            kb_form = page.evaluate("window.__STAGE__.getState().form")
            page.evaluate("window.__STAGE__.seek(2.0)")
            page.keyboard.press("ArrowRight")
            page.wait_for_timeout(80)
            kb_clock = page.evaluate("window.__STAGE__.getState().clock")
            page.keyboard.press("r")
            page.wait_for_timeout(80)
            kb_reset = page.evaluate("window.__STAGE__.getState().clock")
            results["F12"] = (kb_playing is False and kb_form == "glyph"
                              and abs(kb_clock - 2.5) < 0.06 and kb_reset < 0.1)

            # F13: Pulse button triggers shockwave rings
            page.evaluate("window.__STAGE__.reset()")
            page.evaluate("document.getElementById('btn-pulse').click()")
            page.evaluate("window.__ENGINE__ && window.__ENGINE__.render(0)")
            s_pulse = page.evaluate("window.__STAGE__.getState()")
            results["F13"] = s_pulse["rings"] >= 2

            # Q01: timeline weights
            q1_w0 = page.evaluate("window.__STAGE__.seek(0) || window.__STAGE__.getState().weights")
            q1_w56 = page.evaluate("window.__STAGE__.seek(5.6) || window.__STAGE__.getState().weights")
            q1_w112 = page.evaluate("window.__STAGE__.seek(11.2) || window.__STAGE__.getState().weights")
            results["Q01"] = (
                q1_w0["helix"] > 0.99 and q1_w56["torus"] > 0.9 and q1_w112["glyph"] > 0.85
            )

            # Q02: stagger variance across particles at mid-morph
            stagger_stats = page.evaluate("""() => {
                const e = window.__ENGINE__;
                if (!e || typeof e.particleWeights !== 'function') return {variance: 0};
                const vals = [];
                for (let i = 0; i < 2600; i += 4) {
                    const w = e.particleWeights(i, 0.8, true);
                    vals.push(w.helix);
                }
                const mean = vals.reduce((a,b)=>a+b,0)/vals.length;
                const variance = vals.reduce((a,b)=>a+(b-mean)**2,0)/vals.length;
                return {variance, mean};
            }""")
            notes["stagger_stats"] = stagger_stats
            results["Q02"] = stagger_stats["variance"] > 0.015

            # Q03: determinism of seek(t)
            page.mouse.move(0, 0)
            det = page.evaluate("""() => {
                const s = window.__STAGE__;
                const e = window.__ENGINE__;
                s.seek(7.3);
                const a = Array.from(e.screenPoints.slice(0, 300));
                s.seek(2.1);
                s.seek(7.3);
                const b = Array.from(e.screenPoints.slice(0, 300));
                let maxDiff = 0;
                for (let i = 0; i < a.length; i++) maxDiff = Math.max(maxDiff, Math.abs(a[i] - b[i]));
                return maxDiff;
            }""")
            notes["determinism_max_diff"] = det
            results["Q03"] = det < 0.01

            # Q04: bloom keyframe interpolation
            b0 = page.evaluate("window.__STAGE__.seek(0) || window.__STAGE__.getState().bloom")
            b138 = page.evaluate("window.__STAGE__.seek(13.8) || window.__STAGE__.getState().bloom")
            notes["bloom_keyframes"] = {"t0": b0, "t13_8": b138}
            results["Q04"] = (0.68 <= b0 <= 0.75) and (1.15 <= b138 <= 1.22)

            # Q05: reset restores defaults
            page.evaluate("window.__STAGE__.setForm('supernova')")
            page.evaluate("window.__STAGE__.setSetting('linkDistance', 110)")
            page.evaluate("window.__STAGE__.seek(6.4)")
            page.evaluate("window.__STAGE__.reset()")
            s_rst = page.evaluate("window.__STAGE__.getState()")
            results["Q05"] = (
                s_rst["clock"] < 0.05 and s_rst["form"] == "helix"
                and s_rst["linkDistance"] == 58 and s_rst["particleSize"] == 1.6
            )

            # Q07: external network requests (collected over whole run so far)
            results["Q07"] = len(external_requests) == 0

            # Q06: reduced-motion context check
            rm_ctx = browser.new_context(viewport={"width": 1280, "height": 800}, reduced_motion="reduce")
            rm_page = rm_ctx.new_page()
            rm_errs = []
            rm_page.on("pageerror", lambda e: rm_errs.append(str(e)))
            rm_page.goto(f"{base_url}/", wait_until="networkidle")
            rm_page.wait_for_timeout(500)
            rm_state = rm_page.evaluate("window.__STAGE__.getState()")
            rm_badge_vis = rm_page.locator("#reduced-motion-badge").is_visible()
            results["Q06"] = (rm_state["playing"] is False and rm_badge_vis and len(rm_errs) == 0)
            rm_ctx.close()

            # Screenshots (fresh evidence of this run)
            if evidence_dir is not None:
                evidence_dir.mkdir(parents=True, exist_ok=True)
                page.evaluate("window.__STAGE__.reset(); window.__STAGE__.setPlaying(true)")
                page.wait_for_timeout(450)
                page.evaluate("window.__STAGE__.setPlaying(false); window.__STAGE__.seek(1.4)")
                page.wait_for_timeout(150)
                page.screenshot(path=str(evidence_dir / "01_stage_helix_overview_1280x800.png"))

                page.evaluate("window.__STAGE__.seek(5.6)")
                page.wait_for_timeout(150)
                page.screenshot(path=str(evidence_dir / "02_torus_fold_keyframe_1280x800.png"))

                page.evaluate("window.__STAGE__.seek(11.2)")
                page.mouse.move(680, 350)
                page.wait_for_timeout(300)
                page.screenshot(path=str(evidence_dir / "03_glyph_reveal_pointer_field_1280x800.png"))
                page.mouse.move(0, 0)

                page.locator('.form-btn[data-target-form="supernova"]').dispatch_event('click')
                page.locator('[data-theme="solar"]').dispatch_event('click')
                page.locator("#btn-pulse").dispatch_event('click')
                page.wait_for_timeout(600)
                page.locator("#btn-pulse").dispatch_event('click')
                page.wait_for_timeout(90)
                page.screenshot(path=str(evidence_dir / "04_supernova_solar_pulse_override_1280x800.png"))

                page.evaluate("document.querySelector('[data-theme=\"neon\"]').click()")
                page.evaluate("window.__STAGE__.reset(); window.__STAGE__.setPlaying(false); window.__STAGE__.seek(13.8)")
                page.wait_for_timeout(200)
                page.screenshot(path=str(evidence_dir / "05_supernova_keyframe_timeline_1280x800.png"))

            # Q08: console / page errors (evaluated last)
            results["Q08"] = len(console_errors) == 0 and len(page_errors) == 0
            notes["console_errors"] = console_errors
            notes["page_errors"] = page_errors
            notes["external_requests"] = external_requests

            # Also render a report screen and screenshot if evidence dir is used (6th optional)
            browser.close()
    finally:
        httpd.shutdown()

    # Map to rubric order and ensure every criterion evaluated
    ordered = []
    all_pass = True
    for c in criteria:
        cid = c["id"]
        val = bool(results.get(cid, False))
        if not val:
            all_pass = False
        ordered.append({**c, "pass": val})

    score = sum(1 for x in ordered if x["pass"])
    total = len(ordered)
    report = {
        "score": score,
        "total": total,
        "pass_rate": round(score / total, 4),
        "all_true": all_pass,
        "criteria": ordered,
        "notes": notes,
    }

    if write_log and evidence_dir is not None:
        evidence_dir.mkdir(parents=True, exist_ok=True)
        lines = [
            "==============================================================",
            " ClawHunt #14372 — B1 Visual Coding (动效复刻 #05360) CLEAN VERIFY",
            f" Generated at: {time.strftime('%Y-%m-%d %H:%M:%S')}",
            f" Target dir  : {target_dir}",
            " Browser     : Playwright Chromium (headless), viewport 1280x800",
            " Local server: Python http.server (ephemeral 127.0.0.1 port, offline)",
            "==============================================================",
        ]
        for item in ordered:
            lines.append(f"[{'TRUE' if item['pass'] else 'FALSE'}] {item['id']} ({item['category']}) — {item['description']}")
        lines += [
            "--------------------------------------------------------------",
            f"RUBRIC SCORE       : {score} / {total} ({report['pass_rate'] * 100:.1f}%)",
            f"ALL RUBRIC TRUE    : {all_pass}",
            f"CONSOLE ERRORS     : {len(console_errors)} {console_errors if console_errors else ''}",
            f"PAGE ERRORS        : {len(page_errors)} {page_errors if page_errors else ''}",
            f"EXTERNAL REQUESTS  : {len(external_requests)} {external_requests if external_requests else ''}",
            f"KEY METRICS        : stagger_variance={notes.get('stagger_stats', {}).get('variance'):.5f}, "
            f"determinism_max_diff={notes.get('determinism_max_diff')}, "
            f"glyph_aspect_ratio={notes.get('glyph_px', {}).get('ratio', 0):.2f}, "
            f"pointer_max_shift_px={notes.get('max_pointer_shift')}",
            f"VERDICT            : {'PASS — PACKAGE VERIFIED CLEANLY' if (all_pass and not console_errors and not page_errors) else 'FAIL'}",
            "==============================================================",
        ]
        (evidence_dir / "clean_verify.log").write_text("\n".join(lines) + "\n", encoding="utf-8")
        (evidence_dir / "rubric_report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    return report


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--target-dir", type=Path, default=ROOT / "02_reference_solution")
    ap.add_argument("--evidence-dir", type=Path, default=ROOT / "evidence")
    ap.add_argument("--no-screenshots", action="store_true")
    ap.add_argument("--no-log", action="store_true")
    args = ap.parse_args()
    ev = None if args.no_screenshots else args.evidence_dir
    rep = run_scoring(args.target_dir.resolve(), ev, write_log=not args.no_log)
    for c in rep["criteria"]:
        print(f"{'True' if c['pass'] else 'False':5s}  {c['id']}  {c['description']}")
    print(f"\nTOTAL: {rep['score']}/{rep['total']}  ALL_TRUE={rep['all_true']}")
    raise SystemExit(0 if rep["all_true"] else 1)


if __name__ == "__main__":
    main()
