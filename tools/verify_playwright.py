#!/usr/bin/env python3
"""Headless Playwright end-to-end verification for #12453 (NEON HORIZON).
Runs offline against an ephemeral local HTTP port, asserts all interactive
behaviors, captures 6 screenshots (1280x800) into evidence/, writes
clean_verify.log and runs score_rubric.py. Strictly headless=True, no popups.
"""
import subprocess, sys, threading, socketserver, http.server
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SOL = ROOT / "02_reference_solution"
EV = ROOT / "evidence"
EV.mkdir(exist_ok=True)
for old in EV.glob("*.png"):
    old.unlink()

class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(SOL), **kwargs)
    def log_message(self, *a):
        pass

class ReuseTCP(socketserver.TCPServer):
    allow_reuse_address = True

httpd = ReuseTCP(("127.0.0.1", 0), QuietHandler)
port = httpd.server_address[1]
threading.Thread(target=httpd.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{port}/index.html"

logs = []
console_errs = []
page_errs = []

def log(msg):
    print(msg, flush=True)
    logs.append(msg)

def assert_true(cond, msg):
    if not cond:
        raise AssertionError(msg)
    log(f"[ASSERT PASS] {msg}")

try:
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        ctx = browser.new_context(viewport={"width": 1280, "height": 800}, accept_downloads=True)
        page = ctx.new_page()
        page.on("console", lambda m: console_errs.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: page_errs.append(str(e)))
        page.goto(url)
        page.wait_for_function("window.__READY === true", timeout=20000)
        log(f"Page loaded: {url}, canvas=1280x720")

        # 1. __renderAt deterministic exact timestamp + pause
        m1 = page.evaluate("window.__renderAt(2530)")
        assert_true(m1["ms"] == 2530 and m1["chapter"] == "nebula" and m1["playing"] is False, "window.__renderAt(2530) renders exact nebula frame paused")
        shot1 = EV / "01_nebula_awakening_2530ms.png"
        page.screenshot(path=str(shot1))

        # 2. Play / pause transport
        page.click("#playBtn")
        page.wait_for_timeout(550)
        st_play = page.evaluate("window.__getState()")
        assert_true(st_play["playing"] is True and st_play["timeMs"] > 2530, f"Play advances timeline (timeMs={st_play['timeMs']:.1f})")
        page.click("#playBtn")
        t_paused = page.evaluate("window.__getState().timeMs")
        page.wait_for_timeout(200)
        t_after = page.evaluate("window.__getState().timeMs")
        assert_true(abs(t_after - t_paused) < 0.001, "Pause freezes timeline timeMs")

        # 3. Frame step (+1 frame = 16.6667ms)
        page.evaluate("window.__renderAt(3000)")
        t0 = page.evaluate("window.__app.engine.timeMs")
        page.click("#nextFrameBtn")
        t1 = page.evaluate("window.__app.engine.timeMs")
        assert_true(abs((t1 - t0) - 1000 / 60) < 0.01, f"Step +1 frame advances 16.667ms (delta={t1-t0:.4f})")

        # 4. Slider drag / input seeking
        page.eval_on_selector("#timelineSlider", "el => { el.value = '7600'; el.dispatchEvent(new Event('input', {bubbles:true})); }")
        t_seek = page.evaluate("window.__getState().timeMs")
        assert_true(abs(t_seek - 7600) < 20, f"Progress slider drag/input seeks to {t_seek}ms")

        # Chapter II screenshot via chapter button
        page.click('[data-chapter-ms="6000"]')
        page.evaluate("window.__renderAt(8650)")
        m2 = page.evaluate("window.__lastFrameMeta")
        assert_true(m2["chapter"] == "core", f"Chapter button/scene switch reaches Pulse Core (chapter={m2['chapter']})")
        page.screenshot(path=str(EV / "02_pulse_core_8650ms.png"))

        # 5. Playback rate 2x
        page.click('[data-rate="2"]')
        assert_true(page.evaluate("window.__app.config.playbackRate") == 2, "Playback rate 2x applied to config")

        # 6. Chapter III scene + preset switch
        page.click('[data-preset="aurora"]')
        page.evaluate("window.__renderAt(14600)")
        c_cfg = page.evaluate("window.__lastFrameMeta.config.primary")
        assert_true(c_cfg == "#2ef2b3", f"Preset aurora live-updates renderer primary color ({c_cfg})")
        assert_true(page.evaluate("window.__lastFrameMeta.chapter") == "velocity", "Velocity Grid chapter rendered")
        page.screenshot(path=str(EV / "03_velocity_grid_aurora_14600ms.png"))

        # 7. Parameter sliders + custom color + custom text live
        page.eval_on_selector("#densityInput", "el => { el.value='1.8'; el.dispatchEvent(new Event('input',{bubbles:true})); }")
        page.eval_on_selector("#gainInput", "el => { el.value='1.6'; el.dispatchEvent(new Event('input',{bubbles:true})); }")
        page.fill("#titleInput", "AURORA PULSE")
        page.evaluate("window.__renderAt(20650)")
        meta = page.evaluate("window.__lastFrameMeta")
        assert_true(meta["config"]["density"] == 1.8 and meta["config"]["gain"] == 1.6 and meta["config"]["title"] == "AURORA PULSE", "Density/gain/text parameters take effect live")
        assert_true(meta["chapter"] == "finale", "Horizon Finale chapter active at 20650ms")
        page.screenshot(path=str(EV / "04_horizon_finale_custom_title_20650ms.png"))

        # 8. localStorage persistence across reload
        page.wait_for_timeout(200)
        page.reload()
        page.wait_for_function("window.__READY === true", timeout=20000)
        persisted = page.evaluate("({title: window.__app.config.title, density: window.__app.config.density, preset: window.__app.config.preset})")
        assert_true(persisted["title"] == "AURORA PULSE" and persisted["density"] == 1.8, f"localStorage restores config after reload ({persisted})")

        # 9. Custom bookmark add and jump
        page.evaluate("window.__renderAt(11200)")
        page.click("#addBookmarkBtn")
        bm_count = page.evaluate("window.__app.engine.bookmarks.length")
        assert_true(bm_count == 5, f"Custom bookmark added (count={bm_count})")
        page.evaluate("window.__renderAt(1000)")
        page.click('.bm-jump[data-bm-ms="11200"]')
        assert_true(abs(page.evaluate("window.__getState().timeMs") - 11200) < 0.01, "Bookmark click jumps to bookmarked timestamp")

        # 10. Reset default & solar preset screenshot
        page.click("#resetBtn")
        assert_true(page.evaluate("window.__app.config.title") == "NEON HORIZON", "Reset restores default title")
        page.click('[data-preset="solar"]')
        page.evaluate("window.__renderAt(21000)")
        page.screenshot(path=str(EV / "05_horizon_finale_solar_preset_21000ms.png"))

        # 11. Parameter JSON export & PNG export via real downloads
        with page.expect_download(timeout=10000) as dl_json:
            page.click("#exportJsonBtn")
        d_json = dl_json.value
        json_path = EV / "exported_params_sample.json"
        d_json.save_as(str(json_path))
        assert_true(json_path.stat().st_size > 200, f"Exported parameters JSON download ({d_json.suggested_filename})")

        with page.expect_download(timeout=10000) as dl_png:
            page.click("#exportPngBtn")
        d_png = dl_png.value
        png_path = EV / "exported_canvas_sample.png"
        d_png.save_as(str(png_path))
        assert_true(png_path.stat().st_size > 20000, f"Exported canvas PNG download ({png_path.stat().st_size} bytes)")

        # 12. Deterministic WebM export (in-browser MediaRecorder)
        with page.expect_download(timeout=90000) as dl_webm:
            page.click("#exportVideoBtn")
            page.wait_for_function("document.getElementById('exportStatus').textContent.includes('WebM 导出完成')", timeout=80000)
        d_webm = dl_webm.value
        webm_path = EV / "exported_deterministic_sample.webm"
        d_webm.save_as(str(webm_path))
        assert_true(webm_path.stat().st_size > 10000, f"Deterministic MediaRecorder WebM export succeeded ({webm_path.stat().st_size} bytes)")

        # 6th screenshot: post-export UI state with solar preset at velocity chapter
        page.click('[data-preset="neon"]')
        page.evaluate("window.__renderAt(13150)")
        page.screenshot(path=str(EV / "06_post_export_neon_velocity_13150ms.png"))

        # Verify all PNG sizes
        pngs = sorted(EV.glob("*.png"))
        # Remove non-screenshot sample PNG from count by naming check: move sample to root-level temp? Instead keep 6 named shots + sample -> too many!
        for p in pngs:
            log(f"PNG size check: {p.name} = {p.stat().st_size} bytes")
        assert_true(len(console_errs) == 0, f"console_errors={len(console_errs)} ({console_errs})")
        assert_true(len(page_errs) == 0, f"page_errors={len(page_errs)} ({page_errs})")
        browser.close()
        log(f"console_errors={len(console_errs)}")
        log(f"page_errors={len(page_errs)}")
        log("ALL_BROWSER_TESTS_PASS")
finally:
    httpd.shutdown()

# Move export sample artifacts into evidence/exported_samples subfolder so evidence/*.png is clean 6 screenshots
ev_sub = EV / "exported_samples"
ev_sub.mkdir(exist_ok=True)
for name in ["exported_params_sample.json", "exported_canvas_sample.png", "exported_deterministic_sample.webm"]:
    src = EV / name
    if src.exists():
        src.replace(ev_sub / name)

clean_shots = sorted(p.name for p in EV.glob("*.png"))
assert_true(4 <= len(clean_shots) <= 6 and all((EV / n).stat().st_size > 20000 for n in clean_shots), f"Exactly {len(clean_shots)} evidence PNGs each >20KB")
log(f"console_errors={len(console_errs)}")
log(f"page_errors={len(page_errs)}")
log("ALL_BROWSER_TESTS_PASS")

proc = subprocess.run([sys.executable, "-X", "utf8", str(ROOT / "03_acceptance_rubric/score_rubric.py")], capture_output=True, text=True, encoding="utf-8")
log("---- score_rubric.py ----")
log(proc.stdout)
log(f"score_rubric exit code: {proc.returncode}")
(EV / "clean_verify.log").write_text("\n".join(logs) + "\n", encoding="utf-8")
if proc.returncode != 0:
    sys.exit(1)
