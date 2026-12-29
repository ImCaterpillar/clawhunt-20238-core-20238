"""Deterministic MP4 preview generator for #12453.
Uses Playwright headless Chromium + window.__renderAt(ms) to render every frame
from the reference solution engine, then pipes JPEG frames into ffmpeg.
"""
import subprocess, base64, sys, os
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SOL = ROOT / "02_reference_solution"
OUT_DIR = SOL / "preview"
OUT_DIR.mkdir(parents=True, exist_ok=True)
MP4 = OUT_DIR / "neon_horizon_12453.mp4"

import http.server, socketserver, threading

class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(SOL), **kwargs)
    def log_message(self, *a):
        pass

httpd = socketserver.TCPServer(("127.0.0.1", 0), QuietHandler)
port = httpd.server_address[1]
threading.Thread(target=httpd.serve_forever, daemon=True).start()

fps = int(sys.argv[1]) if len(sys.argv) > 1 else 24
dur_ms = 24000
total = dur_ms // (1000 // fps)

cmd = [
    "ffmpeg", "-y", "-loglevel", "error",
    "-f", "image2pipe", "-vcodec", "mjpeg", "-framerate", str(fps), "-i", "-",
    "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p",
    "-movflags", "+faststart", str(MP4)
]
proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 960, "height": 540})
    page.goto(f"http://127.0.0.1:{port}/index.html")
    page.wait_for_function("window.__READY === true", timeout=20000)
    # Render at exact canvas resolution (1280x720) and export raw PNG/JPEG via canvas
    for i in range(total):
        ms = i * 1000.0 / fps
        data_url = page.evaluate(f"window.__renderAt({ms}); document.getElementById('stageCanvas').toDataURL('image/jpeg', 0.95)")
        raw = base64.b64decode(data_url.split(",", 1)[1])
        proc.stdin.write(raw)
        if (i + 1) % 120 == 0:
            print(f"Rendered {i+1}/{total} frames", flush=True)
    browser.close()

proc.stdin.close()
rc = proc.wait()
httpd.shutdown()
print("MP4 written:", MP4, "bytes:", MP4.stat().st_size, "rc:", rc)
