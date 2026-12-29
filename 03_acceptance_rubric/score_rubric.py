# -*- coding: utf-8 -*-
"""Automated B1 acceptance scorer for PulseForge Studio (problem #12454).
Runs static checks + headless Playwright interaction & quantitative checks.
Exit code 0 iff all criteria are True.
"""
import json
import os
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOL = ROOT / "02_reference_solution"


def run_static(results):
    dirs_ok = all((ROOT / d).is_dir() for d in [
        "01_task_and_materials", "02_reference_solution",
        "03_acceptance_rubric", "04_source_and_license"])
    results["STR01"] = dirs_ok
    try:
        ident = json.loads((ROOT / "scenario_identity.json").read_text(encoding="utf-8"))
        results["STR02"] = ident.get("problem_id") == 12454 and "音乐可视化" in ident.get("scene", "")
    except Exception:
        results["STR02"] = False
    try:
        brief = (ROOT / "01_task_and_materials" / "brief.md").read_text(encoding="utf-8")
        results["STR03"] = len(brief) > 1500 and "Round 1" in brief and "Round 2" in brief
    except Exception:
        results["STR03"] = False
    html = (SOL / "index.html").read_text(encoding="utf-8")
    css = (SOL / "styles.css").read_text(encoding="utf-8")
    results["STR04"] = ("cdn." not in html and "https://" not in html and "http://" not in html.replace("http://127.0.0.1", "")
                        and "@import" not in css and "url(http" not in css)
    lic = (ROOT / "04_source_and_license" / "PROVENANCE_AND_LICENSE.md").read_text(encoding="utf-8")
    results["LIC01"] = "训练" in lic and "改写" in lic and "MIT" in lic


