#!/usr/bin/env python3
"""Regenerates the screenshots used in README.md (docs/images/*.png).

python3 build/build.py && python3 docs/screenshots.py      (needs: playwright + Pillow)
"""

import io, os, subprocess, sys, time, urllib.request

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "docs", "images")
PORT = 8798
BASE = f"http://127.0.0.1:{PORT}"

# name, page, width x height, scroll position, wait for
SHOTS = [
    ("home", "index.html", (1440, 900), 0),
    ("labels", "labels.html", (1440, 900), 0),
    ("profit", "meesho-profit-calculator.html", (1440, 900), 400),
    ("tracking", "courier-tracking.html", (1440, 900), 0),
    ("assistant", "assistant.html", (1440, 900), 0),
    ("analyzer", "app.html", (1440, 900), 0),
]


def save(png_bytes, name, width):
    img = Image.open(io.BytesIO(png_bytes)).convert("RGB")
    img = img.resize((width, round(img.height * width / img.width)), Image.LANCZOS)
    img.quantize(colors=256, method=Image.MEDIANCUT).save(os.path.join(OUT, name + ".png"), optimize=True)


def main():
    server = subprocess.Popen(
        [sys.executable, os.path.join(ROOT, "server", "server.py")],
        env={**os.environ, "PORT": str(PORT), "HOST": "127.0.0.1"},
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    try:
        for _ in range(40):
            try:
                urllib.request.urlopen(BASE + "/api/health", timeout=1)
                break
            except Exception:
                time.sleep(0.25)
        with sync_playwright() as p:
            browser = p.chromium.launch()
            for name, page_name, (w, h), scroll in SHOTS:
                pg = browser.new_page(viewport={"width": w, "height": h})
                pg.goto(f"{BASE}/{page_name}", wait_until="domcontentloaded")
                pg.wait_for_timeout(900)
                pg.add_style_tag(
                    content=".ai-fab{display:none!important}"
                )  # keep the floating button out of the pictures
                if scroll:
                    pg.evaluate(f"scrollTo(0,{scroll})")
                    pg.wait_for_timeout(400)
                save(pg.screenshot(), name, 1200)
                pg.close()
            pg = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
            pg.goto(f"{BASE}/index.html", wait_until="domcontentloaded")
            pg.wait_for_timeout(900)
            pg.add_style_tag(content=".ai-fab{display:none!important}")
            save(pg.screenshot(), "mobile", 390)
            browser.close()
    finally:
        server.kill()


if __name__ == "__main__":
    main()
