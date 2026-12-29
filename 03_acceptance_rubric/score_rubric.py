"""Automated rubric scorer with real Playwright (headless=True) interaction and evidence capture.
Works from repo root OR from 03_acceptance_rubric directory:
  python -X utf8 03_acceptance_rubric/score_rubric.py
  python -X utf8 score_rubric.py
"""
import http.server
import json
import socketserver
import subprocess
import sys
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SOL = ROOT / "02_reference_solution"
EVID = ROOT / "evidence"
EVID.mkdir(exist_ok=True)
RUBRIC = json.loads((ROOT / "03_acceptance_rubric" / "rubric.json").read_text(encoding="utf-8"))
CREATE_NO_WINDOW = 0x08000000 if sys.platform.startswith("win") else 0


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(SOL), **kwargs)

    def log_message(self, *args):
        pass


class ThreadingHTTPServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def main():
    srv = ThreadingHTTPServer(("127.0.0.1", 0), QuietHandler)
    port = srv.server_address[1]
    th = threading.Thread(target=srv.serve_forever, daemon=True)
    th.start()
    base_url = f"http://127.0.0.1:{port}"

    results = {}
    details = []
    console_errors = []
    page_errors = []
    external_reqs = []

    def record(cid, ok, note=""):
        results[cid] = bool(ok)
        details.append(f"{cid}: {'True' if ok else 'False'}" + (f" | {note}" if note else ""))

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            context = browser.new_context(
                viewport={"width": 1280, "height": 800},
                device_scale_factor=1,
                accept_downloads=True,
            )
            page = context.new_page()
            page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: page_errors.append(str(e)))
            page.on("request", lambda r: external_reqs.append(r.url) if not r.url.startswith(base_url) and not r.url.startswith("data:") and not r.url.startswith("blob:") else None)

            page.goto(f"{base_url}/", wait_until="networkidle")
            page.wait_for_function("window.__SCENE_READY__ === true", timeout=8000)
            page.wait_for_timeout(2600)  # let intro ink draw finish

            # Visual checks
            vb = page.evaluate("() => { const s=document.querySelector('svg#scene-svg'); const r=s.getBoundingClientRect(); return {vb:s.getAttribute('viewBox'), w:r.width, h:r.height}; }")
            record("V01", vb["vb"] == "0 0 1280 800" and vb["w"] > 800 and vb["h"] > 450, str(vb))
            ink_count = page.evaluate("() => document.querySelectorAll('#ink-layer path').length")
            multi = page.evaluate("() => Array.from(document.querySelectorAll('#ink-layer path')).filter(p => (p.getAttribute('d')||'').split(' L').length >= 3 || (p.getAttribute('d')||'').includes('C')).length")
            record("V02", ink_count >= 60 and multi >= 60, f"ink={ink_count} multi={multi}")
            filters = page.evaluate("() => ({rough: !!document.querySelector('#pencil-rough feDisplacementMap'), wash: !!document.querySelector('#watercolor feDisplacementMap')})")
            record("V03", filters["rough"] and filters["wash"])
            wash_n = page.evaluate("() => document.querySelectorAll('.wash-blob').length")
            record("V04", wash_n >= 14, f"wash={wash_n}")
            record("V05", page.evaluate("() => !!document.querySelector('#grain-overlay')"))
            subjects = page.evaluate("""() => ({
                kettle: !!document.querySelector('#kettle-actor'),
                cat: !!document.querySelector('#cat-actor'),
                book: !!document.querySelector('#flutter-page'),
                lamp: !!document.querySelector('#lamp-bulb'),
                shelf: document.querySelectorAll('[data-part="bookshelf"]').length >= 8,
                plant: document.querySelectorAll('[data-part="plant-pot"]').length >= 1,
                win: !!document.querySelector('#window-frame')
            })""")
            record("V06", all(subjects.values()), str(subjects))
            steam_ok = page.evaluate("() => { const s=[...document.querySelectorAll('.steam-curl')]; return s.length>=3 && s.every(x=>x.getAttribute('fill')==='none'); }")
            record("V07", steam_ok)
            bg_fill = page.evaluate("() => document.querySelector('#paper-bg').getAttribute('fill')")
            record("V08", bg_fill.lower() == "#f6efe2", bg_fill)
            layout_ok = page.evaluate("() => { const p=document.querySelector('.panel').getBoundingClientRect(); const s=document.querySelector('.stage').getBoundingClientRect(); return p.left < s.left && document.documentElement.scrollWidth <= 1280; }")
            record("V09", layout_ok)
            record("V10", page.evaluate("() => document.querySelectorAll('#act-list li').length===4 && document.querySelector('#act-list li').classList.contains('active')"))

            # Screenshot 1: Day overview (initial full draw)
            page.screenshot(path=str(EVID / "01_overview_day.png"))

            # Quantitative animation & pause
            f0 = page.evaluate("() => window.__HEARTHLIGHT__.state.frame")
            page.wait_for_timeout(1200)
            f1 = page.evaluate("() => window.__HEARTHLIGHT__.state.frame")
            sp0 = page.evaluate("() => document.querySelector('.steam-curl').getAttribute('transform')")
            page.wait_for_timeout(600)
            sp1 = page.evaluate("() => document.querySelector('.steam-curl').getAttribute('transform')")

            page.click("#btn-play")
            fp0 = page.evaluate("() => window.__HEARTHLIGHT__.state.frame")
            page.wait_for_timeout(400)
            fp1 = page.evaluate("() => window.__HEARTHLIGHT__.state.frame")
            paused_ok = page.evaluate("() => window.__HEARTHLIGHT__.state.playing===false && document.getElementById('btn-play').textContent==='继续动画' && document.body.dataset.playing==='false'")
            record("F01", paused_ok and fp0 == fp1)
            # Resume via real Space key press (even with button focused)
            page.keyboard.press("Space")
            page.wait_for_timeout(250)
            record("F02", page.evaluate("() => window.__HEARTHLIGHT__.state.playing===true"))
            record("Q03", (f1 - f0) > 10 and fp0 == fp1, f"delta_play={f1-f0}, paused_eq={fp0==fp1}")
            record("Q04", sp0 != sp1, f"{sp0} -> {sp1}")

            # Speed
            page.eval_on_selector("#speed-range", "el => { el.value='2'; el.dispatchEvent(new Event('input',{bubbles:true})); }")
            record("F03", page.evaluate("() => window.__HEARTHLIGHT__.state.speed===2 && document.getElementById('speed-out').textContent.startsWith('2')"))

            # Replay ink draw
            page.click("#btn-replay")
            page.wait_for_timeout(120)
            off_mid = page.evaluate("() => Number(document.querySelector('#ink-layer path').style.strokeDashoffset)")
            page.wait_for_timeout(2400)
            off_end = page.evaluate("() => Number(document.querySelector('#ink-layer path').style.strokeDashoffset)")
            record("F04", off_mid > 0 and off_end == 0, f"mid={off_mid} end={off_end}")

            # Night + rain
            page.click("#btn-theme")
            page.click("#btn-rain")
            page.wait_for_timeout(500)
            night_ok = page.evaluate("() => document.body.dataset.theme==='night' && document.querySelector('#paper-bg').getAttribute('fill')==='#2b2432' && document.querySelector('#ink-layer').getAttribute('stroke')==='#f3e6cf'")
            record("F05", night_ok)
            rain_vis = page.evaluate("() => document.querySelector('#rain-layer').style.display !== 'none' && document.querySelectorAll('#rain-layer line').length >= 50")
            r_t0 = page.evaluate("() => document.querySelector('#rain-layer line').getAttribute('transform')")
            page.wait_for_timeout(300)
            r_t1 = page.evaluate("() => document.querySelector('#rain-layer line').getAttribute('transform')")
            record("F06", rain_vis and r_t0 != r_t1)
            page.screenshot(path=str(EVID / "02_night_rain.png"))

            # Layer toggles
            page.uncheck("#layer-ink")
            ink_hidden = page.evaluate("() => document.querySelector('#ink-layer').style.display==='none'")
            page.screenshot(path=str(EVID / "03_layers_ink_off.png"))
            page.check("#layer-ink")
            ink_back = page.evaluate("() => document.querySelector('#ink-layer').style.display!=='none'")
            record("F07", ink_hidden and ink_back)
            page.uncheck("#layer-wash")
            record("F08", page.evaluate("() => document.querySelector('#wash-layer').style.display==='none'"))
            page.check("#layer-wash")

            # Act 4 click
            page.click("#act-list li[data-act='3']")
            page.wait_for_timeout(150)
            record("F09", page.evaluate("() => document.querySelector('#act-list li.active').dataset.act==='3' && window.__HEARTHLIGHT__.state.rain===true"))

            # Back to day, act 2, purr interactions
            page.click("#btn-theme")
            page.click("#btn-rain")
            page.click("#act-list li[data-act='1']")
            for _ in range(3):
                page.locator("#cat-actor").first.click(force=True, position={"x": 20, "y": 20})
                page.wait_for_timeout(120)
            purr = page.evaluate("() => document.getElementById('metric-purr').textContent")
            badge_vis = page.evaluate("() => !document.getElementById('cat-badge').hidden")
            record("F10", badge_vis and int(purr) >= 3, f"purr={purr}")
            record("Q05", purr == "3", f"metric-purr={purr}")
            page.screenshot(path=str(EVID / "04_cat_purr.png"))

            # Persistence, reset, keyboard shortcuts, timeline bar & SVG export
            page.eval_on_selector("#speed-range", "el => { el.value='1.5'; el.dispatchEvent(new Event('input',{bubbles:true})); }")
            page.evaluate("() => window.__HEARTHLIGHT__.savePrefs()")
            saved_raw = page.evaluate("() => localStorage.getItem(window.__HEARTHLIGHT__.STORAGE_KEY)")
            page.reload(wait_until="networkidle")
            page.wait_for_function("window.__SCENE_READY__ === true", timeout=8000)
            page.wait_for_timeout(300)
            restored = page.evaluate("() => window.__HEARTHLIGHT__.state.speed === 1.5 && document.getElementById('speed-range').value === '1.5'")
            record("F11", bool(saved_raw and "1.5" in saved_raw) and restored, f"saved={bool(saved_raw)} restored={restored}")

            page.click("#btn-reset")
            page.wait_for_timeout(100)
            reset_ok = page.evaluate("() => window.__HEARTHLIGHT__.state.speed === 1 && document.body.dataset.theme === 'day' && window.__HEARTHLIGHT__.layerState.ink === true")
            page.evaluate("() => document.activeElement && document.activeElement.blur()")
            page.keyboard.press("Digit2")
            page.wait_for_timeout(100)
            kbd_ok = page.evaluate("() => window.__HEARTHLIGHT__.state.manualAct === 1")
            page.keyboard.press("KeyR")
            page.wait_for_timeout(80)
            kbd_r = page.evaluate("() => window.__HEARTHLIGHT__.state.introDrawn === false")
            record("F12", reset_ok and kbd_ok and kbd_r, f"reset={reset_ok} kbd={kbd_ok} keyR={kbd_r}")

            page.wait_for_timeout(300)
            bar_w = page.evaluate("() => parseFloat(document.getElementById('timeline-bar').style.width || '0')")
            exp_ok = page.evaluate("() => window.__HEARTHLIGHT__.exportSceneSvg()")
            record("V11", bar_w >= 0 and exp_ok and page.locator("#timeline-bar").count() == 1, f"bar={bar_w} export={exp_ok}")

            dirs_ok = all((ROOT / d).is_dir() for d in ["01_task_and_materials", "02_reference_solution", "03_acceptance_rubric", "04_source_and_license"])
            lic_p = ROOT / "04_source_and_license" / "LICENSE"
            lic_ok = lic_p.is_file() and "MIT License" in lic_p.read_text(encoding="utf-8") and (ROOT / "scenario_identity.json").is_file()
            record("Q07", dirs_ok and lic_ok)

            # Uniqueness & network & console
            uniq = subprocess.run(
                [sys.executable, "-X", "utf8", str(ROOT / "verify_uniqueness.py")],
                capture_output=True, text=True, encoding="utf-8", errors="replace",
                creationflags=CREATE_NO_WINDOW,
            )
            record("Q06", uniq.returncode == 0, uniq.stdout.strip() or uniq.stderr.strip())
            record("Q01", len(console_errors) == 0 and len(page_errors) == 0, f"console={len(console_errors)} pageerror={len(page_errors)}")
            record("Q02", len(external_reqs) == 0, f"external={external_reqs}")

            # Screenshot 5: rubric report summary rendered in a clean overlay card
            passed_now = sum(1 for v in results.values() if v)
            total_now = len(RUBRIC["criteria"])
            overlay_html = f"""<div id='rubric-proof' style='position:fixed;inset:24px;z-index:9999;background:#fffaf0;border:2px solid #3e2b22;border-radius:16px;padding:22px 28px;font-family:system-ui;color:#3e2b22;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.35)'>
            <h2 style='margin:0 0 6px'>炉边绘本馆 · 自动验收 Rubric 复验报告（真实浏览器）</h2>
            <p style='margin:0 0 12px;font-size:14px'>已通过 {passed_now} / {total_now} · Console Errors: {len(console_errors)} · Page Errors: {len(page_errors)} · 外部请求: {len(external_reqs)}</p>
            <div style='display:grid;grid-template-columns:1fr 1fr;gap:4px 18px;font-size:12px;font-family:monospace'>
            {''.join(f"<div style='color:{'#256b45' if results.get(c['id']) else '#b91c1c'}'>{c['id']} {'TRUE' if results.get(c['id']) else 'FALSE'} — {c['desc'][:30]}…</div>" for c in RUBRIC['criteria'])}
            </div></div>"""
            page.evaluate("(html) => document.body.insertAdjacentHTML('beforeend', html)", overlay_html)
            page.screenshot(path=str(EVID / "05_rubric_report.png"))
            browser.close()
    finally:
        srv.shutdown()
        srv.server_close()

    all_pass = len(results) == len(RUBRIC["criteria"]) and all(results.values())
    report = {
        "problem_id": 11849,
        "scenario": RUBRIC["scenario"],
        "total": len(RUBRIC["criteria"]),
        "passed": sum(1 for v in results.values() if v),
        "all_pass": all_pass,
        "console_errors": console_errors,
        "page_errors": page_errors,
        "external_requests": external_reqs,
        "results": results,
        "details": details,
    }
    (EVID / "rubric_report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")

    header = [
        "=== ClawHunt #11849 / #02838 Clean Verification Log ===",
        f"Scenario: {RUBRIC['scenario']}",
        f"Rubric passed: {report['passed']}/{report['total']}",
        f"Console errors: {len(console_errors)} | Page errors: {len(page_errors)} | External requests: {len(external_reqs)}",
    ]
    log_lines = header + details + [f"ALL_RUBRIC_TRUE={all_pass}", f"CONSOLE_ZERO_ERRORS={len(console_errors)==0 and len(page_errors)==0}"]
    (EVID / "clean_verify.log").write_text("\n".join(log_lines) + "\n", encoding="utf-8")
    print("\n".join(log_lines))
    sys.exit(0 if all_pass and not console_errors and not page_errors else 1)


if __name__ == "__main__":
    main()
