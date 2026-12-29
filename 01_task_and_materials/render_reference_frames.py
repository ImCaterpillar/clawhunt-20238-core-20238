#!/usr/bin/env python3
"""Render the 6 reference keyframe design frames deterministically from the spec engine.
These PNGs serve as the client-supplied design reference targets for the replica brief.
"""
import threading
import http.server
import functools
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
SOL_DIR = ROOT / "02_reference_solution"
OUT_DIR = Path(__file__).resolve().parent / "reference_frames"


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(SOL_DIR))
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            page = browser.new_page(viewport={"width": 1280, "height": 800}, device_scale_factor=1)
            page.goto(f"http://127.0.0.1:{port}/", wait_until="networkidle")
            page.wait_for_function("window.__STAGE_READY__ === true", timeout=15000)
            page.evaluate("window.__STAGE__.setPlaying(false)")
            frames = [
                ("01_helix_awaken_0.0s.png", 0.0),
                ("02_helix_surge_2.8s.png", 2.8),
                ("03_torus_fold_5.6s.png", 5.6),
                ("04_orbital_ring_8.8s.png", 8.8),
                ("05_brand_reveal_11.2s.png", 11.2),
                ("06_supernova_13.8s.png", 13.8),
            ]
            for fname, tsec in frames:
                page.evaluate(f"window.__STAGE__.seek({tsec})")
                page.wait_for_timeout(120)
                page.screenshot(path=str(OUT_DIR / fname))
                print(f"Rendered reference frame: {fname} (t={tsec}s)")
            browser.close()
    finally:
        httpd.shutdown()


if __name__ == "__main__":
    main()
