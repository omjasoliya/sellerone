"""Serves index.html and /api/search?q=...  Run: python server.py  -> http://localhost:8765"""

import hashlib, hmac, json, os, re, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse, parse_qs, urlencode
import scraper

try:
    import labeltrim  # PDF label tool (needs pypdfium2); the rest of the app works without it
except ImportError:
    labeltrim = None

HERE = Path(__file__).resolve().parent  # this folder (server/)
ROOT = HERE.parent  # repository root: site/, shared/, api/
SITE_DIRS = [
    ROOT / "site",
    ROOT / "shared",
    HERE,
]  # where local pages are served from (the live search server has none, and does not need them)
TYPES = {
    ".zip": "application/zip",
    ".webp": "image/webp",
    ".mp4": "video/mp4",
    ".html": "text/html; charset=utf-8",
    ".css": "text/css",
    ".js": "application/javascript",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".ico": "image/x-icon",
    ".woff2": "font/woff2",
}
CANCEL = threading.Event()  # set when a newer search wants the browser
PDF_SLOTS = threading.BoundedSemaphore(2)  # at most two PDFs processed at once


class Cancelled(Exception):
    pass


# --- deployment settings (all optional) ---------------------------------
HOST = os.environ.get("HOST", "127.0.0.1")  # container: 0.0.0.0
PORT = int(os.environ.get("PORT", "8765"))  # Hugging Face Spaces: 7860
ACCESS_KEY = os.environ.get("ACCESS_KEY", "").strip()  # if set, /api/* needs it (share  ?key=...  once)
PUBLIC = os.environ.get("PUBLIC", "") == "1"  # shared server: Google sign-in, daily limit, no shared history
DAILY_LIMIT = int(os.environ.get("DAILY_LIMIT", "20"))
PROXY_KEY = os.environ.get(
    "PROXY_KEY", ""
)  # shared secret with the Vercel function (api/search.js); the shared server answers nobody else
ALLOW_ORIGINS = {o.strip() for o in os.environ.get("ALLOW_ORIGINS", "").split(",") if o.strip()}
SB_URL = os.environ.get("SUPABASE_URL", "https://gigccgfamgkujeirwgol.supabase.co").rstrip("/")
SB_KEY = os.environ.get(
    "SUPABASE_PUBLISHABLE_KEY", "sb_publishable_WTVwYxT6PODQOgRcIH8-2Q_BTmogms1"
)  # public by design
COOKIE = "sellerone_access"
TOKEN = hashlib.sha256(("sellerone:" + ACCESS_KEY).encode()).hexdigest() if ACCESS_KEY else ""
# Searches that may run at the same time: two on the shared server (each needs about 150 MB), one on your own machine,
# where a newer search replaces the running one.
LOCK = threading.BoundedSemaphore(2) if PUBLIC else threading.Lock()

HEALTH = {}  # marketplace -> "ok" | "fail", plus "checked" (unix time): result of the last self-test
HEALTH_EVERY = 12 * 3600


def check_health():
    """One small search per marketplace. "fail" means sellers would get little or nothing, e.g. after a page change."""
    for platform in scraper.PLATFORMS:
        ok = False
        for attempt in range(2):
            try:
                with LOCK:
                    rows, _ = scraper.scrape_many(["cotton kurti"], limit=20, attempts=1, platform=platform)
                ok = sum(1 for r in rows if r.get("price") and r.get("title")) >= 10
                if platform == "flipkart":
                    ok = ok and any(r.get("rating") for r in rows)
            except Exception as e:
                print("health check error:", platform, repr(e)[:200], flush=True)
            if ok:
                break
            if attempt == 0:
                time.sleep(60)  # one retry, so a single slow page does not raise a false alarm
        HEALTH[platform] = "ok" if ok else "fail"
        if not ok:
            print("HEALTH FAIL:", platform, flush=True)
    HEALTH["checked"] = int(time.time())


def _health_loop():
    time.sleep(30)
    while True:
        check_health()
        time.sleep(HEALTH_EVERY)


def _load_env():
    """Read KEY=value lines from .env.local (kept out of git, docker and the published site) into the environment."""
    f = next((c for c in (ROOT / ".env.local", HERE / ".env.local") if c.is_file()), None)
    if f:
        for line in f.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip())


