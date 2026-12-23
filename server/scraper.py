"""Competitor scraper for Meesho and Flipkart. Uses only Lightpanda's own `fetch` command (~80-160 MB RAM) and the Python
standard library: no Playwright, no Selenium, no Chromium or Firefox.
Lightpanda has no layout engine, so Meesho's scroll-to-load never fires; later batches (20 each, up to 100)
are requested from inside the page instead."""

import csv, html as htmllib, json, re, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import quote, unquote

OUT_DIR = Path(__file__).parent / "output"
LP_BIN = Path(__file__).parent / "lightpanda-bin" / "lightpanda"
SITE = "https://www.meesho.com"
COLS = ["platform", "query", "title", "size", "price", "mrp", "off", "rating", "reviews", "tag", "dup", "url"]
PLATFORMS = ("meesho", "flipkart")


def get_size(s):
    p = re.search(r"pack of (\d+)", s, re.I)
    if p:
        return "pack of " + p.group(1)
    m = re.search(r"(\d+(?:\.\d+)?)\s?(cm|mm|inches|inch|ml|ltr|litre|kg|gm|pcs|pc|pack|l|g|m)\b", s, re.I)
    return m.group(1) + m.group(2).lower() if m else ""


def parse(items, query):
    seen, rows = set(), []
    for it in items:
        url = it["href"].split("?")[0]
        if url in seen:
            continue
        seen.add(url)
        parts = url.split("/")
        slug = unquote(parts[3] if len(parts) > 3 else "").replace("-", " ")
        tx = " | ".join(s.strip() for s in it["text"].split("\n") if s.strip())
        g = lambda rx: (re.search(rx, tx, re.I) or [None, ""])[1]
        rows.append(
            {
                "platform": "meesho",
                "query": query,
                "title": slug[:90],
                "slug": slug,
                "size": get_size(slug),
                "price": g(r"₹\s?([\d,]+)"),
                "rating": g(r"\b([1-5]\.\d)\b"),
                "reviews": g(r"([\d,]+)\s*Reviews"),
                "tag": "Supplier" if "Supplier" in tx else "",
                "dup": 0,
                "url": url,
            }
        )
    return rows


class _Cards(HTMLParser):
    """Collects every product link (<a href=".../p/ID">) with the text inside it."""

    def __init__(self):
        super().__init__()
        self.cur = None
        self.depth = 0
        self.out = []

    def handle_starttag(self, tag, attrs):
        if tag != "a":
            return
        if self.cur is None:
            href = dict(attrs).get("href") or ""
            if "/p/" in href:
                self.cur, self.depth = {"href": href, "text": []}, 1
        else:
            self.depth += 1

    def handle_endtag(self, tag):
        if tag == "a" and self.cur is not None:
            self.depth -= 1
            if self.depth == 0:
                self.out.append({"href": self.cur["href"], "text": "\n".join(self.cur["text"])})
                self.cur = None

    def handle_data(self, data):
        if self.cur is not None and data.strip():
            self.cur["text"].append(data.strip())


# Lightpanda has no layout, so Meesho's "load more on scroll" never fires. The page fetches each batch with a
# plain request; we ask for the next batches the same way, from inside the page, one after another.
INJECT = """(function(){var o=XMLHttpRequest.prototype.open,s=XMLHttpRequest.prototype.send;
XMLHttpRequest.prototype.open=function(m,u){this.__u=u;return o.apply(this,arguments)};
XMLHttpRequest.prototype.send=function(b){var x=this;if(/products\\/search/.test(x.__u||'')&&!window.__first){
x.addEventListener('load',function(){if(!window.__first&&x.status===200)window.__first=x.responseText})}return s.apply(this,arguments)};})();"""

