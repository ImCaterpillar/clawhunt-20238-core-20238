# -*- coding: utf-8 -*-
"""Automatic rubric scorer for PulseAds (#10984).
Run from repo root OR from 03_acceptance_rubric directory:
    python -X utf8 score_rubric.py
Prints every criterion True/False and exits 0 only when all pass.
"""
import json, sys, csv, threading, time
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
SOL = ROOT / "02_reference_solution"
RUBRIC = json.loads((HERE / "rubric.json").read_text(encoding="utf-8"))

def main():
    results = {}
    def setr(rid, val):
        results[rid] = bool(val)

    # Static checks
    dirs_ok = all((ROOT / d).is_dir() for d in ["01_task_and_materials", "02_reference_solution", "03_acceptance_rubric", "04_source_and_license"]) and (ROOT / "scenario_identity.json").is_file()
    setr("R01", dirs_ok)
    ident = json.loads((ROOT / "scenario_identity.json").read_text(encoding="utf-8"))
    setr("R02", ident.get("problem_id") == "#10984" and ident.get("scene") == "广告投放")
    html_txt = (SOL / "index.html").read_text(encoding="utf-8")
    js_txt = (SOL / "js" / "app.js").read_text(encoding="utf-8")
    setr("R03", "http://" not in html_txt and "https://" not in html_txt and "src=\"http" not in js_txt)
    with open(ROOT / "01_task_and_materials" / "campaign_daily_seed.csv", encoding="utf-8-sig") as f:
        n_csv = sum(1 for _ in csv.reader(f))
    setr("R27", n_csv == 721)

    from playwright.sync_api import sync_playwright
    class Quiet(SimpleHTTPRequestHandler):
        def __init__(self, *a, **kw): super().__init__(*a, directory=str(SOL), **kw)
        def log_message(self, *a): pass
    srv = ThreadingHTTPServer(("127.0.0.1", 0), Quiet)
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()

    errors = []
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 1280, "height": 800}, accept_downloads=True)
        page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
        page.on("console", lambda m: errors.append(f"console.error: {m.text}") if m.type == "error" else None)
        page.goto(f"http://127.0.0.1:{port}/index.html")
        page.wait_for_function("window.__appReady === true", timeout=10000)
        setr("R04", page.evaluate("window.__appReady === true"))
        bg = page.evaluate("getComputedStyle(document.body).backgroundColor")
        sw = page.evaluate("document.querySelector('.sidebar').getBoundingClientRect().width")
        bgi = page.evaluate("getComputedStyle(document.body).backgroundImage")
        setr("R05", (bg == "rgb(11, 16, 32)" or "gradient" in bgi) and round(sw) == 236)
        kpis = page.locator(".kpi-value").all_inner_texts()
        setr("R06", len(kpis) == 4 and all("—" not in k and len(k) > 0 for k in kpis))
        setr("R07", page.locator("#trend-svg polyline").count() == 1 and page.locator("#trend-svg polygon").count() == 1 and page.locator("#trend-svg line").count() >= 4)
        setr("R08", page.locator("#donut-svg path").count() == 5 and page.locator("#channel-legend li").count() == 5)
        setr("R09", page.evaluate("document.documentElement.scrollWidth <= 1280"))
        setr("R10", page.locator("#row-count").inner_text() == "24")

        page.select_option("#channel-filter", label="小红书")
        page.wait_for_timeout(100)
        rows_ok = page.locator("#campaign-tbody tr").count() == 4 and all("小红书" in t for t in page.locator("#campaign-tbody tr").all_inner_texts())
        setr("R11", rows_ok)
        page.click("#reset-filters")
        setr("R12", page.input_value("#channel-filter") == "all" and page.locator("#row-count").inner_text() == "24")

        page.select_option("#objective-filter", label="线索收集")
        obj_ok = all("线索收集" in t for t in page.locator("#campaign-tbody tr").all_inner_texts())
        setr("R13", obj_ok and page.locator("#campaign-tbody tr").count() > 0)
        page.click("#reset-filters")
        page.fill("#search-input", "AD-1003")
        page.wait_for_timeout(100)
        setr("R14", page.locator("#campaign-tbody tr").count() == 1 and "AD-1003" in page.locator("#campaign-tbody tr").inner_text())
        page.click("#reset-filters")

        spend_before = page.locator("#kpi-spend").inner_text()
        page.select_option("#range-start", "10")
        page.select_option("#range-end", "20")
        page.wait_for_timeout(100)
        setr("R15", page.locator("#kpi-spend").inner_text() != spend_before and "10 日 — 20 日" in page.locator("#kpi-spend-meta").inner_text())
        page.click('#trend-metric button[data-metric="conversions"]')
        setr("R16", "active" in page.locator('#trend-metric button[data-metric="conversions"]').get_attribute("class") and page.locator("#trend-svg polyline").count() == 1)
        page.click('#trend-metric button[data-metric="spend"]')
        page.click("#reset-filters")

        ch_name = page.locator("#donut-svg path").nth(2).get_attribute("data-channel")
        page.locator("#donut-svg path").nth(2).click()
        setr("R17", page.input_value("#channel-filter") == ch_name and page.locator("#row-count").inner_text() != "24")
        page.click("#reset-filters")

        page.click('th[data-sort="cpa"]')
        cpas = []
        for t in page.locator("#campaign-tbody tr td:nth-child(7)").all_inner_texts():
            cpas.append(float(t.replace("¥", "").replace(",", "")))
        setr("R18", cpas == sorted(cpas, reverse=True) and len(cpas) > 5)

        page.locator("#campaign-tbody tr").first.click()
        setr("R19", page.locator("#detail-backdrop").is_visible() and page.locator(".creative-card").count() == 3)
        page.keyboard.press("Escape")
        setr("R20", page.locator("#detail-backdrop").is_hidden())

        page.click('.nav-item[data-nav="alerts"]')
        setr("R21", page.locator("#alerts-section").is_visible() and page.locator("#alert-list li").count() >= 3)
        page.click('.nav-item[data-nav="overview"]')

        page.click("#open-sim")
        n_sliders = page.locator('#sim-sliders input[type="range"]').count()
        before_tot = page.locator("#sim-budget-total").inner_text()
        slider = page.locator('#sim-sliders input[type="range"]').first
        slider.focus()
        page.keyboard.press("ArrowRight")
        page.wait_for_timeout(80)
        after_tot = page.locator("#sim-budget-total").inner_text()
        setr("R22", n_sliders == 5 and "—" not in before_tot)
        page.click("#apply-sim")
        setr("R23", after_tot != before_tot and page.locator("#sim-modal").is_hidden() and page.locator("#toast").is_visible())

        with page.expect_download() as dl_info:
            page.click("#export-csv")
        setr("R24", dl_info.value.suggested_filename.endswith(".csv"))

        roas = float(page.locator("#kpi-roas").inner_text())
        setr("R25", 1.0 <= roas <= 8.0)
        sample_cpas = [float(t.replace("¥", "").replace(",", "")) for t in page.locator("#campaign-tbody tr td:nth-child(7)").all_inner_texts()[:5]]
        setr("R26", all(c > 10 for c in sample_cpas))
        setr("R28", len(errors) == 0)
        browser.close()
    srv.shutdown()

    passed = 0
    out = {"total": len(RUBRIC), "passed": 0, "details": []}
    for item in RUBRIC:
        ok = results.get(item["id"], False)
        passed += int(ok)
        out["details"].append({"id": item["id"], "pass": ok, "description": item["description"]})
        print(f"{item['id']} {'True' if ok else 'False'} - {item['description']}")
    out["passed"] = passed
    print(f"SCORE: {passed}/{len(RUBRIC)} | console_errors={len(errors)}")
    (HERE / "score_report.json").write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    sys.exit(0 if passed == len(RUBRIC) else 1)

if __name__ == "__main__":
    main()
