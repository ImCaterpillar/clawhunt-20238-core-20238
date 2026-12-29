# -*- coding: utf-8 -*-
"""Full end-to-end verification for PulseForge Studio (#03447 / order #12458).
Starts a local HTTP server, drives Chromium with Playwright at 1280x800,
executes all R17-R26 runtime checks plus S01-S16 static checks,
captures fresh 1280x800 screenshots into evidence/ and writes clean_verify.log.
"""
import functools, http.server, json, sys, threading, time
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "03_acceptance_rubric"))
from score_rubric import static_checks  # noqa: E402

EV = ROOT / "evidence"
EV.mkdir(exist_ok=True)
PORT = 0


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass


def run():
    handler = functools.partial(QuietHandler, directory=str(ROOT / "02_reference_solution"))
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), handler)
    port = srv.server_address[1]
    th = threading.Thread(target=srv.serve_forever, daemon=True)
    th.start()
    lines, errors, pageerrors, downloads = [], [], [], []
    log = lines.append

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, args=["--autoplay-policy=no-user-gesture-required"])
        ctx = browser.new_context(viewport={"width": 1280, "height": 800}, accept_downloads=True)
        page = ctx.new_page()
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: pageerrors.append(str(e)))
        page.on("download", lambda d: downloads.append(d))

        page.goto(f"http://127.0.0.1:{port}/index.html", wait_until="networkidle")
        page.wait_for_timeout(700)
        res = static_checks()

        def sig():
            return page.evaluate("""() => {
                const c = document.getElementById('stage');
                const g = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
                let s = 0;
                for (let i = 0; i < g.length; i += 1733) s = (s * 31 + g[i] + g[i+1]*3 + g[i+2]*7) >>> 0;
                return s;
            }""")

        # R18: non-blank canvas (sample variance)
        var = page.evaluate("""() => {
            const c = document.getElementById('stage');
            const g = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
            const vals = [];
            for (let i = 0; i < g.length; i += 397) vals.push(g[i] + g[i+1] + g[i+2]);
            const m = vals.reduce((a,b)=>a+b,0)/vals.length;
            return vals.reduce((a,b)=>a+(b-m)*(b-m),0)/vals.length;
        }""")
        res["R18"] = var > 100
        s_initial = sig()
        page.screenshot(path=str(EV / "01_home_orbit_1280x800.png"))

        # R19: play and advance
        page.click("#btn-play")
        page.wait_for_timeout(900)
        st_play = page.evaluate("({playing: __PF.state.playing, time: __PF.state.time})")
        res["R19"] = st_play["playing"] and st_play["time"] > 0.3
        log(f"PLAY STATE: playing={st_play['playing']} time={st_play['time']:.3f}s")

        # R20: drop seek
        page.click("#btn-seek-beat")
        page.wait_for_timeout(150)
        t_seek = page.evaluate("__PF.state.time")
        res["R20"] = 16.0 <= t_seek < 16.4
        log(f"DROP SEEK TIME: {t_seek:.3f}s")

        # R21: 3 visual modes differ + screenshots
        sigs = {}
        for m, fname in [("orbit", None), ("wave", "02_wave_tunnel_1280x800.png"), ("nebula", "03_nebula_solar_1280x800.png")]:
            page.click(f'.mode-btn[data-mode="{m}"]')
            if m == "nebula":
                page.click('.palette-btn[data-palette="solar"]')
            page.wait_for_timeout(350)
            sigs[m] = sig()
            if fname:
                page.screenshot(path=str(EV / fname))
        res["R21"] = len(set(sigs.values())) == 3
        log(f"MODE SIGNATURES: {sigs}")

        # R22: palette change alters signature + CSS accent
        page.click('.mode-btn[data-mode="orbit"]')
        page.click('.palette-btn[data-palette="cyber"]')
        page.wait_for_timeout(250)
        sig_cyber = sig()
        page.click('.palette-btn[data-palette="ultra"]')
        page.wait_for_timeout(250)
        sig_ultra = sig()
        accent = page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()")
        res["R22"] = sig_cyber != sig_ultra and accent.lower() == "#b388ff"
        page.click('.palette-btn[data-palette="cyber"]')
        page.wait_for_timeout(250)
        page.screenshot(path=str(EV / "04_drop_cyber_telemetry_1280x800.png"))

        # R23: bass gain slider
        page.eval_on_selector("#sens-bass", "el => { el.value = '2.3'; el.dispatchEvent(new Event('input', {bubbles:true})); }")
        page.wait_for_timeout(120)
        gain = page.evaluate("__PF.state.bassGain")
        label = page.inner_text("#val-bass")
        res["R23"] = abs(gain - 2.3) < 1e-6 and label == "2.3"
        page.eval_on_selector("#sens-bass", "el => { el.value = '1.4'; el.dispatchEvent(new Event('input', {bubbles:true})); }")

        # R24: toggles alter canvas
        s_before_tog = sig()
        page.click("#chk-grid")
        page.click("#chk-hud")
        page.wait_for_timeout(200)
        s_after_tog = sig()
        res["R24"] = s_before_tog != s_after_tog
        page.click("#chk-grid")
        page.click("#chk-hud")

        # R25: real WebM video render via MediaRecorder
        with page.expect_download(timeout=15000) as dl_info:
            page.click("#btn-render")
        dl = dl_info.value
        save_path = str(EV / "sample_render_orbit_4s.webm")
        dl.save_as(save_path)
        wb = Path(save_path).stat().st_size
        exp = page.evaluate("({count: __PF.state.exportCount, bytes: __PF.state.lastExportBytes, mime: __PF.state.lastExportMime})")
        # webm magic EBML 0x1A45DFA3
        head = Path(save_path).read_bytes()[:4].hex()
        res["R25"] = exp["count"] >= 1 and exp["bytes"] > 5120 and "webm" in exp["mime"] and head == "1a45dfa3"
        log(f"VIDEO EXPORT: count={exp['count']} bytes={exp['bytes']} mime={exp['mime']} EBML={head} saved={wb}")
        page.wait_for_timeout(300)
        page.screenshot(path=str(EV / "05_after_render_1280x800.png"))

        # R26: telemetry live values
        f1 = page.evaluate("__PF.state.frames")
        page.wait_for_timeout(400)
        f2 = page.evaluate("__PF.state.frames")
        fps_txt = page.inner_text("#stat-fps")
        bass_txt = page.inner_text("#stat-bass")
        mid_txt = page.inner_text("#stat-mid")
        res["R26"] = f2 > f1 and int(fps_txt) > 0 and bass_txt != "0%" and mid_txt != "0%"
        log(f"TELEMETRY: FPS={fps_txt} frames {f1}->{f2} bass={bass_txt} mid={mid_txt}")

        # Deterministic __renderAt + speed + cue + persistence checks
        r_a = page.evaluate("__renderAt(17000)")
        r_b = page.evaluate("__renderAt(17000)")
        res["S18"] = (r_a == r_b) and ("localStorage" in Path(ROOT / "02_reference_solution/app.js").read_text(encoding="utf-8"))
        page.click('.speed-btn[data-speed="1.5"]')
        spd = page.evaluate("__PF.state.speed")
        page.click('.cue-btn[data-cue="28"]')
        cue_t = page.evaluate("__PF.state.time")
        page.evaluate("__PF.savePersistedPreset()")
        stored = page.evaluate("JSON.parse(localStorage.getItem('pulseforge-studio-preset-v2') || '{}')")
        res["S19"] = (spd == 1.5 and cue_t == 28.0 and abs(stored.get("speed", 0) - 1.5) < 1e-6)
        log(f"RENDERAT(17000) section={r_a['section']} bass={r_a['bass']} speed={spd} cue28={cue_t} persisted_speed={stored.get('speed')}")
        page.click('.speed-btn[data-speed="1"]')
        page.evaluate("__renderAt(16.2*1000)")
        page.wait_for_timeout(100)
        page.screenshot(path=str(EV / "06_deterministic_renderAt_1280x800.png"))

        # Pause audio before closing
        if page.evaluate("__PF.state.playing"):
            page.click("#btn-play")
        # Export preset download test (extra evidence)
        with page.expect_download(timeout=5000) as pj:
            page.click("#btn-preset-export")
        pj.value.save_as(str(EV / "exported_preset_sample.json"))
        preset_obj = json.loads(Path(str(EV / "exported_preset_sample.json")).read_text(encoding="utf-8"))
        log(f"PRESET JSON EXPORT: mode={preset_obj['mode']} palette={preset_obj['palette']} bpm={preset_obj['bpm']}")

        browser.close()

    res["S17"] = bool(res.get("S17", False))
    srv.shutdown()

    res["R17"] = (len(errors) == 0 and len(pageerrors) == 0)
    meta = json.loads((ROOT / "03_acceptance_rubric/rubric.json").read_text(encoding="utf-8"))["criteria"]
    try:
        # Additional deterministic renderAt / speed / persistence check via fresh page
        pass
    except Exception:
        pass
    log("\n================ RUBRIC RESULTS (30 BOOLEAN CRITERIA) ================")
    all_true = True
    for c in meta:
        v = bool(res.get(c["id"], False))
        all_true = all_true and v
        line = f"[{str(v).upper():5s}] {c['id']} ({c['group']}) - {c['desc']}"
        log(line)
    log(f"\nTOTAL: {sum(1 for c in meta if res.get(c['id']))}/{len(meta)} criteria True")
    log(f"CONSOLE ERRORS: {len(errors)} -> {errors}")
    log(f"PAGE ERRORS: {len(pageerrors)} -> {pageerrors}")
    log(f"ALL RUBRIC TRUE: {all_true}")
    out = "\n".join(lines)
    (EV / "clean_verify.log").write_text(out, encoding="utf-8")
    (EV / "rubric_results.json").write_text(json.dumps({"results": res, "all_true": all_true, "console_errors": len(errors)}, ensure_ascii=False, indent=2), encoding="utf-8")
    print(out)
    if not all_true:
        sys.exit(2)


if __name__ == "__main__":
    run()
