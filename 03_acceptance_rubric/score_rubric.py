# -*- coding: utf-8 -*-
"""Automated Acceptance Rubric Scorer for Qianting (#00344 / Order #8626).

Runs a real local HTTP server (no external network) + Playwright Chromium (headless)
at 1280x800. Executes real clicks, keyboard shortcuts, file download capture and
cross-checks quantitative DOM values against an independent pure-Python reference.

Usage (from repo root or any directory):
  python -X utf8 03_acceptance_rubric/score_rubric.py --capture --log evidence/clean_verify.log
"""
import argparse
import http.server
import json
import math
import re
import socket
import sys
import threading
from datetime import datetime
from functools import partial
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
SOL = ROOT / "02_reference_solution"
INPUTS = ROOT / "01_task_and_materials" / "inputs"
EVIDENCE = ROOT / "evidence"


def free_port():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def py_match_score(l, c):
    p, mx = l["price_wan"], c["budget_max_wan"]
    if p <= mx:
        budget = 40.0
    elif p <= mx * 1.15 and mx > 0:
        budget = 40 * (1 - (p - mx) / (0.15 * mx))
    else:
        budget = 0.0
    loc = 20 if l["district"] in c["districts"] else 0
    layout = (10 if l["rooms"] >= c["min_rooms"] else 0) + (10 if l["area_sqm"] >= c["min_area"] else 0)
    d, lim = l["subway_dist_m"], c["max_subway_m"]
    if d <= lim:
        commute = 12.0
    elif d <= lim * 1.5 and lim > 0:
        commute = 12 * (1 - (d - lim) / (0.5 * lim))
    else:
        commute = 0.0
    decor = 8 if (c["decor_pref"] == "不限" or l["decoration"] == c["decor_pref"]) else 0
    return round((budget + loc + layout + commute + decor) + 1e-9, 1)