WAIT_JS = """(function(){var W=window;
function slim(p){return (p.catalogs||[]).map(function(c){var a=c.catalog_reviews_summary,b=c.supplier_reviews_summary;
return{p:c.product_id,s:c.slug,m:c.min_product_price,ad:!!c.isAdProduct,a:a?{r:a.average_rating_str,n:a.rating_count}:null,b:b?{r:b.average_rating_str}:null}})}
if(!W.__job){if(!W.__first)return false;W.__job=1;var first;try{first=JSON.parse(W.__first)}catch(e){W.__done=1;return false}
W.__rows=slim(first);
(function next(i,cur){if(i>__PAGES__||!cur||!cur.cursor){W.__done=1;return}
var x=new XMLHttpRequest();x.open('POST','/api/v1/products/search');
x.setRequestHeader('Content-Type','application/json');x.setRequestHeader('Accept','application/json, text/plain, */*');x.setRequestHeader('MEESHO-ISO-COUNTRY-CODE','IN');
x.onload=function(){var j;try{j=JSON.parse(x.responseText)}catch(e){W.__done=1;return}
var r=slim(j);if(!r.length){W.__done=1;return}W.__rows=W.__rows.concat(r);setTimeout(function(){next(i+1,j)},250)};
x.onerror=function(){W.__done=1};
x.send(JSON.stringify({query:__QUERY__,type:'text_search',page:i,offset:(i-1)*20,limit:20,cursor:cur.cursor,isDevicePhone:false}))})(2,first)}
if(!W.__done)return false;
var e=document.getElementById('__o');if(!e){e=document.createElement('pre');e.id='__o';document.body.appendChild(e)}
e.textContent=JSON.stringify(W.__rows);return true})()"""


def _row_from_json(c, query):
    slug = unquote(c.get("s") or "").replace("-", " ")
    a, b = c.get("a"), c.get("b")  # a = normal listing reviews, b = supplier-listing reviews
    summ = a or b or {}
    n = (a or {}).get("n")
    return {
        "platform": "meesho",
        "query": query,
        "title": slug[:90],
        "slug": slug,
        "size": get_size(slug),
        "price": str(c.get("m") or ""),
        "rating": str(summ.get("r") or ""),
        "reviews": str(n) if n else "",
        "tag": "Supplier" if (b and not a) else "",
        "dup": 0,
        "url": f"{SITE}/{c.get('s')}/p/{c.get('p')}",
    }


