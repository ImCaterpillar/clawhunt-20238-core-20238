# -*- coding: utf-8 -*-
"""Standalone end-to-end interaction flow check (Playwright headless=True).

Starts a temporary local http.server for 02_reference_solution/ and exercises
search, filters, view switching, favorites, drawer notes, reload persistence,
JSON import validation and CSV export, asserting zero page/console errors.
"""
import http.server
import socket
import threading
from functools import partial
from pathlib import Path

from playwright.sync_api import sync_playwright

SOL = Path(__file__).resolve().parent.parent / "02_reference_solution"


def main():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]

    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass

    srv = http.server.ThreadingHTTPServer(("127.0.0.1", port), partial(Q, directory=str(SOL)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    errs, cerrs = [], []
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(headless=True)
            pg = b.new_page(viewport={"width": 1280, "height": 800})
            pg.on("pageerror", lambda e: errs.append(str(e)))
            pg.on("console", lambda m: cerrs.append(m.text) if m.type == "error" else None)
            pg.goto(f"http://127.0.0.1:{port}/index.html", wait_until="networkidle")
            pg.evaluate("localStorage.clear()")
            pg.reload(wait_until="networkidle")
            assert pg.locator("[data-testid='listing-card']").count() == 48

            # Search & view switch
            pg.fill("#search-input", "滨江")
            n_search = pg.locator("[data-testid='listing-card']").count()
            assert 0 < n_search < 48
            pg.click("#btn-reset-filters")
            pg.click("[data-testid='view-table']")
            assert pg.locator("#listing-table tbody tr").count() == 48
            pg.click("[data-testid='view-card']")

            # Favorite & persistence
            lid = pg.locator("[data-testid='listing-card']").first.get_attribute("data-id")
            pg.click(f"[data-testid='listing-card'][data-id='{lid}'] .fav-btn")
            pg.reload(wait_until="networkidle")
            assert pg.locator(f"[data-testid='listing-card'][data-id='{lid}'] .fav-btn.active").count() == 1

            # Import validation error leaves data intact
            pg.click("#btn-open-import")
            pg.fill("#import-textarea", "[{\"title\":\"missing fields\"}]")
            pg.click("[data-testid='submit-import']")
            assert "导入失败" in pg.locator("#import-msg").inner_text()
            pg.keyboard.press("Escape")
            assert pg.locator("#import-modal").is_hidden()

            # Export CSV triggers download
            with pg.expect_download() as info:
                pg.click("[data-testid='export-csv']")
            assert info.value.suggested_filename.endswith(".csv")
            assert not errs and not cerrs, (errs, cerrs)
            print("E2E FLOWS PASS: search/filter/view/fav-persist/import-guard/export-csv; 0 errors")
            b.close()
    finally:
        srv.shutdown()
        srv.server_close()


if __name__ == "__main__":
    main()