def run_browser(results):
    from playwright.sync_api import sync_playwright

    port = 8976
    proc = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"],
                            cwd=str(SOL), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    console_errors, page_errors = [], []
    try:
        time.sleep(1.2)
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True, args=["--autoplay-policy=no-user-gesture-required"])
            page = browser.new_page(viewport={"width": 1280, "height": 800})
            page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: page_errors.append(str(e)))
            page.goto(f"http://127.0.0.1:{port}/", wait_until="networkidle")
            page.wait_for_timeout(500)

            # VIS01: 3-column layout visible
            bb_l = page.locator(".left-panel").bounding_box()
            bb_s = page.locator(".stage").bounding_box()
            bb_r = page.locator(".right-panel").bounding_box()
            results["VIS01"] = bool(bb_l and bb_s and bb_r and bb_l["x"] < bb_s["x"] < bb_r["x"] and bb_l["width"] > 180)

            # VIS04, VIS05
            results["VIS04"] = page.locator(".track-item").count() >= 4 and "active" in (page.locator(".track-item").first.get_attribute("class") or "")
            results["VIS05"] = "Neon Horizon" in page.locator("#stage-title").inner_text() and "118" in page.locator("#stage-sub").inner_text()

            # FUN01, FUN02
            page.click("#btn-play")
            page.wait_for_timeout(1300)
            results["FUN01"] = page.evaluate("window.__PULSEFORGE__.engine.playing") is True and "❚" in page.locator("#btn-play").inner_text()
            pos = page.evaluate("window.__PULSEFORGE__.engine.position")
            tlabel = page.locator("#time-label").inner_text()
            results["FUN02"] = pos > 0.5 and not tlabel.startswith("00:00 / 00:32")

            # QUA01..03 audio data
            qua = page.evaluate("""() => {
                const s = window.__PULSEFORGE__.engine.smoothData;
                let nz = 0; for (let i=1;i<s.length;i++) if (s[i] > 0.02) nz++;
                return { nz, bass: parseInt(document.getElementById('val-bass').textContent), mid: parseInt(document.getElementById('val-mid').textContent), treble: parseInt(document.getElementById('val-treble').textContent), dom: parseInt(document.getElementById('dom-freq').textContent), peak: parseFloat(document.getElementById('stat-peak').textContent) };
            }""")
            results["QUA01"] = qua["nz"] >= 50
            results["QUA02"] = max(qua["bass"], qua["mid"], qua["treble"]) > 5
            results["QUA03"] = qua["dom"] > 20 and qua["peak"] > -60

            # VIS02 canvas non-blank
            colors = page.evaluate("""() => {
                const c = document.getElementById('viz-canvas');
                const ctx = c.getContext('2d');
                const d = ctx.getImageData(0, 0, c.width, c.height).data;
                const set = new Set();
                for (let i=0; i<d.length; i+=160) set.add(`${d[i]},${d[i+1]},${d[i+2]}`);
                return set.size;
            }""")
            results["VIS02"] = colors > 30

            # QUA04 canvas size
            cbox = page.locator("#viz-canvas").bounding_box()
            results["QUA04"] = cbox["width"] >= 500 and cbox["height"] >= 350

            # FUN03 pause via space
            page.keyboard.press("Space")
            page.wait_for_timeout(150)
            p1 = page.evaluate("window.__PULSEFORGE__.engine.position")
            page.wait_for_timeout(250)
            p2 = page.evaluate("window.__PULSEFORGE__.engine.position")
            results["FUN03"] = page.evaluate("window.__PULSEFORGE__.engine.playing") is False and abs(p2 - p1) < 0.01

            # FUN04 switch track
            page.click('.track-item[data-track="aurora"]')
            results["FUN04"] = "Crystal Aurora" in page.locator("#stage-title").inner_text() and "active" in page.locator('.track-item[data-track="aurora"]').get_attribute("class")

            # FUN05 modes
            modes_ok = True
            for m, label in [("bars", "频谱矩阵"), ("wave", "流光波形"), ("particles", "粒子星云"), ("radial", "径向脉冲")]:
                page.click(f'#mode-tabs button[data-mode="{m}"]')
                vm = page.evaluate("window.__PULSEFORGE__.viz.mode")
                badge = page.locator("#mode-badge").inner_text()
                if vm != m or label not in badge:
                    modes_ok = False
            results["FUN05"] = modes_ok

            # FUN06 palettes + VIS03
            pal_ok = True
            for pal in ["solar", "aurora", "neon"]:
                page.click(f'.palette-btn[data-pal="{pal}"]')
                if page.evaluate("document.body.dataset.palette") != pal or page.evaluate("window.__PULSEFORGE__.viz.palette") != pal:
                    pal_ok = False
            results["FUN06"] = pal_ok
            accent = page.evaluate("getComputedStyle(document.body).getPropertyValue('--c1').trim()")
            bg = page.evaluate("getComputedStyle(document.body).backgroundColor")
            results["VIS03"] = accent.lower() == "#00f5d4" and bg in ("rgb(7, 10, 20)", "rgba(0, 0, 0, 0)")

            # FUN07, FUN08 sliders
            page.locator("#ctl-gain").fill("2.5")
            page.locator("#ctl-gain").dispatch_event("input")
            results["FUN07"] = page.locator("#out-gain").inner_text() == "2.5" and abs(page.evaluate("window.__PULSEFORGE__.viz.params.gain") - 2.5) < 0.01
            page.locator("#ctl-glow").fill("45")
            page.locator("#ctl-glow").dispatch_event("input")
            results["FUN08"] = page.evaluate("window.__PULSEFORGE__.viz.params.glow") == 45

            # FUN09, FUN10 osd & reset
            page.locator("#ctl-osd").uncheck()
            results["FUN09"] = page.locator("#osd-stats").evaluate("el => getComputedStyle(el).display") == "none"
            page.click("#btn-reset")
            results["FUN10"] = page.evaluate("window.__PULSEFORGE__.viz.params.gain") == 1.4 and page.locator("#osd-stats").evaluate("el => getComputedStyle(el).display") == "flex"

            # FUN11 volume
            page.locator("#vol-slider").fill("30")
            page.locator("#vol-slider").dispatch_event("input")
            results["FUN11"] = abs(page.evaluate("window.__PULSEFORGE__.engine.volume") - 0.3) < 0.01

            # FUN12 seek
            page.locator("#seek-bar").fill("500")
            page.locator("#seek-bar").dispatch_event("input")
            pos_after_seek = page.evaluate("window.__PULSEFORGE__.engine.position")
            results["FUN12"] = abs(pos_after_seek - 16) < 3

            # VIS03 accent check after switching palette: verify switching to solar changes accent
            page.click('.palette-btn[data-pal="solar"]')
            accent_solar = page.evaluate("getComputedStyle(document.body).getPropertyValue('--c1').trim()")
            results["VIS03"] = results["VIS03"] and accent_solar.lower() == "#ffb703"
            page.click('.palette-btn[data-pal="neon"]')

            results["QUA05"] = len(console_errors) == 0 and len(page_errors) == 0
            print(f"Console errors: {console_errors}")
            print(f"Page errors: {page_errors}")
            browser.close()
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()


def main():
    spec = json.loads((Path(__file__).parent / "rubric.json").read_text(encoding="utf-8"))
    results = {}
    run_static(results)
    run_browser(results)
    all_true = True
    lines = []
    for item in spec["criteria"]:
        cid = item["id"]
        val = bool(results.get(cid, False))
        all_true = all_true and val
        line = f"[{'True' if val else 'False'}] {cid}: {item['description']}"
        print(line)
        lines.append(line)
    passed = sum(1 for v in results.values() if v)
    summary = f"SCORE: {passed}/{len(spec['criteria'])} | ALL_PASS={all_true}"
    print(summary)
    log_path = ROOT / "evidence" / "rubric_score.log"
    log_path.parent.mkdir(parents=True, exist_ok=True)
    log_path.write_text("\n".join(lines) + "\n" + summary + "\n", encoding="utf-8")
    sys.exit(0 if all_true and passed == len(spec["criteria"]) else 1)


if __name__ == "__main__":
    main()