_load_env()

_SEEN = {}  # token -> (user id, valid until): a recent good answer from Supabase is reused for 5 minutes
_USE = {}  # user id -> (day, searches used)
_USE_LOCK = threading.Lock()


def _today():
    import time

    return time.strftime(
        "%Y-%m-%d", time.gmtime(time.time() + 19800)
    )  # India time: the allowance resets at midnight IST


def verify_google_user(token):
    """Ask Supabase whose sign-in token this is. Returns the user id, or None. Only Google sign-ins count."""
    import time, urllib.request, urllib.error

    token = (token or "").replace("Bearer ", "").strip()
    if not re.fullmatch(r"[\w-]+\.[\w-]+\.[\w-]+", token) or len(token) > 4000:
        return None
    hit = _SEEN.get(token)
    if hit and hit[1] > time.time():
        return hit[0]
    try:
        req = urllib.request.Request(
            SB_URL + "/auth/v1/user", headers={"apikey": SB_KEY, "Authorization": "Bearer " + token}
        )
        j = json.loads(urllib.request.urlopen(req, timeout=6).read().decode("utf-8"))
    except urllib.error.HTTPError:
        return None
    except Exception:
        raise RuntimeError("auth_unavailable")
    if not j.get("id"):
        return None
    google = (j.get("app_metadata") or {}).get("provider") == "google" or any(
        (i or {}).get("provider") == "google" for i in j.get("identities") or []
    )
    if not google:
        return None
    if len(_SEEN) > 2000:
        _SEEN.clear()
    _SEEN[token] = (j["id"], time.time() + 300)
    return j["id"]


def uses_left(uid):
    with _USE_LOCK:
        d, n = _USE.get(uid, (_today(), 0))
        if d != _today():
            d, n = _today(), 0
        return max(0, DAILY_LIMIT - n)


def use_one(uid):
    with _USE_LOCK:
        d, n = _USE.get(uid, (_today(), 0))
        if d != _today():
            d, n = _today(), 0
        _USE[uid] = (d, n + 1)