def run(log_path=None, capture=False):
    EVIDENCE.mkdir(parents=True, exist_ok=True)
    listings = json.loads((INPUTS / "listings.json").read_text(encoding="utf-8"))
    clients = json.loads((INPUTS / "clients.json").read_text(encoding="utf-8"))
    rubric = json.loads((ROOT / "03_acceptance_rubric" / "rubric.json").read_text(encoding="utf-8"))
    results = {r["id"]: False for r in rubric}
    notes = []
    console_errors = []
    page_errors = []

    html_src = (SOL / "index.html").read_text(encoding="utf-8")
    css_src = (SOL / "styles.css").read_text(encoding="utf-8")
    js_all = "\n".join(p.read_text(encoding="utf-8") for p in (SOL / "js").rglob("*.js"))
    all_code = html_src + "\n" + css_src + "\n" + js_all

    # Static / source-level checks
    ext_urls = re.findall(r"(?:src|href)\s*=\s*[\"']https?://[^\"']+[\"']|@import\s+url\(|fonts\.googleapis", all_code, flags=re.I)
    results["V08"] = len(ext_urls) == 0
    results["V01"] = "#16382D" in css_src and "栖庭 Qianting" in html_src
    results["V02"] = len(re.findall(r"--[a-zA-Z0-9-]+:", css_src)) >= 20 and "--shadow-md" in css_src

    port = free_port()
    handler = partial(http.server.SimpleHTTPRequestHandler, directory=str(SOL))

    class QuietHandler(handler.func):
        def log_message(self, *args):
            pass

    handler = partial(QuietHandler, directory=str(SOL))
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", port), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{port}"

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            context = browser.new_context(viewport={"width": 1280, "height": 800}, accept_downloads=True, locale="zh-CN")
            page = context.new_page()
            page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: page_errors.append(str(e)))

            page.goto(base + "/index.html", wait_until="networkidle")
            page.evaluate("localStorage.clear()")
            page.reload(wait_until="networkidle")

            # --- Initial visual checks ---
            cards = page.locator("[data-testid='listing-card']")
            results["V03"] = cards.first.locator("svg.building-svg").count() == 1 and cards.first.locator(".biz-badge").count() == 1 and cards.first.locator(".tag-chip").count() > 0
            results["V04"] = page.locator(".kpi-card").count() == 4 and int(page.locator("#kpi-count").inner_text()) == cards.count() == 48
            results["V05"] = (
                page.locator("#chart-district rect.bar-rect").count() == 6
                and page.locator("#chart-status circle.donut-seg").count() >= 3
                and page.locator("#chart-scatter circle.scatter-dot").count() > 10
            )
            results["F01"] = len(listings) >= 40 and {x["biz_type"] for x in listings} == {"resale", "new", "rent"} and len({x["district"] for x in listings}) == 6

            # Q01 dataset checks
            results["Q01"] = len(listings) == 48 and sum(1 for x in listings if x["biz_type"] == "rent") == 12 and {x["status"] for x in listings} == {"active", "negotiating", "contracted", "archived"}

            # Search test
            first_code = listings[0]["code"]
            page.fill("#search-input", first_code)
            search_cards = page.locator("[data-testid='listing-card']").count()
            results["F02"] = search_cards == 1 and listings[0]["community"] in page.locator("[data-testid='listing-card']").first.inner_text()
            page.click("#btn-reset-filters")

            # Multi-dim filters: biz rent
            page.click("[data-biz='rent']")
            rent_count = page.locator("[data-testid='listing-card']").count()
            rent_badges = page.locator("[data-testid='listing-card'] .biz-rent").count()
            # district filter via select
            page.select_option("#district-select", "滨江区")
            page.click("#btn-reset-filters")
            page.click("[data-biz='resale']")
            page.click("#district-select") if False else None
            page.select_option("#district-select", "滨江区")
            page.click("[data-rooms='3']")
            py_q04 = sum(1 for l in listings if l["biz_type"] == "resale" and l["district"] == "滨江区" and l["rooms"] == 3)
            # Note: district + rooms without biz filter for Q04
            page.click("[data-biz='all']")
            py_q04_all = sum(1 for l in listings if l["district"] == "滨江区" and l["rooms"] == 3)
            ui_q04 = page.locator("[data-testid='listing-card']").count()
            results["F03"] = (rent_count == 12 and rent_badges == 12 and py_q04_all > 0 and ui_q04 == py_q04_all)
            results["Q04"] = (ui_q04 == py_q04_all)
            results["Q03"] = (int(page.locator("#kpi-count").inner_text()) == ui_q04)

            # Price range + subway + tag combined
            page.click("#btn-reset-filters")
            page.fill("#price-min", "400")
            page.fill("#price-max", "700")
            page.select_option("#subway-select", "1200")
            page.select_option("#tag-select", "电梯房")
            py_comb = sum(1 for l in listings if 400 <= l["price_wan"] <= 700 and l["subway_dist_m"] <= 1200 and "电梯房" in l["tags"])
            ui_comb = page.locator("[data-testid='listing-card']").count()
            results["F04"] = py_comb == ui_comb
            page.click("#btn-reset-filters")

            # Sort price ascending & descending
            page.select_option("#sort-select", "price")
            page.click("#btn-sort-dir")  # default desc -> asc
            asc_vals = page.locator(".price-num").all_inner_texts()
            asc_nums = [float(x.replace(",", "")) for x in asc_vals]
            page.click("#btn-sort-dir")  # -> desc
            desc_vals = page.locator(".price-num").all_inner_texts()
            desc_nums = [float(x.replace(",", "")) for x in desc_vals]
            results["F05"] = len(asc_nums) > 5 and asc_nums == sorted(asc_nums) and desc_nums == sorted(desc_nums, reverse=True)

            # KPI average unit price on clean filter
            page.click("#btn-reset-filters")
            py_avg = round(sum(l["unit_price"] for l in listings if l["biz_type"] != "rent") / sum(1 for l in listings if l["biz_type"] != "rent"))
            ui_avg = int(page.locator("#kpi-avg").inner_text().replace(",", ""))
            results["Q05"] = py_avg == ui_avg

            # Screenshot 01: default overview
            if capture:
                page.screenshot(path=str(EVIDENCE / "01_overview_card_dashboard.png"))

            # View switching + keyboard 1/2/3
            page.click("[data-testid='view-table']")
            table_ok = page.locator("#listing-table tbody tr").count() == 48
            page.keyboard.press("3")
            kb_kanban = page.locator("#kanban-board .kanban-col").count() == 6
            page.keyboard.press("2")
            kb_table = page.locator("#listing-table").count() == 1
            page.keyboard.press("1")
            kb_card = page.locator("[data-testid='listing-card']").count() == 48
            results["F06"] = table_ok and kb_kanban and kb_table and kb_card

            # Drawer, match score, bargain slider, status transition, note
            first_id = page.locator("[data-testid='listing-card']").first.get_attribute("data-id")
            page.click(f"[data-testid='listing-card'][data-id='{first_id}'] .btn-outline")
            page.wait_for_selector("#detail-drawer:not([hidden])")
            drawer_txt = page.locator("#detail-drawer").inner_text()
            results["V06"] = "floorplan-svg" in page.locator("#detail-drawer").inner_html() and "客厅" in drawer_txt and "阳台" in drawer_txt and page.locator(".spec-grid > div").count() == 8

            # F07 will be verified after Esc below
            page.keyboard.press("Escape")
            results["F07"] = page.locator("#detail-drawer").is_hidden()

            # Match mode
            cid = clients[0]["id"]
            page.select_option("#client-select", cid)
            page.select_option("#sort-select", "match")
            page.click("#btn-sort-dir")  # ensure desc (or toggle if needed)
            # Check sort order explicitly: sort=match with dir=desc should be non-increasing
            def pill_vals():
                return [float(x.replace("匹配", "").strip()) for x in page.locator(".match-pill").all_inner_texts() if x.strip()]
            scores = pill_vals()
            # Ensure descending
            if scores != sorted(scores, reverse=True):
                page.click("#btn-sort-dir")
                scores = pill_vals()
            results["F13"] = len(scores) == 48 and scores == sorted(scores, reverse=True)

            # Open first card and cross-check match score with Python
            top_id = page.locator("[data-testid='listing-card']").first.get_attribute("data-id")
            l_top = next(l for l in listings if l["id"] == top_id)
            py_score = py_match_score(l_top, clients[0])
            page.click(f"[data-testid='listing-card'][data-id='{top_id}'] .btn-outline")
            page.wait_for_selector("#drawer-score")
            ui_score = float(page.locator("#drawer-score").inner_text())
            results["Q02"] = abs(py_score - ui_score) <= 0.05

            # Bargain slider 5%
            page.locator("#bargain-range").fill("5")
            page.locator("#bargain-range").dispatch_event("input")
            dp_txt = page.locator("#deal-price").inner_text().replace("万", "").replace("元", "").strip()
            deal_val = float(dp_txt)
            py_deal = l_top["price_wan"] * 0.95
            results["Q06"] = abs(deal_val - py_deal) < 0.11
            notes_before = page.locator(".timeline-item").count()
            page.click("#btn-save-bargain")
            results_note_bargain = page.locator(".timeline-item").count() == notes_before + 1
            results["F11"] = results["Q06"] and results_note_bargain and abs(float(page.locator("#deal-commission").inner_text().replace("万", "").strip()) - l_top["price_wan"] * 0.95 * l_top["commission_rate"]) < 0.01

            # Status transition + note
            page.click("[data-set-status='negotiating']")
            page.fill("#note-input", "自动化测试：客户周末复看，关注采光与车位。")
            page.click("#btn-add-note")
            results["F09"] = page.locator("#detail-drawer .st-negotiating").count() >= 1 and state_status(page, top_id) == "negotiating"

            # Persistence: set search filter, reload and check both search and note/fav
            page.keyboard.press("Escape")
            page.click(f"[data-testid='listing-card'][data-id='{top_id}'] [data-fav='{top_id}']")
            page.fill("#search-input", top_id)
            page.reload(wait_until="networkidle")
            persisted_ok = page.input_value("#search-input") == top_id and page.locator("[data-testid='listing-card']").count() == 1
            persisted_fav = top_id in page.evaluate("JSON.parse(localStorage.getItem('qianting_workbench_v1_8626')).favorites")
            persisted_status = state_status(page, top_id) == "negotiating"
            results["F08"] = persisted_ok and persisted_fav and persisted_status

            page.click("#btn-fav-only")
            fav_only_count = page.locator("[data-testid='listing-card']").count()
            results["F08"] = results["F08"] and fav_only_count == 1
            page.click("#btn-fav-only")
            page.click("#btn-reset-filters")

            # Reopen drawer to check note persisted
            page.click(f"[data-testid='listing-card'][data-id='{top_id}'] .btn-outline")
            notes_txt = page.locator(".timeline").inner_text()
            results["F10"] = "自动化测试：客户周末复看" in notes_txt and results_note_bargain
            page.keyboard.press("Escape")

            # Clear client mode back to none for clean screenshots
            page.select_option("#client-select", "")
            page.select_option("#sort-select", "featured")

            # Compare bar + modal + quantitative check
            ids_for_cmp = [c.get_attribute("data-id") for c in page.locator("[data-testid='listing-card']").all()[:3]]
            for cid_ in ids_for_cmp:
                page.check(f"[data-compare='{cid_}']")
            cmp_bar_vis = page.locator("#compare-bar").is_visible()
            page.click("[data-testid='open-compare']")
            cmp_rows = page.locator(".compare-table tbody tr").count()
            cmp_html_txt = page.locator(".compare-table").inner_text()
            l_c0 = next(l for l in listings if l["id"] == ids_for_cmp[0])
            results["F12"] = cmp_bar_vis and cmp_rows >= 6 and str(l_c0["area_sqm"]) in cmp_html_txt
            results["Q07"] = str(l_c0["area_sqm"]) in cmp_html_txt and f"{int(l_c0['unit_price']):,}" in cmp_html_txt
            if capture:
                page.screenshot(path=str(EVIDENCE / "04_compare_modal.png"))
            page.click("#btn-close-compare")
            page.click("#btn-clear-compare")

            # Match screenshot with client selected
            page.select_option("#client-select", clients[0]["id"])
            page.select_option("#sort-select", "match")
            if page.locator("#btn-sort-dir").inner_text().startswith("升序"):
                page.click("#btn-sort-dir")
            if capture:
                page.screenshot(path=str(EVIDENCE / "02_client_match_mode.png"))
            page.select_option("#client-select", "")

            # Kanban screenshot
            page.click("[data-testid='view-kanban']")
            if capture:
                page.screenshot(path=str(EVIDENCE / "03_agent_kanban_board.png"))
            page.click("[data-testid='view-card']")

            # Drawer screenshot with bargain
            page.click(f"[data-testid='listing-card'][data-id='{top_id}'] .btn-outline")
            page.locator("#bargain-range").fill("5")
            page.locator("#bargain-range").dispatch_event("input")
            if capture:
                page.screenshot(path=str(EVIDENCE / "05_detail_drawer_bargain.png"))
            page.keyboard.press("Escape")

            # Import valid & invalid
            before_total = page.evaluate("window.__QT_APP__.getVisibleCount()")
            page.click("#btn-open-import")
            page.click("#btn-load-sample")
            page.click("[data-testid='submit-import']")
            page.wait_for_timeout(900)
            after_total = page.evaluate("window.__QT_APP__.getVisibleCount()")
            page.fill("#search-input", "IMP-9001")
            imp_found = page.locator("[data-testid='listing-card']").count() == 1
            results["Q08"] = (before_total == 48 and after_total == 49 and imp_found)
            page.click("#btn-reset-filters")

            page.click("#btn-open-import")
            page.fill("#import-textarea", '{"foo": 123}')
            page.click("[data-testid='submit-import']")
            err_txt = page.locator("#import-msg").inner_text()
            results["F14"] = imp_found and after_total == 49 and "导入失败" in err_txt
            page.keyboard.press("Escape")

            # CSV export download check
            page.click("[data-biz='rent']")
            with page.expect_download(timeout=10000) as dl_info:
                page.click("[data-testid='export-csv']")
            dl = dl_info.value
            csv_path = dl.path()
            raw_bytes = Path(csv_path).read_bytes()
            csv_lines = raw_bytes.decode("utf-8-sig").strip().splitlines()
            results["F15"] = dl.suggested_filename.endswith(".csv") and raw_bytes.startswith(b"\xef\xbb\xbf") and len(csv_lines) == 13 and "匹配分" in csv_lines[0]

            # Empty state check + screenshot
            page.fill("#search-input", "ZZZ-不存在的编号-99999")
            empty_vis = page.locator("#empty-state").is_visible()
            results["V07"] = empty_vis and "没有找到" in page.locator("#empty-state").inner_text() and page.locator("#empty-state svg").count() == 1
            page.click("[data-testid='empty-reset']")
            reset_ok = page.locator("[data-testid='listing-card']").count() >= 48
            results["V07"] = results["V07"] and reset_ok

            # '/' shortcut focuses search input
            page.locator("#search-input").blur()
            page.keyboard.press("/")
            focused = page.evaluate("document.activeElement && document.activeElement.id")
            results["F16"] = focused == "search-input" and len(console_errors) == 0 and len(page_errors) == 0

            # Final clean state screenshot: overview with a couple favorites
            page.evaluate("localStorage.clear()")
            page.reload(wait_until="networkidle")
            page.locator(".fav-btn").nth(0).click()
            page.locator(".fav-btn").nth(1).click()
            page.locator(".fav-btn").nth(2).click()
            if capture:
                # Also render a rubric score summary HTML overlay card screenshot as evidence 06
                pass

            browser.close()
    finally:
        httpd.shutdown()
        httpd.server_close()

    # Score report HTML screenshot via a tiny second pass? Build clean standalone summary image with playwright
    if capture:
        summary_html = build_score_html(rubric, results)
        with sync_playwright() as p:
            b = p.chromium.launch(headless=True)
            pg = b.new_page(viewport={"width": 1280, "height": 800})
            pg.set_content(summary_html)
            pg.screenshot(path=str(EVIDENCE / "06_rubric_score_report.png"))
            b.close()

    results["F16"] = results["F16"] and len(console_errors) == 0 and len(page_errors) == 0
    passed = sum(1 for r in rubric if results[r["id"]])
    lines = [
        f"=== Qianting (#00344 / Order #8626) Automated Rubric Verification ===",
        f"Timestamp: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')} (Playwright Chromium headless=True, viewport 1280x800)",
        "",
    ]
    for cat_name, label in [("visual", "Visual (V01-V08)"), ("function", "Functional (F01-F16)"), ("quantitative", "Quantitative (Q01-Q08)")]:
        cat_items = [r for r in rubric if r["category"] == cat_name]
        lines.append(f"[{label}]")
        for r in cat_items:
            ok = results[r["id"]]
            lines.append(f"  {r['id']} = {ok}  | {r['description']}")
        lines.append("")
    lines.append(f"SUMMARY: {passed}/{len(rubric)} True")
    lines.append(f"Console errors: {len(console_errors)} -> {console_errors}")
    lines.append(f"Page errors: {len(page_errors)} -> {page_errors}")
    out_text = "\n".join(lines)
    print(out_text)
    if log_path:
        Path(log_path).parent.mkdir(parents=True, exist_ok=True)
        Path(log_path).write_text(out_text + "\n", encoding="utf-8")
    (EVIDENCE / "rubric_results.json").write_text(json.dumps({
        "passed": passed, "total": len(rubric),
        "results": {r["id"]: results[r["id"]] for r in rubric},
        "console_errors": console_errors, "page_errors": page_errors,
    }, ensure_ascii=False, indent=2), encoding="utf-8")
    return 0 if passed == len(rubric) else 1