def _search(query, want, wait=10):
    """Loads one Meesho search with `lightpanda fetch` and returns up to `want` listings (20 per batch)."""
    pages = max(1, -(-want // 20))
    ms = int((wait + 4 * (pages - 1)) * 1000)
    js = WAIT_JS.replace("__PAGES__", str(pages)).replace("__QUERY__", json.dumps(query))
    cmd = [
        str(LP_BIN),
        "fetch",
        f"{SITE}/search?q={quote(query)}",
        "--dump",
        "html",
        "--inject-script",
        INJECT,
        "--wait-until",
        "domcontentloaded",
        "--wait-selector",
        'a[href*="/p/"]',
        "--wait-script",
        js,
        "--wait-ms",
        str(ms),
        "--terminate-ms",
        str(ms + 10000),
    ]
    r = subprocess.run(cmd, capture_output=True, timeout=ms / 1000 + 25)
    doc = r.stdout.decode("utf-8", "replace")
    m = re.search(r'<pre id="__o">(.*?)</pre>', doc, re.S)
    if m:
        try:
            items = json.loads(htmllib.unescape(m.group(1)))
            seen, rows = set(), []
            for c in items:
                if c.get("ad") or c.get("p") in seen or not c.get("s"):
                    continue
                seen.add(c["p"])
                rows.append(_row_from_json(c, query))
            if rows:
                return rows[:want]
        except ValueError:
            pass
    # fallback: read the product cards that are in the page itself (first ~20 only)
    p = _Cards()
    p.feed(doc)
    items = [
        {"href": a["href"] if a["href"].startswith("http") else SITE + a["href"], "text": a["text"]} for a in p.out
    ]
    return parse(items, query)[:want]


# ---------------------------------------------------------------- Flipkart
FK_SITE = "https://www.flipkart.com"


def _fk_fetch(url, wait_ms=6000):
    """One Flipkart results page through Lightpanda. Flipkart returns the products inside the page itself."""
    cmd = [
        str(LP_BIN),
        "fetch",
        url,
        "--dump",
        "html",
        "--wait-until",
        "domcontentloaded",
        "--wait-ms",
        str(wait_ms),
        "--terminate-ms",
        str(wait_ms + 14000),
    ]
    r = subprocess.run(cmd, capture_output=True, timeout=wait_ms / 1000 + 30)
    return r.stdout.decode("utf-8", "replace")


def _fk_lines(block):
    """Visible text of one product block, one piece per line (scripts, styles and icons removed)."""
    b = re.sub(r"<(script|style)[^>]*>.*?</\1>", "", block, flags=re.S | re.I)
    b = re.sub(r"<svg\b.*?</svg>", "", b, flags=re.S | re.I)
    return [x.strip() for x in htmllib.unescape(re.sub(r"<[^>]+>", "\n", b)).split("\n") if x.strip()]


def parse_flipkart(doc, query):
    """Reads product blocks (<div data-id=...>) from a Flipkart results page. It reads the content (price, rating, ...)
    and not Flipkart's scrambled style names, which change often."""
    rows, seen = [], set()
    for part in re.split(r'(?=<div data-id=")', doc)[1:]:
        pid = re.match(r'<div data-id="([^"]+)"', part).group(1)
        blk = re.sub(r"<svg\b.*?</svg>", "", part, flags=re.S | re.I)[
            :9000
        ]  # icons (the big Assured badge) first, then cut
        href = re.search(r'href="(/[^"]*?/p/itm[^"]*)"', blk)
        if not href or pid in seen:
            continue
        lines = _fk_lines(blk)
        if any(l.lower() in ("ad", "sponsored") for l in lines[:6]):  # paid placements are not organic competitors
            continue
        seen.add(pid)
        path = htmllib.unescape(href.group(1)).split("?")[0]
        alt = re.search(r'<img[^>]*alt="([^"]*)"', blk)
        title = htmllib.unescape(alt.group(1)).strip() if alt and alt.group(1).strip() else (lines[0] if lines else "")
        prices = []
        for i, l in enumerate(lines):  # "₹288" in one piece, or "₹" and "999" on two lines
            m = re.fullmatch(r"₹\s?([\d,]+)", l) or (
                re.fullmatch(r"₹", l) and i + 1 < len(lines) and re.fullmatch(r"([\d,]+)", lines[i + 1])
            )
            if m:
                prices.append(int(m.group(1).replace(",", "")))
        price = prices[0] if prices else ""
        mrp = prices[1] if len(prices) > 1 and prices[1] > prices[0] else ""
        off = (re.search(r"(\d+)\s*%\s*off", " ".join(lines), re.I) or [None, ""])[1]
        rating = reviews = ""
        for i, l in enumerate(lines):
            if re.fullmatch(r"[1-5](\.\d)?", l) and i + 1 < len(lines) and re.fullmatch(r"\(([\d,]+)\)", lines[i + 1]):
                rating, reviews = l, lines[i + 1].strip("()")
                break
        slug = re.sub(r"\s+", " ", title).strip()
        rows.append(
            {
                "platform": "flipkart",
                "query": query,
                "title": slug[:90],
                "slug": slug.lower(),
                "size": get_size(slug),
                "price": str(price),
                "mrp": str(mrp),
                "off": str(off),
                "rating": rating,
                "reviews": reviews,
                "tag": "",
                "dup": 0,
                "url": f"{FK_SITE}{path}?pid={pid}",
            }
        )
    return rows


def _search_flipkart(query, want, wait=6, on_step=None):
    """Up to `want` Flipkart listings (about 40 per results page), one page at a time with a short pause."""
    rows, seen = [], set()
    for page in range(1, min(4, max(1, -(-want // 40)) + 1) + 1):
        doc = _fk_fetch(f"{FK_SITE}/search?q={quote(query)}&page={page}", int(wait * 1000))
        got = [r for r in parse_flipkart(doc, query) if r["url"] not in seen]
        if not got and page > 1:
            break
        for r in got:
            seen.add(r["url"])
            rows.append(r)
        if on_step:
            on_step(f"{query}: page {page}, {len(rows)} so far")
        if len(rows) >= want or not got:
            break
        time.sleep(2.5)  # be gentle with the site
    return rows[:want]


# Flipkart leaves ratings off many search cards (fashion especially); each product's own page carries them.
FK_RATE_TOP = 12  # listings per search that get a rating looked up
FK_RATE_SECONDS = 20  # total time spent on that, so the whole search stays well inside the website's 60 s limit
_RATINGS = {}  # product url -> (time read, rating, number of ratings)


def parse_fk_rating(doc):
    """(rating, number of ratings) from a Flipkart product page's structured data, or ("", "")."""
    m = re.search(r'"aggregateRating"\s*:\s*\{([^}]*)\}', doc)
    if not m:
        return "", ""
    val = re.search(r'"ratingValue"\s*:\s*"?([\d.]+)', m[1])
    n = re.search(r'"ratingCount"\s*:\s*"?(\d+)', m[1])
    if not val or not 0 < float(val[1]) <= 5:
        return "", ""
    return f"{float(val[1]):.1f}", f"{int(n[1]):,}" if n else ""


def _fk_rating(url):
    hit = _RATINGS.get(url)
    if hit and time.time() - hit[0] < 86400:
        return hit[1], hit[2]
    doc = _fk_fetch(url, 4000)
    rating, count = parse_fk_rating(doc)
    if rating:
        if len(_RATINGS) > 3000:
            _RATINGS.clear()
        _RATINGS[url] = (time.time(), rating, count)
    return rating, count


def add_flipkart_ratings(rows, query, deadline, on_step=None, on_rows=None):
    """Fills in missing ratings for the first matching listings, two pages at a time, until the deadline."""
    todo = sorted((r for r in rows if not r["rating"]), key=lambda r: not relevant(r, query))[:FK_RATE_TOP]
    for i in range(0, len(todo), 2):
        if time.time() > deadline - 3:  # a page takes about 2.5 s
            break
        if on_step:
            on_step(f"{query}: checking ratings, {i} of {len(todo)}")
        pair = todo[i : i + 2]
        with ThreadPoolExecutor(max_workers=2) as pool:
            jobs = [pool.submit(_fk_rating, r["url"]) for r in pair]
        for r, job in zip(pair, jobs):
            try:
                r["rating"], r["reviews"] = job.result()
            except Exception:
                pass  # one slow or missing page must not fail the search
        if on_rows:
            on_rows()


def _stem(w):
    return re.sub(r"s$", "", w) if len(w) > 3 else w


def relevant(row, query):
    """Same 'match all words' rule the UI uses by default."""
    words = [_stem(w) for w in query.lower().split()]
    return all(w in row["slug"].lower() for w in words)


def scrape_many(queries, limit=20, attempts=3, on_step=None, on_rows=None, platform="meesho"):
    """Searches each query on Meesho for up to `limit` listings (20-100). A short result is retried (each retry
    waits longer) because results sometimes arrive late. Returns (rows, report)."""
    if platform not in PLATFORMS:
        raise RuntimeError("That marketplace is not available yet")
    limit = max(20, min(100, int(limit or 20)))
    queries = [q.strip() for q in queries if q.strip()]
    if not LP_BIN.exists():
        raise RuntimeError("Lightpanda is not installed (expected at lightpanda-bin/lightpanda)")
    step = on_step or (lambda m: None)
    partial = on_rows or (lambda r: None)

    def dedup(rows):
        seen = {}
        for r in rows:
            seen.setdefault(r["url"], r)
        return list(seen.values())

    out, report = [], {}
    rate_time = FK_RATE_SECONDS  # shared by all queries in this request
    started = time.time()
    for qi, q in enumerate(queries, 1):
        pre = f"({qi}/{len(queries)}) {q}" if len(queries) > 1 else q
        best, log = [], []
        for i in range(attempts):
            step(f"{pre}: loading results" + (f" (retry {i})" if i else ""))
            try:
                rows = (
                    _search(q, limit, wait=10 + 10 * i)
                    if platform == "meesho"
                    else _search_flipkart(q, limit, wait=6 + 4 * i)
                )
            except Exception as e:
                log.append(f"attempt {i+1}: error {str(e).splitlines()[0][:60]}")
                continue
            same = len(rows) == len(best)  # same count twice in a row: retrying won't help
            if len(rows) > len(best):
                best = rows
            log.append(f"attempt {i+1}: {len(rows)}")
            if best and i == 0:
                partial(dedup(out + best))  # let the page show results early
            if len(best) >= min(limit, 20) or (same and i > 0):
                break
        if platform == "flipkart" and best and rate_time > 3:
            partial(dedup(out + best))
            began = time.time()
            stop = min(began + rate_time, started + 40)  # never push a long search past the website's limit
            add_flipkart_ratings(best, q, stop, on_step=step, on_rows=lambda: partial(dedup(out + best)))
            rate_time -= time.time() - began
        step(f"{pre}: {len(best)} found")
        report[q] = {"scraped": len(best), "relevant": sum(relevant(r, q) for r in best), "steps": log}
        out += best
        if best:
            partial(dedup(out))
    return dedup(out), report


def save(name, rows):
    OUT_DIR.mkdir(exist_ok=True)
    stem = re.sub(r"\W+", "_", name.strip().lower())[:40] + time.strftime("_%Y%m%d_%H%M%S")
    (OUT_DIR / f"{stem}.json").write_text(json.dumps(rows, indent=1, ensure_ascii=False), encoding="utf-8")
    with open(OUT_DIR / f"{stem}.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, COLS, extrasaction="ignore")
        w.writeheader()
        w.writerows(rows)
    return stem


if __name__ == "__main__":
    qs = sys.argv[1:] or [input("products (comma separated): ")]
    qs = [x for a in qs for x in a.split(",")]
    r, e = scrape_many(qs)
    print(f"{len(r)} items saved as output/{save('_'.join(qs), r)}.(csv|json)", e or "")
