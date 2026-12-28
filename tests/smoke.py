#!/usr/bin/env python3
"""Browser smoke test: opens every page in a real browser and checks the key tools still work.

    python3 build/build.py && python3 tests/smoke.py          (needs: pip install playwright && playwright install chromium)

It starts the local server on a spare port, so nothing else needs to be running.
"""

import glob, os, subprocess, sys, time, urllib.request

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = int(os.environ.get("SMOKE_PORT", "8799"))
BASE = f"http://127.0.0.1:{PORT}"
IGNORE = (
    "accounts.google.com",
    "gsi",
    "fonts.g",
    "favicon",
    "ERR_",
    "net::",
    "Failed to load resource",
)  # things we do not control

failures = []


def check(ok, what):
    print(("  ok    " if ok else "  FAIL  ") + what)
    if not ok:
        failures.append(what)


def start_server():
    proc = subprocess.Popen(
        [sys.executable, os.path.join(ROOT, "server", "server.py")],
        env={**os.environ, "PORT": str(PORT), "HOST": "127.0.0.1"},
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    for _ in range(40):
        try:
            urllib.request.urlopen(BASE + "/api/health", timeout=1)
            return proc
        except Exception:
            time.sleep(0.25)
    proc.kill()
    raise SystemExit("server did not start")


def main():
    pages = sorted(os.path.basename(f) for f in glob.glob(os.path.join(ROOT, "site", "*.html")))
    if not pages:
        raise SystemExit("no pages found: run  python3 build/build.py  first")
    server = start_server()
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()

            print(f"Pages ({len(pages)}): loads, no script errors, no sideways scroll on a phone")
            for name in pages:
                for w in (1280, 390):
                    pg = browser.new_page(viewport={"width": w, "height": 800})
                    errs = []
                    pg.on("pageerror", lambda e: errs.append(str(e)))
                    pg.on(
                        "console",
                        lambda m: m.type == "error" and not any(x in m.text for x in IGNORE) and errs.append(m.text),
                    )
                    resp = pg.goto(f"{BASE}/{name}", wait_until="domcontentloaded")
                    pg.wait_for_timeout(250)
                    over = pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
                    check(
                        resp.status == 200 and not errs and over <= 1,
                        f"{name} @{w}px"
                        + (f"  {errs[:1]}" if errs else "")
                        + (f"  overflow {over}px" if over > 1 else ""),
                    )
                    pg.close()

            print("Tools")
            pg = browser.new_page(viewport={"width": 1280, "height": 900})
            pg.goto(f"{BASE}/meesho-profit-calculator.html", wait_until="domcontentloaded")
            before = pg.inner_text("#resProfit")
            pg.fill("#price", "400")
            pg.wait_for_timeout(300)
            check(pg.inner_text("#resProfit") != before, "profit calculator updates when the price changes")

            pg.goto(f"{BASE}/meesho-gst-return.html", wait_until="domcontentloaded")
            pg.click(".gs-step >> nth=2")
            shown = pg.is_visible("#gsToggle") and pg.inner_text("#gsTime").startswith("0:14")
            film = pg.request.get(f"{BASE}/meesho-gst-report-steps.mp4", headers={"Range": "bytes=0-99"})
            check(shown and film.status == 206 and len(film.body()) == 100, "GST how-to video opens at a chosen step")
            pg.click("#gsTry")
            pg.wait_for_selector("#gsOut:not([hidden])", timeout=10000)
            check("2,389" in pg.inner_text("#gsGst"), "GST return helper shows the example's numbers")

            pg.goto(f"{BASE}/labels.html", wait_until="domcontentloaded")
            check(pg.locator("#file").count() == 1, "label tool has its upload box")

            pg.goto(f"{BASE}/courier-tracking.html", wait_until="domcontentloaded")
            check(
                pg.locator("#tkIds").count() == 1 and pg.locator("#tkGo").count() == 1, "courier tracking form is there"
            )

            pg.goto(f"{BASE}/assistant.html", wait_until="domcontentloaded")
            pg.fill("#asIn", "hello")
            pg.click("#asSend")
            pg.wait_for_timeout(500)
            check(
                not pg.eval_on_selector("#asModal", "e => e.hidden"), "assistant asks a signed-out visitor to sign in"
            )

            # "localhost." counts as the live site for the Analyzer, so this checks the signed-out path
            pg.goto("http://localhost.:%d/app.html" % PORT, wait_until="domcontentloaded")
            pg.fill("#q", "kurti")
            pg.click("#go")
            pg.wait_for_timeout(600)
            check(not pg.eval_on_selector("#asModal", "e => e.hidden"), "Analyzer asks a signed-out visitor to sign in")
            pg.click("#sgClose")
            pg.wait_for_timeout(500)
            check(
                pg.locator(".ap-bn-btn").count() == 1,
                "Analyzer shows the 'Sign in with Google' button after closing the popup",
            )

            if os.environ.get("SMOKE_LIVE"):  # real marketplace search; needs internet and the Lightpanda binary
                pg2 = browser.new_page()
                pg2.goto(f"{BASE}/app.html", wait_until="domcontentloaded")
                pg2.fill("#q", "kurti")
                pg2.click("#go")
                try:
                    pg2.wait_for_selector("#tb tr", timeout=60000)
                    check(True, "Analyzer returns results (live)")
                except Exception:
                    check(False, "Analyzer returns results (live)")
            # assistant: the + upload button is there, takes only csv / excel / json, and the file-reader files are served
            apg = browser.new_page(viewport={"width": 390, "height": 844})
            apg.goto(f"{BASE}/assistant.html", wait_until="domcontentloaded")
            check(apg.locator("#asPlus").is_visible(), "assistant has the + upload button")
            accept = apg.get_attribute("#asFile", "accept") or ""
            check(
                all(x in accept for x in (".csv", ".xlsx", ".json")) and ".exe" not in accept,
                "upload accepts only csv, excel and json",
            )
            for f in ("insights-worker.js", "insights-core.js"):
                check(urllib.request.urlopen(f"{BASE}/{f}", timeout=5).status == 200, f"{f} is served")
            apg.close()

            # mobile menu: opens fully (not clipped or covered) on every page at phone and tablet widths
            for w, h in ((360, 740), (390, 844), (768, 1024)):
                mctx = browser.new_context(viewport={"width": w, "height": h}, has_touch=True, is_mobile=True)
                mpg = mctx.new_page()
                broken = []
                for name in pages:
                    if name.startswith("google"):
                        continue
                    mpg.goto(f"{BASE}/{name}", wait_until="domcontentloaded")
                    if not mpg.locator("#burger").is_visible():
                        continue
                    mpg.tap("#burger")
                    mpg.wait_for_timeout(250)
                    shown = mpg.evaluate("""() => {
                        const ul = document.getElementById('menu');
                        const a = [...ul.querySelectorAll('li a')].filter(x => x.offsetParent);
                        const hit = x => { const r = x.getBoundingClientRect();
                          const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
                          return !!e && (e === x || x.contains(e)); };
                        return hit(a[0]) && ul.getBoundingClientRect().bottom <= innerHeight + 1;
                    }""")
                    if not shown:
                        broken.append(name)
                mctx.close()
                check(not broken, f"mobile menu opens fully on all pages at {w}px {broken}")

            browser.close()
    finally:
        server.kill()

    print("\n%s" % ("ALL PASSED" if not failures else f"{len(failures)} FAILED"))
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