class H(BaseHTTPRequestHandler):
    def _send(self, code, body, ctype):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self._cors()
        self.end_headers()
        self.wfile.write(body)

    def _send_video(self, body):
        """Browsers ask for a video in pieces; without this you cannot jump to a later moment."""
        m = re.fullmatch(r"bytes=(\d+)-(\d*)", self.headers.get("Range", ""))
        if not m or int(m.group(1)) >= len(body):
            return self._send(200, body, "video/mp4")
        start, end = int(m.group(1)), min(int(m.group(2) or len(body) - 1), len(body) - 1)
        self.send_response(206)
        self.send_header("Content-Type", "video/mp4")
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Range", f"bytes {start}-{end}/{len(body)}")
        self.send_header("Content-Length", str(end - start + 1))
        self.end_headers()
        self.wfile.write(body[start : end + 1])

    def _cors(self):
        o = self.headers.get("Origin", "")
        if o in ALLOW_ORIGINS:
            self.send_header("Access-Control-Allow-Origin", o)
            self.send_header("Vary", "Origin")

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.send_header("Access-Control-Allow-Methods", "GET, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type")
        self.send_header("Access-Control-Max-Age", "86400")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def _authed(self):
        if not ACCESS_KEY:
            return True
        cookies = dict(c.strip().split("=", 1) for c in self.headers.get("Cookie", "").split(";") if "=" in c)
        return hmac.compare_digest(cookies.get(COOKIE, ""), TOKEN) or hmac.compare_digest(
            self.headers.get("X-Access-Key", ""), ACCESS_KEY
        )

    def do_GET(self):
        u = urlparse(self.path)
        q = parse_qs(u.query)
        if u.path == "/api/health":  # public: lets the host check the app is alive
            return self._send(
                200,
                json.dumps(
                    {
                        "ok": True,
                        "lightpanda": scraper.LP_BIN.exists(),
                        "pdf": labeltrim is not None,
                        "private": bool(ACCESS_KEY),
                        "search": HEALTH,
                    }
                ).encode(),
                "application/json",
            )
        if ACCESS_KEY and (q.get("key") or [""])[0]:
            # first visit via the private link: remember it in a cookie, then drop the key from the URL
            ok = hmac.compare_digest(q["key"][0], ACCESS_KEY)
            rest = urlencode([(k, x) for k, vs in q.items() if k != "key" for x in vs])
            self.send_response(302)
            self.send_header("Location", u.path + ("?" + rest if rest else ""))
            if ok:
                secure = "; Secure" if self.headers.get("X-Forwarded-Proto") == "https" else ""
                self.send_header(
                    "Set-Cookie", f"{COOKIE}={TOKEN}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000{secure}"
                )
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        if PUBLIC:
            if not (PROXY_KEY and hmac.compare_digest(self.headers.get("X-Proxy-Key", ""), PROXY_KEY)):
                return self._send(404, b"not found", "text/plain")  # not our website: look like nothing is here
        if PUBLIC and u.path.startswith("/api/"):
            if u.path != "/api/search":  # shared server: no history, no saved lists, nothing else
                if u.path == "/api/history":
                    return self._send(200, b'{"items":[]}', "application/json")
                return self._send(404, b'{"error":"not found"}', "application/json")
            try:
                self._uid = verify_google_user(self.headers.get("Authorization", ""))
            except RuntimeError:
                return self._send(
                    503,
                    b'{"error":"Sign-in could not be checked right now. Please try again in a moment."}',
                    "application/json",
                )
            if not self._uid:
                return self._send(
                    401, b'{"error":"Please sign in with Google to search.","code":"auth_required"}', "application/json"
                )
            if uses_left(self._uid) <= 0:
                return self._send(
                    429,
                    json.dumps(
                        {
                            "error": f"You have used all {DAILY_LIMIT} searches for today. They reset at midnight.",
                            "code": "limit",
                            "left": 0,
                        }
                    ).encode(),
                    "application/json",
                )
        if u.path.startswith("/api/") and not PUBLIC and not self._authed():
            return self._send(
                401, b'{"error":"This app is private. Please open it using your access link."}', "application/json"
            )
        if not u.path.startswith("/api/"):
            # static site: serve whitelisted file types from this folder only
            name = "index.html" if u.path in ("/", "") else u.path.lstrip("/")
            for base in SITE_DIRS:
                f = (base / name).resolve()
                ctype = TYPES.get(f.suffix.lower())
                if ctype and f.parent in (base, base / "vendor") and f.is_file():
                    if ctype == "video/mp4":
                        return self._send_video(f.read_bytes())
                    return self._send(200, f.read_bytes(), ctype)
            missing = ROOT / "site" / "404.html"  # the same "page not found" the live website shows
            if not PUBLIC and missing.is_file():
                return self._send(404, missing.read_bytes(), TYPES[".html"])
            return self._send(404, b"not found", "text/plain")
        if u.path == "/api/track":
            return self._track(parse_qs(u.query))
        if u.path == "/api/search":
            qs = parse_qs(u.query)
            qlist = [x for x in (qs.get("q") or [""])[0].splitlines() if x.strip()]
            if not qlist:
                return self._send(400, b'{"error":"missing q"}', "application/json")
            stream = (qs.get("stream") or ["0"])[0] == "1"
            try:
                limit = max(20, min(100, int((qs.get("limit") or ["20"])[0])))  # how many listings per product
            except ValueError:
                limit = 20
            platform = (qs.get("platform") or ["meesho"])[0].lower()
            if platform not in scraper.PLATFORMS:
                return self._send(400, b'{"error":"That marketplace is not available yet."}', "application/json")
            if stream:  # newline-delimited JSON: {"step": "..."} ... {"partial": [...]} ... {"done": {...}}
                self.send_response(200)
                self.send_header("Content-Type", "application/x-ndjson")
                self.send_header("Cache-Control", "no-store")
                self._cors()
                self.end_headers()
                emit = lambda o: (self.wfile.write((json.dumps(o) + "\n").encode()), self.wfile.flush())
                try:
                    # A newer search takes over: ask any running search to stop, then wait for its turn.
                    if not PUBLIC:
                        CANCEL.set()  # on your own machine a newer search replaces the running one; on the shared server everyone waits their turn
                    waited = 0
                    while not LOCK.acquire(timeout=1):
                        emit({"step": "Wrapping up your previous search…"})
                        waited += 1
                        if waited > 150:
                            emit({"error": "Things are a bit busy right now. Please try again in a moment."})
                            return
                    CANCEL.clear()
                except (BrokenPipeError, ConnectionResetError, OSError):
                    return  # the browser tab went away while waiting
                try:

                    def stop_if_cancelled():
                        if CANCEL.is_set():
                            raise Cancelled()

                    def on_step(m):
                        stop_if_cancelled()
                        emit({"step": m})

                    def on_rows(r):
                        stop_if_cancelled()
                        emit({"partial": r})

                    rows, report = scraper.scrape_many(
                        qlist, limit=limit, on_step=on_step, on_rows=on_rows, platform=platform
                    )
                    left = None
                    if PUBLIC:
                        use_one(self._uid)
                        left = uses_left(self._uid)
                    else:
                        scraper.save(platform + "_" + "_".join(qlist), rows)
                    emit({"done": {"rows": rows, "report": report, "left": left}})
                except Cancelled:
                    try:
                        emit({"cancelled": True})  # replaced by a newer search; let the old page go quiet
                    except Exception:
                        pass
                except (BrokenPipeError, ConnectionResetError):
                    pass  # visitor left mid-search
                except Exception as e:
                    print("search failed:", repr(e), flush=True)  # details stay in the server log
                    try:
                        emit({"error": "We couldn't finish that search. Please try again."})
                    except Exception:
                        pass
                finally:
                    LOCK.release()
                return
            if not LOCK.acquire(blocking=False):
                return self._send(
                    409, b'{"error":"The server is busy. Please try again in a moment."}', "application/json"
                )
            try:
                rows, report = scraper.scrape_many(qlist, limit=limit, platform=platform)
                if PUBLIC:
                    use_one(self._uid)
                else:
                    scraper.save(platform + "_" + "_".join(qlist), rows)
                return self._send(200, json.dumps({"rows": rows, "report": report}).encode(), "application/json")
            except Exception as e:
                return self._send(500, json.dumps({"error": str(e)}).encode(), "application/json")
            finally:
                LOCK.release()
        if u.path == "/api/history":
            items = []
            for f in sorted(scraper.OUT_DIR.glob("*.json"), key=lambda p: p.stat().st_mtime, reverse=True)[:30]:
                if f.stem == "bench" or f.stem.startswith(("amazon_", "etsy_")):
                    continue
                try:
                    rows = json.loads(f.read_text(encoding="utf-8"))
                    qs = sorted({r.get("query") for r in rows if r.get("query")})
                    items.append(
                        {
                            "id": f.stem,
                            "ts": int(f.stat().st_mtime),
                            "count": len(rows),
                            "queries": qs,
                            "platform": (rows[0].get("platform") if rows else "") or "meesho",
                        }
                    )
                except Exception:
                    pass
            return self._send(200, json.dumps({"items": items}).encode(), "application/json")
        if u.path == "/api/load":
            sid = (parse_qs(u.query).get("id") or [""])[0]
            f = scraper.OUT_DIR / f"{sid}.json"
            if not re.fullmatch(r"[\w\-]+", sid) or not f.exists():
                return self._send(404, b'{"error":"not found"}', "application/json")
            return self._send(
                200, json.dumps({"rows": json.loads(f.read_text(encoding="utf-8"))}).encode(), "application/json"
            )
        self._send(404, b"not found", "text/plain")

    _HITS = {}

    _PRIVATE = re.compile(
        r"phone|mobile|email|address|consignee|customer|contact|buyer|receiver|recipient|pin_?code|zip|cod|amount|payment|invoice",
        re.I,
    )

    @classmethod
    def _scrub(cls, o):
        """Drop anything that looks like personal or payment data before a courier answer is passed on."""
        if isinstance(o, dict):
            return {k: cls._scrub(v) for k, v in o.items() if not cls._PRIVATE.search(str(k))}
        if isinstance(o, list):
            return [cls._scrub(x) for x in o[:200]]
        return o

    def _track(self, qs):
        """Relay to Delhivery's tracking API (browsers can't call it directly). Same rules as api/track.js."""
        import time, urllib.request, urllib.error

        send = lambda code, obj: self._send(code, json.dumps(obj).encode(), "application/json")
        ip = self.client_address[0]
        now = time.time()
        hits = [t for t in self._HITS.get(ip, []) if now - t < 60]
        if len(hits) >= 120:
            return send(429, {"error": "Too many checks. Please wait a minute and try again."})
        hits.append(now)
        self._HITS[ip] = hits
        tid = (qs.get("id") or [""])[0].strip()
        if not re.fullmatch(r"[A-Za-z0-9_-]{6,40}", tid):
            return send(400, {"error": "Please enter a valid tracking number."})
        courier = (qs.get("courier") or ["delhivery"])[0].lower()
        if courier not in ("delhivery", "valmo", "shadowfax", "shiprocket", "indiapost"):
            return send(400, {"error": "Unknown courier."})
        # the same Node code that runs on Vercel (api/_lib/couriers.js), so what you test here is exactly what visitors get
        import subprocess

        try:
            p = subprocess.run(
                ["node", str(ROOT / "api" / "_cli.js"), "--lookup"],
                input=json.dumps({"courier": courier, "id": tid}).encode(),
                capture_output=True,
                timeout=30,
                env=os.environ.copy(),
            )
            out = json.loads(p.stdout.decode("utf-8") or "{}")
            return send(
                out.get("status", 502), out.get("body", {"error": "The courier could not be reached right now."})
            )
        except Exception:
            return send(502, {"error": "The courier could not be reached right now. Please try again."})

    def _tool(self):
        """Local test for the chat widgets: the same Node code that runs on Vercel (api/_cli.js --tool)."""
        import subprocess

        send = lambda code, obj: self._send(code, json.dumps(obj).encode(), "application/json")
        try:
            size = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            size = 0
        if size <= 0 or size > 20000:
            return send(400, {"error": "Bad request."})
        data = self.rfile.read(size)
        try:
            if json.loads(data.decode("utf-8")).get("tool") not in ("parcel", "profit", "price"):
                return send(400, {"error": "Unknown tool."})
            p = subprocess.run(
                ["node", str(ROOT / "api" / "_cli.js"), "--tool"],
                input=data,
                capture_output=True,
                timeout=40,
                env=os.environ.copy(),
            )
            out = json.loads(p.stdout.decode("utf-8") or "{}")
            return send(out.get("status", 502), out.get("body", {"error": "Sorry, something went wrong."}))
        except Exception:
            return send(502, {"error": "Sorry, something went wrong. Please try again."})

    def _chat(self):
        """Local test for the AI assistant: runs the same Node code that runs on Vercel (api/_cli.js)."""
        import subprocess

        send = lambda code, obj: self._send(code, json.dumps(obj).encode(), "application/json")
        try:
            size = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            size = 0
        if size <= 0 or size > 40000:
            return send(400, {"error": "Please type a message first."})
        data = self.rfile.read(size)
        try:
            body = json.loads(data.decode("utf-8"))
            body["token"] = (self.headers.get("Authorization") or "")[
                :4100
            ]  # the visitor's Google sign-in, checked by api/_lib/auth.js
            data = json.dumps(body).encode("utf-8")
            wants_stream = bool(body.get("stream"))
        except Exception:
            wants_stream = False
        if wants_stream:
            proc = subprocess.Popen(
                ["node", str(ROOT / "api" / "_cli.js"), "--stream"],
                stdin=subprocess.PIPE,
                stdout=subprocess.PIPE,
                stderr=subprocess.DEVNULL,
                env=os.environ.copy(),
            )
            proc.stdin.write(data)
            proc.stdin.close()
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream; charset=utf-8")
            self.send_header("Cache-Control", "no-cache, no-transform")
            self.send_header("Connection", "close")
            self.end_headers()
            try:
                for line in proc.stdout:
                    self.wfile.write(b"data: " + line.strip() + b"\n\n")
                    self.wfile.flush()
            except (BrokenPipeError, ConnectionResetError):
                proc.kill()  # the visitor pressed Stop or left the page
            finally:
                proc.stdout.close()
                proc.wait(timeout=5) if proc.poll() is not None else proc.kill()
            self.close_connection = True
            return
        try:
            p = subprocess.run(
                ["node", str(ROOT / "api" / "_cli.js")],
                input=data,
                capture_output=True,
                timeout=60,
                env=os.environ.copy(),
            )
            out = json.loads(p.stdout.decode("utf-8") or "{}")
            return send(out.get("status", 502), out.get("body", {"error": "Sorry, something went wrong."}))
        except Exception:
            return send(502, {"error": "Sorry, something went wrong. Please try again.", "code": "error"})

    def do_POST(self):
        """POST /api/pdf/trim?mode=bottom|all  - body = the raw PDF bytes. Processed in memory, never stored."""
        u = urlparse(self.path)
        if PUBLIC:  # the shared search server only answers searches
            return self._send(404, b'{"error":"not found"}', "application/json")
        if u.path == "/api/chat":
            return self._chat()
        if u.path == "/api/tool":
            return self._tool()
        if u.path not in ("/api/pdf/trim", "/api/pdf/sort"):
            return self._send(404, b'{"error":"not found"}', "application/json")
        sort = u.path == "/api/pdf/sort"
        err = lambda code, msg: self._send(code, json.dumps({"error": msg}).encode(), "application/json")
        if not self._authed():
            return err(401, "This app is private. Please open it using your access link.")
        if labeltrim is None:
            return err(503, "The PDF tool isn't available on this server right now.")
        try:
            size = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            size = 0
        if size <= 0:
            return err(400, "No file was received.")
        cap = labeltrim.MAX_SORT_BYTES if sort else labeltrim.MAX_BYTES
        if size > cap + 65536:
            return err(413, f"This is too large (limit {cap // (1024 * 1024)} MB).")
        data = self.rfile.read(size)
        q = parse_qs(u.query)
        if sort:
            # body = repeated [4-byte big-endian length][PDF bytes]
            blobs, pos = [], 0
            while pos + 4 <= len(data):
                n = int.from_bytes(data[pos : pos + 4], "big")
                pos += 4
                if n <= 0 or pos + n > len(data):
                    return err(400, "The upload was incomplete. Please try again.")
                blobs.append(data[pos : pos + n])
                pos += n
            by = (q.get("by") or ["pickup"])[0]
            by = by if by in ("pickup", "sku") else "pickup"
            trim = (q.get("trim") or ["1"])[0] != "0"
            if not PDF_SLOTS.acquire(timeout=60):
                return err(503, "Things are a bit busy right now. Please try again in a moment.")
            try:
                return self._send(
                    200,
                    json.dumps(labeltrim.as_json(labeltrim.sort_pdfs(blobs, by, trim))).encode(),
                    "application/json",
                )
            except labeltrim.PdfProblem as e:
                return err(400, str(e))
            except Exception as e:
                print("pdf sort failed:", type(e).__name__, flush=True)
                return err(500, "We couldn't sort those files. Please try other PDFs.")
            finally:
                PDF_SLOTS.release()
        mode = (q.get("mode") or ["bottom"])[0]
        mode = mode if mode in ("bottom", "all") else "bottom"
        if not PDF_SLOTS.acquire(timeout=60):
            return err(503, "Things are a bit busy right now. Please try again in a moment.")
        try:
            result = labeltrim.trim_pdf(data, mode)
            return self._send(200, json.dumps(labeltrim.as_json(result)).encode(), "application/json")
        except labeltrim.PdfProblem as e:
            return err(400, str(e))
        except Exception as e:
            print("pdf trim failed:", type(e).__name__, flush=True)  # never log file names or contents
            return err(500, "We couldn't process that file. Please try another PDF.")
        finally:
            PDF_SLOTS.release()


if __name__ == "__main__":
    print(
        f"SellerOne running on http://{HOST}:{PORT}" + ("  (private: access key required)" if ACCESS_KEY else ""),
        flush=True,
    )
    if PUBLIC:
        threading.Thread(target=_health_loop, daemon=True).start()
    ThreadingHTTPServer((HOST, PORT), H).serve_forever()
