#!/usr/bin/env python3
"""
Fast automated B1 rubric scorer for Order #14372 (AURELIA / KINETIC STAGE 05360).

Usage:
  python 03_acceptance_rubric/score_rubric.py
  python 03_acceptance_rubric/score_rubric.py --target-dir <candidate_solution_dir> --no-screenshots

Evaluates all 29 boolean criteria from rubric.json using real Playwright Chromium
interactions at 1280x800, batches DOM/canvas reads inside single page.evaluate calls,
avoids Playwright actionability polling (which stalls on heavy canvas rAF loops),
and closes HTTP server threads deterministically so the process always exits cleanly.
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


class FastHTTPServer(http.server.ThreadingHTTPServer):
    daemon_threads = True
    block_on_close = False


def run_scoring(target_dir: Path, evidence_dir: Path | None = None, write_log: bool = True) -> dict:
    rubric = json.loads((RUBRIC_DIR / "rubric.json").read_text(encoding="utf-8"))
    criteria = rubric["criteria"]
    results = {}
    console_errors = []
    page_errors = []
    external_requests = []
    notes = {}

    handler = functools.partial(QuietHandler, directory=str(target_dir))
    httpd = FastHTTPServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    base_url = f"http://127.0.0.1:{port}"
    server_thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    server_thread.start()

    browser = None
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

            page.goto(f"{base_url}/", wait_until="domcontentloaded", timeout=20000)
            page.wait_for_function("window.__STAGE_READY__ === true", timeout=15000)
            page.evaluate("window.__STAGE__.setPlaying(false)")

            # Batch 1: F01 API, V01 bg/size, V03 HUD, V05 console, V06 timeline, V07 layout
            b1 = page.evaluate("""() => {
                const s = window.__STAGE__;
                const apiOk = !!s && ['seek','setPlaying','setForm','getState','triggerPulse','reset'].every(k => typeof s[k] === 'function');
                const bodyBg = getComputedStyle(document.body).backgroundColor;
                const appBg = getComputedStyle(document.querySelector('.app') || document.body).backgroundColor;
                const c = document.getElementById('stage-canvas');
                const r = c.getBoundingClientRect();
                const hud = document.querySelector('.hud-top-left').innerText.toUpperCase();
                const hudIds = ['#metric-fps','#metric-particles','#metric-links','#metric-clock'].every(x => document.querySelector(x));
                const cs = document.getElementById('stage-console');
                const csVis = !!(cs && cs.getBoundingClientRect().width > 0);
                const formBtns = document.querySelectorAll('.form-btn').length;
                const ranges = document.querySelectorAll("#stage-console input[type='range']").length;
                const checks = document.querySelectorAll("#stage-console input[type='checkbox']").length;
                const mk = document.querySelectorAll('#kf-markers .kf-marker').length;
                const lbl = document.querySelectorAll('#kf-markers .lbl').length;
                const tb = document.querySelector('.timeline-bar');
                const tbVis = !!(tb && tb.getBoundingClientRect().height > 0);
                const de = document.documentElement;
                const el = document.elementFromPoint(window.innerWidth * 0.56, window.innerHeight * 0.44);
                return {apiOk, bodyBg, appBg, w: r.width, h: r.height, hud, hudIds,
                        csVis, formBtns, ranges, checks, mk, lbl, tbVis,
                        sw: de.scrollWidth, cw: de.clientWidth, sh: de.scrollHeight, ch: de.clientHeight,
                        centerTag: el && el.id};
            }""")
            results["F01"] = bool(b1["apiOk"])
            results["V01"] = ((b1["bodyBg"] == "rgb(7, 8, 13)" or b1["appBg"] == "rgb(7, 8, 13)")
                              and abs(b1["w"] - 1280) < 2 and abs(b1["h"] - 800) < 2)
            results["V03"] = "AURELIA" in b1["hud"] and bool(b1["hudIds"])
            results["V05"] = bool(b1["csVis"] and b1["formBtns"] >= 4 and b1["ranges"] >= 4 and b1["checks"] >= 2)
            results["V06"] = bool(b1["mk"] == 6 and b1["lbl"] == 6 and b1["tbVis"])
            results["V07"] = (b1["sw"] <= b1["cw"] and b1["sh"] <= b1["ch"] and b1["centerTag"] == "stage-canvas")

            # Batch 2: seek(0) pixels V02 + F02 defaults
            b2 = page.evaluate("""() => {
                window.__STAGE__.setPlaying(false);
                window.__STAGE__.reset();
                window.__STAGE__.seek(0);
                const st = window.__STAGE__.getState();
                const c = document.getElementById('stage-canvas');
                const ctx = c.getContext('2d');
                const data = ctx.getImageData(0, 0, c.width, c.height).data;
                let colored = 0;
                for (let y = 0; y < c.height; y += 2) {
                    for (let x = 0; x < c.width; x += 2) {
                        const idx = (y * c.width + x) * 4;
                        if (data[idx+2] > 100 || data[idx+1] > 120) colored++;
                    }
                }
                return {duration: st.duration, particleCount: st.particleCount, colored};
            }""")
            results["V02"] = b2["colored"] > 3750
            results["F02"] = abs(b2["duration"] - 16.0) < 1e-6 and b2["particleCount"] == 2600
            notes["pixel_colored_t0"] = b2["colored"]

            # V04 badge at 4 keyframe times (single evaluate)
            results["V04"] = bool(page.evaluate("""() => {
                const cases = [[0.0,'HELIX'],[5.6,'TORUS'],[11.2,'GLYPH'],[13.8,'SUPERNOVA']];
                return cases.every(([t, exp]) => {
                    window.__STAGE__.seek(t);
                    const txt = document.getElementById('current-form-name').textContent.trim().toUpperCase();
                    return txt === exp && window.__STAGE__.getState().form.toUpperCase() === exp;
                });
            }"""))

            # V08 glyph aspect ratio (single evaluate, subsample step 3 for speed)
            glyph_px = page.evaluate("""() => {
                window.__STAGE__.seek(11.2);
                const c = document.getElementById('stage-canvas');
                const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
                let minX = c.width, maxX = 0, minY = c.height, maxY = 0, cnt = 0;
                for (let y = 80; y < c.height - 140; y += 3) {
                    for (let x = 280; x < c.width - 20; x += 3) {
                        const idx = (y * c.width + x) * 4;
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
            results["V08"] = glyph_px["cnt"] > 150 and glyph_px["ratio"] > 3.2

            # F03 Play/Pause real wall clock
            page.evaluate("window.__STAGE__.seek(1.0); window.__STAGE__.setPlaying(true)")
            c0 = page.evaluate("window.__STAGE__.getState().clock")
            page.wait_for_timeout(350)
            c1 = page.evaluate("window.__STAGE__.getState().clock")
            page.evaluate("document.getElementById('btn-play').click()")
            cp0 = page.evaluate("window.__STAGE__.getState().clock")
            page.wait_for_timeout(200)
            cp1 = page.evaluate("window.__STAGE__.getState().clock")
            results["F03"] = (c1 > c0 + 0.1) and (abs(cp1 - cp0) < 0.03)

            # F04 speed 2x and 0.5x (0.55s real walk each -> rate ratio check)
            adv = {}
            for sp in (2, 0.5):
                page.evaluate(f"window.__STAGE__.setPlaying(false); window.__STAGE__.seek(0); window.__STAGE__.setSpeed({sp}); window.__STAGE__.setPlaying(true)")
                t0 = time.monotonic()
                cA = page.evaluate("window.__STAGE__.getState().clock")
                page.wait_for_timeout(550)
                cB = page.evaluate("window.__STAGE__.getState().clock")
                adv[sp] = (cB - cA) / max(time.monotonic() - t0, 0.001)
            page.evaluate("window.__STAGE__.setSpeed(1); window.__STAGE__.setPlaying(false)")
            notes["speed_adv_per_sec"] = {str(k): round(v, 3) for k, v in adv.items()}
            results["F04"] = (1.5 <= adv[2] <= 2.5) and (0.35 <= adv[0.5] <= 0.65)

            # Batch F05..F11, F13, Q01, Q04, Q05
            f_batch = page.evaluate("""() => {
                const out = {};
                const el = document.getElementById('timeline-scrub');
                el.value = '8.40';
                el.dispatchEvent(new Event('input', {bubbles: true}));
                el.dispatchEvent(new Event('change', {bubbles: true}));
                const sScrub = window.__STAGE__.getState();
                out.f05 = Math.abs(sScrub.clock - 8.4) < 0.05 && document.getElementById('time-current').textContent.includes('08.4');

                document.getElementById('kf-4').dispatchEvent(new MouseEvent('click', {bubbles:true}));
                const sKf = window.__STAGE__.getState();
                out.f06 = Math.abs(sKf.clock - 11.2) < 0.05 && sKf.weights.glyph > 0.8;

                out.f07 = ['helix','torus','glyph','supernova'].every(f => {
                    document.querySelector(`.form-btn[data-target-form="${f}"]`).dispatchEvent(new MouseEvent('click', {bubbles:true}));
                    const st = window.__STAGE__.getState();
                    return st.form === f && st.weights[f] > 0.95 && document.querySelectorAll(`.form-btn[data-target-form="${f}"].active`).length === 1;
                });

                window.__STAGE__.reset();
                const setS = (id, v) => { const e = document.getElementById(id); e.value = String(v); e.dispatchEvent(new Event('input', {bubbles:true})); };
                setS('slider-link', 96); setS('slider-glow', 1.25); setS('slider-size', 2.8); setS('slider-radius', 210);
                const sl = window.__STAGE__.getState();
                out.f08 = sl.linkDistance === 96 && Math.abs(sl.bloom - 1.25) < 0.02 && Math.abs(sl.particleSize - 2.8) < 0.01 && sl.pointerRadius === 210;

                window.__STAGE__.setPlaying(false); window.__STAGE__.seek(0);
                const tl = document.getElementById('toggle-links');
                tl.checked = false; tl.dispatchEvent(new Event('change', {bubbles:true}));
                const off = window.__STAGE__.getState();
                tl.checked = true; tl.dispatchEvent(new Event('change', {bubbles:true}));
                const on = window.__STAGE__.getState();
                out.f09 = off.links === false && off.activeLinks === 0 && on.links === true;

                window.__STAGE__.reset(); window.__STAGE__.seek(0);
                const z0 = window.__STAGE__.getState().zoom;
                window.__STAGE__.seek(4.0);
                const z1 = window.__STAGE__.getState().zoom;
                const tc = document.getElementById('toggle-cam');
                tc.checked = false; tc.dispatchEvent(new Event('change', {bubbles:true}));
                const camOff = window.__STAGE__.getState();
                tc.checked = true; tc.dispatchEvent(new Event('change', {bubbles:true}));
                out.f11 = z0 >= 0.88 && z0 <= 1.18 && z1 >= 0.88 && z1 <= 1.18 && Math.abs(z1-z0) > 0.01
                          && Math.abs(camOff.zoom - 1.0) < 1e-3 && Math.abs(camOff.rotation) < 1e-3;

                window.__STAGE__.reset();
                document.getElementById('btn-pulse').dispatchEvent(new MouseEvent('click', {bubbles:true}));
                window.__ENGINE__.render(0);
                out.f13 = window.__STAGE__.getState().rings >= 2;

                window.__STAGE__.seek(0); const w0 = window.__STAGE__.getState().weights;
                window.__STAGE__.seek(5.6); const w56 = window.__STAGE__.getState().weights;
                window.__STAGE__.seek(11.2); const w112 = window.__STAGE__.getState().weights;
                out.q01 = w0.helix > 0.99 && w56.torus > 0.9 && w112.glyph > 0.85;

                window.__STAGE__.seek(0); const b0 = window.__STAGE__.getState().bloom;
                window.__STAGE__.seek(13.8); const b138 = window.__STAGE__.getState().bloom;
                out.q04 = b0 >= 0.68 && b0 <= 0.75 && b138 >= 1.15 && b138 <= 1.22;

                window.__STAGE__.setForm('supernova');
                window.__STAGE__.setSetting('linkDistance', 110);
                window.__STAGE__.seek(6.4);
                window.__STAGE__.reset();
                const rs = window.__STAGE__.getState();
                out.q05 = rs.clock < 0.05 && rs.form === 'helix' && rs.linkDistance === 58 && rs.particleSize === 1.6;
                return out;
            }""")
            for k in ("f05", "f06", "f07", "f08", "f09", "f11", "f13", "q01", "q04", "q05"):
                results[k.upper()] = bool(f_batch[k])

            # F10 pointer repulsion + attract toggle
            page.evaluate("window.__STAGE__.reset(); window.__STAGE__.setPlaying(false); window.__STAGE__.seek(11.2)")
            before_ptr = page.evaluate("Array.from(window.__ENGINE__.screenPoints.slice(0, 400))")
            page.evaluate("""() => {
                const c = document.getElementById('stage-canvas');
                c.dispatchEvent(new PointerEvent('pointermove', {clientX: 716, clientY: 352, bubbles: true}));
                window.__ENGINE__.render(0);
            }""")
            after_ptr = page.evaluate("Array.from(window.__ENGINE__.screenPoints.slice(0, 400))")
            max_shift = max(
                ((after_ptr[i] - before_ptr[i]) ** 2 + (after_ptr[i + 1] - before_ptr[i + 1]) ** 2) ** 0.5
                for i in range(0, 400, 2)
            )
            pm = page.evaluate("""() => {
                document.querySelector('[data-pointer="attract"]').dispatchEvent(new MouseEvent('click', {bubbles:true}));
                const m = window.__STAGE__.getState().pointerMode;
                window.__ENGINE__.pointer.active = false;
                document.querySelector('[data-pointer="repel"]').dispatchEvent(new MouseEvent('click', {bubbles:true}));
                return m;
            }""")
            notes["max_pointer_shift"] = round(max_shift, 2)
            results["F10"] = max_shift > 4.0 and pm == "attract"

            # F12 keyboard shortcuts via real keyboard events
            page.evaluate("window.__STAGE__.reset(); window.__STAGE__.setPlaying(true); if(document.activeElement) document.activeElement.blur()")
            page.keyboard.press("Space")
            kb_playing = page.evaluate("window.__STAGE__.getState().playing")
            page.keyboard.press("3")
            kb_form = page.evaluate("""() => {
                window.__ENGINE__.overrideBlend = 1;
                return window.__STAGE__.getState().form;
            }""")
            page.evaluate("window.__STAGE__.seek(2.0)")
            page.keyboard.press("ArrowRight")
            kb_clock = page.evaluate("window.__STAGE__.getState().clock")
            page.keyboard.press("r")
            kb_reset = page.evaluate("window.__STAGE__.getState().clock")
            results["F12"] = (kb_playing is False and kb_form == "glyph"
                              and abs(kb_clock - 2.5) < 0.06 and kb_reset < 0.1)

            # Q02 stagger variance across particles at helix->torus sweep midpoint t=3.77s
            stagger_stats = page.evaluate("""() => {
                const e = window.__ENGINE__;
                const vals = [];
                for (let i = 0; i < 2600; i += 4) vals.push(e.particleWeights(i, 3.77, true).helix);
                const mean = vals.reduce((a,b)=>a+b,0)/vals.length;
                const variance = vals.reduce((a,b)=>a+(b-mean)**2,0)/vals.length;
                return {variance, mean};
            }""")
            notes["stagger_stats"] = stagger_stats
            results["Q02"] = stagger_stats["variance"] > 0.015

            # Q03 determinism of seek(t)
            det = page.evaluate("""() => {
                const s = window.__STAGE__, e = window.__ENGINE__;
                s.seek(7.3);
                const a = Array.from(e.screenPoints.slice(0, 200));
                s.seek(2.1); s.seek(7.3);
                const b = Array.from(e.screenPoints.slice(0, 200));
                let maxDiff = 0;
                for (let i = 0; i < a.length; i++) maxDiff = Math.max(maxDiff, Math.abs(a[i] - b[i]));
                return maxDiff;
            }""")
            notes["determinism_max_diff"] = det
            results["Q03"] = det < 0.01

            # Q06 reduced-motion context
            rm_ctx = browser.new_context(viewport={"width": 1280, "height": 800}, reduced_motion="reduce")
            try:
                rm_page = rm_ctx.new_page()
                rm_errs = []
                rm_page.on("pageerror", lambda e: rm_errs.append(str(e)))
                rm_page.goto(f"{base_url}/", wait_until="domcontentloaded")
                rm_page.wait_for_function("window.__STAGE_READY__ === true", timeout=15000)
                rm_state = rm_page.evaluate("""() => {
                    return {playing: window.__STAGE__.getState().playing,
                            badge: getComputedStyle(document.getElementById('reduced-motion-badge')).display !== 'none'};
                }""")
                results["Q06"] = (rm_state["playing"] is False and rm_state["badge"] and len(rm_errs) == 0)
            finally:
                rm_ctx.close()

            # Fresh evidence screenshots (5 x 1280x800)
            if evidence_dir is not None:
                evidence_dir.mkdir(parents=True, exist_ok=True)
                shots = [
                    ("01_stage_helix_overview_1280x800.png", "window.__STAGE__.reset(); window.__STAGE__.setPlaying(false); window.__STAGE__.seek(1.4)"),
                    ("02_torus_fold_keyframe_1280x800.png", "window.__STAGE__.seek(5.6)"),
                    ("03_glyph_reveal_pointer_field_1280x800.png", "window.__STAGE__.seek(11.2); const c=document.getElementById('stage-canvas'); c.dispatchEvent(new PointerEvent('pointermove',{clientX:680,clientY:350,bubbles:true})); window.__ENGINE__.render(0)"),
                    ("04_supernova_solar_pulse_override_1280x800.png", "document.querySelector('.form-btn[data-target-form=\"supernova\"]').click(); document.querySelector('[data-theme=\"solar\"]').click(); document.getElementById('btn-pulse').click()"),
                    ("05_supernova_keyframe_timeline_1280x800.png", "document.querySelector('[data-theme=\"neon\"]').click(); window.__STAGE__.reset(); window.__STAGE__.setPlaying(false); window.__STAGE__.seek(13.8)"),
                ]
                for fname, js in shots:
                    page.evaluate(js)
                    page.screenshot(path=str(evidence_dir / fname))

            results["Q07"] = len(external_requests) == 0
            results["Q08"] = len(console_errors) == 0 and len(page_errors) == 0
            notes["console_errors"] = console_errors
            notes["page_errors"] = page_errors
            notes["external_requests"] = external_requests

            browser.close()
            browser = None
    finally:
        if browser is not None:
            try:
                browser.close()
            except Exception:
                pass
        httpd.shutdown()
        httpd.server_close()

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
            " ClawHunt #14372 - B1 Visual Coding CLEAN VERIFY",
            f" Generated at: {time.strftime('%Y-%m-%d %H:%M:%S')}",
            f" Target dir  : {target_dir}",
            " Browser     : Playwright Chromium (headless), viewport 1280x800",
            " Local server: Python http.server (ephemeral 127.0.0.1 port, offline)",
            "==============================================================",
        ]
        for item in ordered:
            lines.append(f"[{'TRUE' if item['pass'] else 'FALSE'}] {item['id']} ({item['category']}) - {item['description']}")
        lines += [
            "--------------------------------------------------------------",
            f"RUBRIC SCORE       : {score} / {total} ({report['pass_rate'] * 100:.1f}%)",
            f"ALL RUBRIC TRUE    : {all_pass}",
            f"CONSOLE ERRORS     : {len(console_errors)} {console_errors if console_errors else ''}",
            f"PAGE ERRORS        : {len(page_errors)} {page_errors if page_errors else ''}",
            f"EXTERNAL REQUESTS  : {len(external_requests)} {external_requests if external_requests else ''}",
            f"KEY METRICS        : stagger_variance={notes.get('stagger_stats', {}).get('variance', 0):.5f}, "
            f"determinism_max_diff={notes.get('determinism_max_diff')}, "
            f"glyph_aspect_ratio={notes.get('glyph_px', {}).get('ratio', 0):.2f}, "
            f"pointer_max_shift_px={notes.get('max_pointer_shift')}",
            f"VERDICT            : {'PASS - PACKAGE VERIFIED CLEANLY' if (all_pass and not console_errors and not page_errors) else 'FAIL'}",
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
    t0 = time.monotonic()
    rep = run_scoring(args.target_dir.resolve(), ev, write_log=not args.no_log)
    dt = time.monotonic() - t0
    for c in rep["criteria"]:
        print(f"{'True' if c['pass'] else 'False':5s}  {c['id']}  {c['description']}")
    print(f"\nTOTAL: {rep['score']}/{rep['total']}  ALL_TRUE={rep['all_true']}  ELAPSED={dt:.2f}s", flush=True)
    raise SystemExit(0 if rep["all_true"] else 1)


if __name__ == "__main__":
    main()
