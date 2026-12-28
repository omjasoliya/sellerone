#!/usr/bin/env python3
"""Builds ./dist: the static site for Vercel (no Analyzer, which needs a server). Run build.py first."""
import json, re, shutil, pathlib
H = pathlib.Path(__file__).resolve().parent.parent   # repository root
S = H / "site"        # website sources and generated pages
SH = H / "shared"     # code used by both the website and the serverless API
D = H / "dist"
D.mkdir(exist_ok=True)
for old in D.iterdir():                      # keep .vercel (project link) between builds
    if old.name != ".vercel":
        shutil.rmtree(old) if old.is_dir() else old.unlink()
import os
WITH_ANALYZER = os.environ.get("ANALYZER") == "1"      # ANALYZER=1: ship the Analyzer page (it talks to the search server in config.js)
skip = set() | (set() if WITH_ANALYZER else {"app.html", "tool.css", "tool.js"})
for f in sorted([*S.glob("*"), *SH.glob("*")]):
    if f.is_file() and f.suffix in (".html", ".css", ".js", ".svg", ".png", ".jpg", ".ico", ".woff2", ".xml", ".txt", ".webp", ".mp4", ".webmanifest", ".md") and f.name not in skip:
        shutil.copy2(f, D / f.name)
shutil.copytree(S / "vendor", D / "vendor")
shutil.copytree(SH, D / "shared")     # the API loads shared/parcel-core.js
if (H / "api").is_dir():
    shutil.copytree(H / "api", D / "api")
for f in D.glob("*.html"):
    t = f.read_text(encoding="utf-8")
    if not WITH_ANALYZER:
        t = re.sub(r'<!--ANALYZER-->.*?<!--/ANALYZER-->', "", t, flags=re.S)
        t = re.sub(r'<li>\s*<a href="app\.html"[^>]*>Analyzer</a>\s*</li>', "", t)
        t = t.replace('href="app.html"', 'href="labels.html"')
    # clean internal URLs (match the canonical + sitemap, no redirect hops): x.html -> /x, index.html -> /
    t = re.sub(r'href="(?!https?:|/|#|mailto:)([\w-]+)\.html(#[\w-]+)?"',
               lambda m: 'href="' + ("/" if m.group(1) == "index" else "/" + m.group(1)) + (m.group(2) or "") + '"', t)
    f.write_text(t, encoding="utf-8")
# Clean addresses (/labels instead of /labels.html). Vercel's built-in "cleanUrls" would also redirect Google's
# ownership file, which Google must be able to fetch directly, so the same behaviour is spelled out for our pages only.
pages = sorted(f.stem for f in D.glob("*.html") if f.stem not in ("index", "404") and not f.stem.startswith("google"))
clean_urls = {
    "cleanUrls": False,
    "redirects": [{"source": "/index.html", "destination": "/", "permanent": True}]
    + [{"source": f"/{n}.html", "destination": f"/{n}", "permanent": True} for n in pages]
    + [{"source": "/product-title-generator", "destination": "/ai-listing-writer", "permanent": True},
       {"source": "/product-title-generator.html", "destination": "/ai-listing-writer", "permanent": True}],
    "rewrites": [{"source": f"/{n}", "destination": f"/{n}.html"} for n in pages],
}
(D / "vercel.json").write_text(json.dumps({
    **clean_urls,
    "trailingSlash": False, "functions": {"api/chat.js": {"maxDuration": 30}, "api/tool.js": {"maxDuration": 25}, "api/search.js": {"maxDuration": 60}, "api/insights.js": {"maxDuration": 45}, "api/listing.js": {"maxDuration": 30}},
    "headers": [
        {"source": "/vendor/(.*)", "headers": [{"key": "Cache-Control", "value": "public, max-age=31536000, immutable"}]},
        {"source": "/(.*)", "headers": [{"key": "X-Content-Type-Options", "value": "nosniff"},
                                         {"key": "Referrer-Policy", "value": "strict-origin-when-cross-origin"},
                                         {"key": "Link", "value": '<https://sellerone.vercel.app/llms.txt>; rel="alternate"; type="text/plain"'}]},
        {"source": "/(llms.*)\\.txt", "headers": [{"key": "Content-Type", "value": "text/plain; charset=utf-8"}, {"key": "Cache-Control", "value": "public, max-age=3600"}]},
        {"source": "/(.*)\\.md", "headers": [{"key": "Content-Type", "value": "text/markdown; charset=utf-8"}, {"key": "Cache-Control", "value": "public, max-age=3600"}]},
        {"source": "/(.*)\\.(png|jpg|webp|mp4)", "headers": [{"key": "Cache-Control", "value": "public, max-age=86400, stale-while-revalidate=604800"}]}]}, indent=1) + "\n")
print(sorted(p.name for p in D.iterdir()))