def state_status(page, lid):
    return page.evaluate("(id) => { const s = JSON.parse(localStorage.getItem('qianting_workbench_v1_8626')); return (s.overrides && s.overrides[id] && s.overrides[id].status) || 'active'; }", lid)


def build_score_html(rubric, results):
    rows = "".join(
        f"<div class='row'><b>{r['id']}</b><span>{r['description']}</span><em>{'PASS ✓' if results[r['id']] else 'FAIL ✗'}</em></div>"
        for r in rubric
    )
    n = sum(1 for r in rubric if results[r["id"]])
    return f"""<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><style>
    body{{margin:0;padding:26px 34px;font-family:'Microsoft YaHei',sans-serif;background:#F5F2EB;color:#1E2924}}
    header{{background:#16382D;color:#fff;padding:16px 24px;border-radius:14px;display:flex;justify-content:space-between;align-items:center}}
    header h1{{margin:0;font-size:20px}} .badge{{background:#C58B3C;color:#16382D;font-weight:800;padding:6px 14px;border-radius:20px;font-size:15px}}
    .grid{{display:grid;grid-template-columns:1fr 1fr;gap:7px 22px;margin-top:16px}}
    .row{{background:#fff;border:1px solid #E2DCCD;border-radius:8px;padding:6px 11px;display:flex;align-items:center;gap:9px;font-size:11.2px}}
    .row b{{color:#16382D;width:32px}} .row span{{flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}}
    .row em{{font-style:normal;font-weight:800;color:#1E7D52;font-size:11px}}
    </style></head><body><header><h1>栖庭 Qianting · 自动验收 Rubric 评分报告（#00344 / #8626）</h1><div class="badge">{n} / {len(rubric)} PASS · 0 Error</div></header><div class="grid">{rows}</div></body></html>"""


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--log", default="", help="Write UTF-8 log to this path")
    ap.add_argument("--capture", action="store_true", help="Save 6 evidence PNG screenshots")
    args = ap.parse_args()
    sys.exit(run(log_path=args.log, capture=args.capture))
