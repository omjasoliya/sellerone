#!/usr/bin/env python3
"""Generates the SellerOne static site (all pages share header/footer). Run: python3 build.py"""

import os, itertools
import re as _re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(
    ROOT, "site"
)  # pages, app.js, sitemap.xml and robots.txt are generated into site/ next to the hand-written assets

# ---------------------------------------------------------------- illustrations
_uid = itertools.count()


def person(
    skin="#e8b896",
    hair="#2b2118",
    shirt="#3b6cf4",
    bg1="#dfe7ff",
    bg2="#a9bdf5",
    beard=False,
    hl=False,
    glasses=False,
    headset=False,
):
    n = next(_uid)
    b = f'<path d="M72 118q0 14-8 22h40q-8-8-8-22z" fill="{hair}" opacity=".35"/>' if beard else ""
    h = (
        f'<path d="M64 84q-4-34 28-34t28 34q-6-14-28-14t-28 14z" fill="{hair}"/>'
        if not hl
        else f'<path d="M62 90q-6-44 30-44t30 44q-4-18-30-18t-30 18z" fill="{hair}"/><path d="M62 90q-2 30 6 46-12-14-6-46zM122 90q2 30-6 46 12-14 6-46z" fill="{hair}"/>'
    )
    g = (
        '<g fill="none" stroke="#222" stroke-width="2.5"><circle cx="80" cy="96" r="9"/><circle cx="104" cy="96" r="9"/><path d="M89 96h6"/></g>'
        if glasses
        else ""
    )
    hs = (
        '<path d="M64 96q-4-40 28-40t28 40" fill="none" stroke="#1b1b1b" stroke-width="4"/><rect x="58" y="92" width="9" height="18" rx="4" fill="#1b1b1b"/><rect x="117" y="92" width="9" height="18" rx="4" fill="#1b1b1b"/><path d="M62 108q4 20 22 22" fill="none" stroke="#1b1b1b" stroke-width="3"/>'
        if headset
        else ""
    )
    return f"""<svg viewBox="0 0 184 184" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="pg{n}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{bg1}"/><stop offset="1" stop-color="{bg2}"/></linearGradient></defs>
<rect width="184" height="184" fill="url(#pg{n})"/><path d="M20 190q4-52 72-52t72 52z" fill="{shirt}"/><path d="M78 138l14 18 14-18z" fill="{skin}"/><rect x="82" y="114" width="20" height="26" fill="{skin}"/>
<ellipse cx="92" cy="96" rx="29" ry="34" fill="{skin}"/>{h}{b}{g}{hs}<circle cx="81" cy="98" r="2.4" fill="#222"/><circle cx="103" cy="98" r="2.4" fill="#222"/><path d="M84 116q8 6 16 0" fill="none" stroke="#7a3b2e" stroke-width="2.6" stroke-linecap="round"/></svg>"""


PEOPLE = [
    dict(skin="#e9bd9a", hair="#2a1d14", shirt="#e5b873", bg1="#e7edff", bg2="#b9c9f7", beard=True, headset=True),
    dict(skin="#f1c7a8", hair="#6a3d20", shirt="#2f3b57", bg1="#efe6ff", bg2="#c7b8f2", hl=True),
    dict(skin="#c68b64", hair="#161212", shirt="#3b6cf4", bg1="#e0f0ff", bg2="#a8cdf2", glasses=True),
    dict(skin="#f0c3a3", hair="#d6a24f", shirt="#e0527a", bg1="#fff0e5", bg2="#f5c7a8", hl=True),
    dict(skin="#8d5a3c", hair="#101010", shirt="#1d8a6a", bg1="#e1f5ee", bg2="#a8dcc8", beard=True),
    dict(skin="#e3b08c", hair="#3a2a20", shirt="#f08a3c", bg1="#fff3df", bg2="#f3d09b"),
    dict(skin="#f3cdb3", hair="#8c4a2a", shirt="#7a5af0", bg1="#ece8ff", bg2="#c3b9f4", hl=True, glasses=True),
    dict(skin="#b97b55", hair="#1a1410", shirt="#303a52", bg1="#e6ecf6", bg2="#b6c3dc", beard=True),
]


def av(i):
    return person(**PEOPLE[i % len(PEOPLE)])


def icon(name, s=24):
    p = {
        "chat": '<path d="M21 15a2 2 0 0 1-2 2H8l-5 4V6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
        "cut": '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12"/>',
        "truck": '<path d="M1 6h13v10H1zM14 10h4l3 3v3h-7z"/><circle cx="6" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
        "sort": '<path d="M4 6h10M4 12h7M4 18h4M17 5v14M17 19l-3-3M17 19l3-3"/>',
        "search": '<circle cx="11" cy="11" r="7"/><path d="M21 21l-5-5"/>',
        "cal": '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/>',
        "clock": '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
        "link": '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1"/>',
        "video": '<rect x="2" y="6" width="14" height="12" rx="3"/><path d="M16 10l6-3v10l-6-3"/>',
        "bell": '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 21h4"/>',
        "users": '<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-7 7-7s7 3 7 7M17 4a4 4 0 0 1 0 8M22 21c0-3-2-5-4-6"/>',
        "globe": '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
        "zap": '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
        "shield": '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
        "chart": '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
        "mail": '<rect x="2" y="4" width="20" height="16" rx="3"/><path d="M3 7l9 6 9-6"/>',
        "arrow": '<path d="M7 17L17 7M8 7h9v9"/>',
        "edit": '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
        "upload": '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
        "receipt": '<path d="M5 3h14v18l-2.3-1.7L14.3 21 12 19.3 9.7 21l-2.4-1.7L5 21z"/><path d="M9 8h6M9 12h6"/>',
    }[name]
    return f'<svg width="{s}" height="{s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">{p}</svg>'


LOGO_MARK = '<svg width="22" height="22" viewBox="0 0 22 22" fill="#fff"><rect x="8" y="1.5" width="6" height="6" rx="1.4" transform="rotate(45 11 4.5)"/><rect x="1.5" y="8" width="6" height="6" rx="1.4" transform="rotate(45 4.5 11)"/><rect x="14.5" y="8" width="6" height="6" rx="1.4" transform="rotate(45 17.5 11)"/><rect x="8" y="14.5" width="6" height="6" rx="1.4" transform="rotate(45 11 17.5)"/></svg>'

CLOUDS = """<div class="clouds"><svg viewBox="0 0 1440 340" preserveAspectRatio="none"><defs><filter id="bl"><feGaussianBlur stdDeviation="9"/></filter><linearGradient id="fadeW" x1="0" y1="0" x2="0" y2="1"><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff"/></linearGradient></defs>
<g filter="url(#bl)" fill="#fff"><ellipse cx="90" cy="250" rx="190" ry="90"/><ellipse cx="300" cy="215" rx="170" ry="95" fill="#f3f6ff"/><ellipse cx="520" cy="260" rx="210" ry="90"/><ellipse cx="760" cy="220" rx="190" ry="100" fill="#f1f5ff"/><ellipse cx="990" cy="262" rx="200" ry="90"/><ellipse cx="1200" cy="215" rx="190" ry="100" fill="#f4f7ff"/><ellipse cx="1400" cy="255" rx="190" ry="90"/><rect x="0" y="270" width="1440" height="90"/></g>
<rect width="1440" height="340" fill="url(#fadeW)"/></svg></div>"""

NAV = [
    ("Home", "index.html"),
    ("Labels", "labels.html"),
    ("Profit", "meesho-profit-calculator.html"),
    ("GST", "meesho-gst-return.html"),
    ("AI Listing", "ai-listing-writer.html"),
    ("Track", "courier-tracking.html"),
    ("Assistant", "assistant.html"),
    ("Analyzer", "app.html"),
    ("Blog", "blog.html"),
]


def header(active, body):
    links = "".join(f'<li><a href="{h}" class="{"on" if h==active else ""}">{t}</a></li>' for t, h in NAV)
    return f"""<div class="shell"><header class="hero short">
<nav class="nav"><a class="logo" href="index.html" aria-label="SellerOne home"><img src="logo.svg" alt="SellerOne" width="185" height="44"></a><ul id="menu">{links}<li class="menu-cta"><a class="btn" href="labels.html">Open Label Tools</a></li></ul><a class="btn sm" href="labels.html">Open Label Tools</a><button class="burger" aria-label="Open menu" aria-expanded="false" aria-controls="menu" id="burger" type="button"><span></span><span></span><span></span></button></nav>
{body}{CLOUDS}</header></div>"""


def header_app(active):
    """A slim top bar (same menu) for app-like pages such as the assistant: no marketing banner."""
    nav = _re.search(r'<nav class="nav">.*?</nav>', header(active, ""), _re.S).group(0)
    return f'<header class="appbar">{nav}</header>'


def footer():
    col = (
        lambda t, items: f"<div><h5>{t}</h5><ul>"
        + "".join(f'<li><a href="{h}">{x}</a></li>' for x, h in items)
        + "</ul></div>"
    )
    return f"""<footer><div class="wrap"><div class="f-grid">
<div class="f-brand"><a class="logo" href="index.html" aria-label="SellerOne home"><img src="logo.svg" alt="SellerOne" width="160" height="38"></a><p>SellerOne is a free website for online sellers in India. Crop and sort shipping labels, get your Meesho GST numbers ready, track parcels and know your real profit.</p></div>
{col("Tools",[("Label Cropper","labels.html"),("Pickup Sorting","labels.html"),("SKU Sorting","labels.html"),("Profit Calculator","meesho-profit-calculator.html"),("GST Return Helper","meesho-gst-return.html"),("AI Listing Writer","ai-listing-writer.html"),("Courier Tracking","courier-tracking.html"),("AI Assistant","assistant.html"),("Analyzer","app.html")])}
{col("Label crop",[("Meesho label crop","meesho-label-crop.html"),("Flipkart label crop","flipkart-label-crop.html"),("Amazon label crop","amazon-label-crop.html"),("Label cropper","label-cropper.html")])}
{col("Learn",[("Blog","blog.html"),("GSTR-1 guide","how-to-file-gstr-1-for-meesho-sales.html"),("How it works","index.html#how"),("Questions","index.html#faq"),("About","about.html")])}
{col("Legal",[("Contact","contact.html"),("Privacy Policy","privacy.html"),("Terms of Service","terms.html"),("Disclaimer","disclaimer.html"),("Credits","credits.html")])}
</div><div class="copy"><span>&copy; 2026 SellerOne</span><span>Not affiliated with Meesho, Flipkart, Amazon or any courier company.</span></div></div></footer>"""


import json as _json, re as _re
from html import unescape as _unesc

SITE_URL = os.environ.get("SITE_URL", "https://sellerone.vercel.app").rstrip("/")
OG_IMAGE = SITE_URL + "/og-image.png"
DEFAULT_DESC = "SellerOne: free label cropper and sorting tools for Meesho, Flipkart and Amazon sellers. Crop shipping label PDFs, sort by courier and SKU."
SITEMAP = []  # (path, priority) collected for sitemap.xml
MOTION_SKIP = {"labels.html", "assistant.html", "app.html", "meesho-profit-calculator.html", "courier-tracking.html", "ai-listing-writer.html", "meesho-gst-return.html"}
PAGEMETA = {}  # fname -> (title, description), used for llms.txt


def strip_tags(t):
    return _re.sub(r"\s+", " ", _re.sub(r"<[^>]+>", "", t)).strip()


def esc_attr(t):
    return strip_tags(t).replace("&amp;", "&").replace("&", "&amp;").replace('"', "&quot;")


def pretty(d):
    y, m, dd = d.split("-")
    return f"{int(dd)} {['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][int(m)-1]} {y}"


def url_for(fname):
    return SITE_URL + ("/" if fname == "index.html" else "/" + fname[:-5])


AI_FAB = '<a class="ai-fab" href="assistant.html" aria-label="Ask the SellerOne AI assistant"><span class="halo" aria-hidden="true"></span><span class="core"><img src="logo-mark.svg" width="38" height="38" alt=""></span><span class="tip">Ask SellerOne AI</span></a>'


UPDATED = "2026-12-28"  # date the page content last changed; bump it when you edit pages


def dated_ld(ld, fname, title, desc):
    """Every indexable page says when it was updated and where it sits (WebPage + breadcrumb)."""
    kinds = {x.get("@type") for x in ld}
    pages = [x for x in ld if x.get("@type") in ("WebPage", "AboutPage", "ContactPage")]
    for x in pages:
        x["dateModified"] = UPDATED
    if not pages and "BlogPosting" not in kinds:
        ld.append(
            {
                "@context": "https://schema.org",
                "@type": "WebPage",
                "name": strip_tags(title),
                "description": strip_tags(desc),
                "url": url_for(fname),
                "dateModified": UPDATED,
                "inLanguage": "en-IN",
            }
        )
    if "BreadcrumbList" not in kinds and fname != "index.html":
        short = strip_tags(title).split(" | ")[0].split(" – ")[0]
        ld.append(crumbs_ld([("Home", "/"), (short, "/" + fname[:-5])]))
    return ld


def page(fname, title, active, hero, main, extra_head="", extra_body="", seo=None):
    seo = seo or {}
    full_title = seo.get("title") or f"{title} – SellerOne"
    desc = seo.get("desc") or DEFAULT_DESC
    canon = url_for(fname)
    ld = list(seo.get("ld") or [])
    if not seo.get("noindex"):
        ld = dated_ld(ld, fname, full_title, desc)
    ldhtml = "".join(
        '<script type="application/ld+json">' + _json.dumps(x, ensure_ascii=False, separators=(",", ":")) + "</script>"
        for x in ld
    )
    robots = "noindex,follow" if seo.get("noindex") else "index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1"
    if not seo.get("noindex"):
        SITEMAP.append((fname, seo.get("priority", "0.6")))
        PAGEMETA[fname] = (strip_tags(full_title), strip_tags(desc))
    motion = fname not in MOTION_SKIP and not seo.get("appbar") and not seo.get("noindex")
    motion_attr = " data-motion" if motion else ""
    motion_js = (
        '<script defer src="vendor/gsap.min.js"></script><script defer src="vendor/ScrollTrigger.min.js"></script><script defer src="vendor/lenis.min.js"></script><script defer src="motion.js"></script>'
        if motion
        else ""
    )
    html = f"""<!doctype html><html lang="en-IN"{motion_attr}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{esc_attr(full_title)}</title><meta name="description" content="{esc_attr(desc)}">
<meta name="robots" content="{robots}">{"" if seo.get("no_canonical") else f'<link rel="canonical" href="{canon}">'}<link rel="alternate" type="text/plain" title="LLMs.txt" href="/llms.txt"><meta name="theme-color" content="#3b6cf4">
<meta property="og:type" content="{seo.get("og_type", "website")}"><meta property="og:site_name" content="SellerOne"><meta property="og:title" content="{esc_attr(full_title)}"><meta property="og:description" content="{esc_attr(desc)}"><meta property="og:url" content="{canon}"><meta property="og:image" content="{OG_IMAGE}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:locale" content="en_IN">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="{esc_attr(full_title)}"><meta name="twitter:description" content="{esc_attr(desc)}"><meta name="twitter:image" content="{OG_IMAGE}">
<link rel="icon" href="/favicon.ico" sizes="48x48"><link rel="icon" type="image/svg+xml" href="/logo-mark.svg"><link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><link rel="manifest" href="/site.webmanifest">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="styles.css">{extra_head}{ldhtml}</head><body>
{header_app(active) if seo.get('appbar') else header(active, hero)}{main}{footer()}{'' if seo.get('appbar') else AI_FAB}<script src="app.js"></script>{extra_body}{motion_js}</body></html>"""
    open(os.path.join(OUT, fname), "w").write(html)


def page_hero(tag, h1, p, cta="Get Started Free", href="pricing.html"):
    return f'<div class="page-hero"><span class="tag">{tag}</span><h1>{h1}</h1><p>{p}</p><a class="btn" href="{href}">{cta}</a></div>'


# ---------------------------------------------------------------- shared sections
def trusted():
    L = [
        ('<circle cx="20" cy="20" r="17" fill="#d4d6dc"/>', "Logoipsum"),
        (
            '<g stroke="#222" stroke-width="4" stroke-linecap="round"><path d="M20 3v8M20 29v8M3 20h8M29 20h8M8 8l5.500 5.500M26.500 26.500L32 32M32 8l-5.500 5.500M13.500 26.500L8 32"/></g>',
            "Logoipsum",
        ),
        (
            '<circle cx="20" cy="20" r="19" fill="#222"/><path d="M23 8L12 22h7l-2 10 11-14h-7z" fill="#fff"/>',
            "Logoipsum",
        ),
        (
            '<g fill="#222"><path d="M3 12c10-8 24 8 34 0v5C27 25 13 9 3 17zM3 23c10-8 24 8 34 0v5C27 36 13 20 3 28z"/></g>',
            "Logoipsum",
        ),
    ]
    return (
        '<section class="trusted"><div class="wrap"><h3>Trusted By 14K Companies Worldwide</h3><div class="logos">'
        + "".join(f'<span><svg viewBox="0 0 40 40">{s}</svg>{t}</span>' for s, t in L)
        + "</div></div></section>"
    )


def schedule():
    items = [
        ("link", "Connect Your Calendars", ""),
        (
            "clock",
            "Add Your Availability",
            "From advanced prospected targeting and AI powered personalization then strategic",
        ),
        ("video", "Connect Conferences Tool", ""),
        ("globe", "Share Your Schedule Link", ""),
    ]
    acc = "".join(
        f'<div class="it{" on" if i==1 else ""}"><span class="ic">{icon(ic)}</span><span class="tx">{t}<small>{d}</small></span></div>'
        for i, (ic, t, d) in enumerate(items)
    )
    cal = "".join(f'<i{" class=s" if d==9 else ""}>{d}</i>' for d in range(1, 29))
    mock = f"""<div class="mock"><div class="m m-b"></div>
<div class="m m-a"><h6>Enter Your Email</h6><div class="f">Your email</div><div class="f">Full name</div><div class="nx">Next</div></div>
<div class="m m-c"><h6>Choose Time</h6><div class="tl"><i>10:00</i><i>10:30</i><i>11:00</i><i>11:30</i><i>12:00</i><i>12:30</i></div><div class="cal7">{cal}</div><div class="nx">Next</div></div></div>"""
    global SCHED_GRID
    SCHED_GRID = f'<div class="sched-grid reveal"><div class="acc">{acc}</div>{mock}</div>'
    return f"""<section class="sec" style="padding-bottom:0"><div class="wrap center reveal"><span class="tag">Quickly Schedule, Easily Track</span><h2 class="h2">Schedule Smarter Work Better</h2></div>
<div class="wrap">{SCHED_GRID}</div>
<div class="sky"><div class="soc" style="left:calc(50% - 560px)"></div><div class="soc" style="right:calc(50% - 560px);background:#0a66c2"></div>{CLOUDS}</div></section>"""


QUOTES = [
    (
        "I manage clients across different time zones, and this software has been a lifesaver. The automatic time zone adjustment ensures no confusion.",
        "Roxane Barrionuevo",
        "Echale Ganas",
        0,
    ),
    (
        "The seamless integration with Google Calendar and Zoom is fantastic. I can schedule meetings in seconds, and reminders keep everyone on track.",
        "Jared Aquilina",
        "Local Guide Lv2",
        2,
    ),
    (
        "Our whole team uses this and productivity has skyrocketed. No more missed meetings or double bookings across departments.",
        "Ike Bams",
        "Owner, Bluebolt",
        4,
    ),
    (
        "It is so clean and intuitive. Even my clients find it easy to use. It truly changed how I plan my week.",
        "Maya Chen",
        "Founder, Nimbus",
        1,
    ),
    (
        "The reminders alone are worth it. I never miss a meeting anymore, and my clients appreciate the professionalism it adds to our process.",
        "Eric Dodoo-Amoo",
        "Owner, Odash Company",
        7,
    ),
    (
        "We used to spend hours trying to coordinate team calls. Now everyone's availability is visible and scheduling takes seconds. It's a game changer.",
        "Adam Vagely",
        "Sole Consulting",
        5,
    ),
    (
        "As a freelancer, this tool saves me hours every single week and helps me lock in clients faster than ever before.",
        "Miro Hess",
        "Owner, Hess Studio",
        3,
    ),
    (
        "Onboarding took ten minutes. Our support team now books customer calls straight from the help center with zero friction.",
        "Priya Nair",
        "Head of Support, Loop",
        6,
    ),
]


def testimonials(head=True):
    def card(q, n, r, i):
        return f'<div class="t"><div class="st">★★★★★</div><p>“{q}”</p><div class="by"><span class="av">{av(i)}</span><div><b>{n}</b><small>{r}</small></div></div><span class="q">”</span></div>'

    a = "".join(card(*q) for q in QUOTES[:4])
    b = "".join(card(*q) for q in QUOTES[4:])
    return f"""<section class="testi"><div class="wrap center reveal"><span class="tag">Feedback From Our Community</span><h2 class="h2">Join Thousands Of Satisfied Users</h2></div>
<div class="mq reveal"><div class="track">{a*2}</div><div class="track rev">{b*2}</div></div></section>"""


def thumb(kind):
    pal = {0: ("#f3f5fb", "#3b6cf4"), 1: ("#f0ecff", "#7152e8"), 2: ("#e8ebf3", "#1f2937")}[kind % 3]
    bars = "".join(
        f'<rect x="{150+ (i%7)*26}" y="{58+(i//7)*22}" width="18" height="14" rx="3" fill="{pal[1]}" opacity="{.18 if i not in (9,16) else 1}"/>'
        for i in range(21)
    )
    return f"""<svg viewBox="0 0 380 220" preserveAspectRatio="xMidYMid slice"><rect width="380" height="220" fill="{pal[0]}"/>
<rect x="30" y="26" width="320" height="168" rx="12" fill="#fff" stroke="#e1e6f4"/><rect x="30" y="26" width="110" height="168" rx="12" fill="{pal[1]}" opacity=".08"/>
<rect x="46" y="44" width="60" height="8" rx="4" fill="{pal[1]}"/><rect x="46" y="66" width="78" height="6" rx="3" fill="#cfd6ea"/><rect x="46" y="82" width="64" height="6" rx="3" fill="#cfd6ea"/><rect x="46" y="98" width="72" height="6" rx="3" fill="#cfd6ea"/>
<rect x="150" y="40" width="120" height="8" rx="4" fill="#222" opacity=".75"/>{bars}<rect x="260" y="150" width="70" height="26" rx="7" fill="{pal[1]}"/></svg>"""


POSTS = [
    ("Calendar Management", "The Future of Online Meetings: What Professionals Should Expect in 2025"),
    ("Workflow Optimization", "The Power of Integrations: Connect Your Calendar with Zoom, Slack &amp; More"),
    ("Task Management", "The Psychology of Time Management: Why We Struggle and How To Fix It"),
    ("Productivity", "10 Scheduling Habits of Highly Effective Remote Teams"),
    ("Product Updates", "Introducing Team Availability: Find the Perfect Slot in One Click"),
    ("Guides", "A Complete Guide to Time Zones for Global Teams"),
]


def post(i, p):
    return f'<a class="post" href="#"><div class="thumb">{thumb(i)}</div><span class="cat">{p[0]}</span><h4>{p[1]}</h4><span class="rm">Read More {icon("arrow",16)}</span></a>'


def blog(n=3):
    return f"""<section class="blog"><div class="wrap"><div class="top reveal"><div><span class="tag">Insights Tips And Tricks</span><h2 class="h2">Read Our Latest Blog Posts</h2></div><a class="btn sm" href="resources.html">Read the Full Article</a></div>
<div class="posts reveal">{"".join(post(i,p) for i,p in enumerate(POSTS[:n]))}</div></div></section>"""


def cta():
    scr = '<svg viewBox="0 0 430 280" preserveAspectRatio="xMidYMid slice" width="100%" height="100%"><rect width="430" height="280" fill="#f6f8ff"/><rect width="430" height="280" fill="url(#cg)"/><defs><linearGradient id="cg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e8eeff"/><stop offset="1" stop-color="#b9c9f7"/></linearGradient></defs><g transform="translate(110 20) scale(1.1)"><foreignObject width="184" height="184"></foreignObject></g></svg>'
    return f"""<section class="cta" id="cta"><div class="wrap"><div class="cta-box reveal"><h2>Transform Way You Schedule</h2><p>Empower yourself team with smarter time management best effortless.</p>
<form class="cta-form" onsubmit="return false"><input type="email" placeholder="Email Address" aria-label="Email"><button class="btn sm">Start Free Trial Now</button></form>
<div class="laptop"><div class="scr" style="background:#e8eeff"><div style="position:absolute;inset:0">{av(3)}</div><div style="position:absolute;right:14px;bottom:14px;background:#fff;border-radius:12px;padding:10px 14px;font-size:12px;font-weight:600;box-shadow:0 10px 24px -8px rgba(0,0,0,.3)">Schedule Confirmed<br><span style="background:#3b6cf4;color:#fff;border-radius:5px;padding:2px 8px;font-size:10px;font-weight:500">Hello Guys!</span></div></div><div class="base"></div><div class="gdot">{icon("video",24).replace('currentColor','#fff')}</div></div></div></div></section>"""


def checks(items):
    return '<ul class="checks">' + "".join(f"<li>{i}</li>" for i in items) + "</ul>"


def fcards(rows):
    return (
        '<div class="cards3">'
        + "".join(
            f'<div class="fc reveal"><div class="ic">{icon(i,28)}</div><h3>{t}</h3><p>{d}</p></div>' for i, t, d in rows
        )
        + "</div>"
    )


# ---------------------------------------------------------------- HOME
import seo_landings, seo_articles

LAND = {l["slug"]: l for l in seo_landings.LANDINGS}
ART = {x["slug"]: x for x in seo_articles.ARTICLES}


def tool_cards(rows, cls="cards3"):
    def card(i, t, d, h, l):
        feat = " fc-feat" if t == "AI Assistant" else ""
        return f'<div class="fc reveal{feat}"><div class="ic">{icon(i,28)}</div><div class="fc-b"><h3>{t}</h3><p>{d}</p><a class="fc-link" href="{h}">{l} &rarr;</a></div></div>'

    return f'<div class="{cls}">' + "".join(card(*r) for r in rows) + "</div>"


def faq_html(faqs):
    return (
        '<div class="faq">'
        + "".join(f"<details><summary>{q}</summary><p>{a}</p></details>" for q, a in faqs)
        + "</div>"
    )


def faq_ld(faqs):
    return {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        "mainEntity": [
            {
                "@type": "Question",
                "name": _unesc(strip_tags(q)),
                "acceptedAnswer": {"@type": "Answer", "text": _unesc(strip_tags(a))},
            }
            for q, a in faqs
        ],
    }


def crumbs_ld(items):
    return {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        "itemListElement": [
            {"@type": "ListItem", "position": i + 1, "name": n, "item": SITE_URL + p} for i, (n, p) in enumerate(items)
        ],
    }


def crumbs_html(items):
    return (
        '<nav class="crumbs" aria-label="Breadcrumb">'
        + " <span>&rsaquo;</span> ".join(
            f'<a href="{h}">{n}</a>' if h else f'<span aria-current="page">{n}</span>' for n, h in items
        )
        + "</nav>"
    )


def blog_cards(slugs):
    return (
        '<div class="cards3 posts3">'
        + "".join(
            f'<a class="fc reveal post3" href="{x}.html"><span class="pmeta">{pretty(ART[x]["date"])} &middot; {ART[x]["read"]} min read</span><h3>{ART[x]["h1"]}</h3><p>{ART[x]["excerpt"]}</p><span class="fc-link">Read the guide &rarr;</span></a>'
            for x in slugs
        )
        + "</div>"
    )


HOME_FAQ = [
    (
        "What is a label cropper?",
        "A label cropper removes the blank space around a shipping label inside a PDF, so each page is only as large as its content. SellerOne does it automatically for every page in the file.",
    ),
    (
        "How do I crop Meesho labels?",
        'Open the label tools, drop in your Meesho label PDF, keep <b>Remove empty space</b> selected and download the result. <a href="meesho-label-crop.html">See the Meesho label crop guide</a>.',
    ),
    (
        "Can I crop Flipkart and Amazon labels too?",
        'Yes. Cropping works on any label PDF because it looks at what is printed on each page. See <a href="flipkart-label-crop.html">Flipkart label crop</a> and <a href="amazon-label-crop.html">Amazon label crop</a>. Sorting by courier and SKU is built for Meesho labels.',
    ),
    ("Is the label cropper free?", "Yes, the label tools are free to use."),
    (
        "Are my labels stored anywhere?",
        "Cropping and sorting run in your browser. We also keep a copy of the PDFs you upload, stored securely. They are private: other visitors can never see them.",
    ),
    (
        "Will it change how my labels look?",
        "No. Cropping only changes where each page ends, and sorting only changes the page order. Text and barcodes are not redrawn.",
    ),
    (
        "How are SKUs ordered?",
        "From Z to A. Variants of one product, for example 1S and 1A, stay together, with the variant that has the higher total quantity first.",
    ),
    ("What if a label has no courier name?", "It is placed at the end, and we tell you how many labels were affected."),
    ("Can I use it on my phone?", "Yes for small files. Very large files are quicker on a computer."),
    (
        "Is there a Meesho profit calculator?",
        'Yes. The <a href="meesho-profit-calculator.html">Meesho profit calculator</a> shows your profit per order after GST, shipping, packaging, ads and returns, and the selling price you need for a target margin.',
    ),
    (
        "Can SellerOne help with my Meesho GST return?",
        'Yes. The <a href="meesho-gst-return.html">Meesho GST return helper</a> turns your monthly Meesho GST report into the numbers for GSTR-1 and GSTR-3B, after returns, and points out GST rates to check. It does not file the return for you.',
    ),
]
home_hero = """<div class="hh"><div class="hh-copy">
<h1>Grow your online sales with <em>less work</em></h1>
<p>Crop and sort Meesho, Flipkart and Amazon shipping labels, get your Meesho GST numbers ready, track parcels from five couriers and know your real profit on every order.</p>
<div class="hero-btns"><a class="btn" href="labels.html">Crop my labels</a><a class="btn ghost" href="assistant.html">Ask the AI assistant</a></div>
<ul class="hh-trust"><li><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>Free to use</li><li><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>No app to install</li><li><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>Made for India</li></ul></div>
<div class="hh-art"><span class="hh-blob" aria-hidden="true"></span><span class="hh-dots" aria-hidden="true"></span><span class="hh-sun" aria-hidden="true"></span>
<img class="hh-cut hh-k2" src="seller-cut-2.webp" width="351" height="520" alt="A smiling seller holding her parcels" loading="eager" decoding="async">
<img class="hh-cut hh-k3" src="seller-cut-3.webp" width="444" height="680" alt="A confident seller carrying a parcel" loading="eager" decoding="async">
<img class="hh-cut hh-k1" src="seller-cut-1.webp" width="434" height="720" alt="A smiling online seller packing a parcel" fetchpriority="high" decoding="async">
<span class="hh-counter" aria-hidden="true"></span>
<span class="hh-badge hh-b1" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span><span class="hh-badge hh-b2" aria-hidden="true"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8M12 13v8"/></svg></span><span class="hh-badge hh-b3" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/></svg></span>
</div></div>"""
GLANCE = [
    ("labels.html", "Label cropper and sorter", "Crops label PDFs and sorts Meesho labels by courier and SKU", "Not needed"),
    ("meesho-profit-calculator.html", "Profit calculator", "Shows profit per order after GST, shipping, ads and returns", "Not needed"),
    ("meesho-gst-return.html", "GST return helper", "Turns Meesho GST files into GSTR-1 and GSTR-3B numbers and checks GST rates", "Not needed"),
    ("courier-tracking.html", "Courier tracking", "Tracks Delhivery, Valmo, Shadowfax, Shiprocket and India Post parcels", "Not needed"),
    ("ai-listing-writer.html", "AI listing writer", "Writes product titles, descriptions and search words", "Google"),
    ("assistant.html", "AI assistant", "Answers questions about parcels, profit, price and labels", "Google"),
    ("app.html", "Competitor analyzer", "Compares competitor listings on Meesho and Flipkart", "Google"),
]


def glance_row(href, name, what, signin):
    row = f'<tr><th scope="row"><a href="{href}">{name}</a></th><td>{what}</td><td>{signin}</td></tr>'
    return f"<!--ANALYZER-->{row}<!--/ANALYZER-->" if href == "app.html" else row


GLANCE_HTML = f"""<section class="sec glance" id="glance"><div class="wrap center"><h2 class="h2">SellerOne at a glance</h2>
<p class="lead">SellerOne is a free website for online sellers in India. It crops and sorts shipping labels, prepares Meesho GST numbers, tracks parcels and works out your profit on every order.</p>
<table><thead><tr><th scope="col">Tool</th><th scope="col">What it does</th><th scope="col">Sign-in</th></tr></thead><tbody>{"".join(glance_row(*r) for r in GLANCE)}</tbody></table></div></section>"""
# Numbers below are the ones the helper shows for its own made-up example.
GST_ROWS = [
    ("Table 7", "Sales by customer state", "8 states"),
    ("Table 12", "Sales by product code", "4 codes"),
    ("Table 14", "Total sold through Meesho", "&#8377;50,846.99"),
    ("GSTR-3B", "GST on these sales", "&#8377;2,389.03"),
]
GST_BAND = f"""<section class="sec gb-sec" id="gst-helper"><div class="wrap"><div class="gb">
<div class="gb-copy"><span class="tag">For GST day</span><h2 class="h2 reveal">Meesho GST files in, GSTR-1 numbers out</h2>
<p>Meesho gives you one long list of orders. The GST portal asks for totals. Add your monthly GST report and see each total next to the table it belongs in.</p>
{checks(["Returns are taken off for you", "Points out GST rates that look wrong", "Files stay on your device"])}
<div class="hero-btns"><a class="btn" href="meesho-gst-return.html">Prepare my GST numbers</a><a class="btn ghost" href="how-to-file-gstr-1-for-meesho-sales.html">Read the GSTR-1 guide</a></div></div>
<div class="gb-art reveal"><p class="gb-cap"><b>November 2026</b><span>Example, made-up numbers</span></p>
<ul>{"".join(f"<li><b>{a}</b><span>{b}</span><em>{c}</em></li>" for a, b, c in GST_ROWS)}</ul></div>
</div></div></section>"""
home_main = f"""{GLANCE_HTML}<section class="sec" id="tools" style="padding-top:0"><div class="wrap center"><span class="tag">What you can do</span><h2 class="h2 reveal">From packing day to GST day</h2>
<p class="lead reveal">Pick the job in front of you. The label, profit, GST and tracking tools need no sign-in.</p>
{tool_cards([("cut","Label Cropper","Crop the blank area under each label and invoice. Everything else stays exactly as it is.","labels.html","Crop my labels"),
 ("truck","Pickup Sorting","Groups Meesho labels by courier partner, then by SKU from Z to A. Download one PDF per courier for handover.","labels.html","Sort by courier"),
 ("sort","SKU Sorting","Puts every label in SKU order from Z to A. Variants of one product, like 1S and 1A, stay together.","labels.html","Sort by SKU"),
 ("chart","Profit Calculator","See what you really keep on a Meesho order after GST, shipping, ads and returns, and the price to set.","meesho-profit-calculator.html","Calculate my profit"),
 ("receipt","GST Return Helper","Add your monthly Meesho GST files and get GSTR-1 and GSTR-3B numbers after returns, with a check on your GST rates.","meesho-gst-return.html","Prepare my GST numbers"),
 ("truck","Courier Tracking","Check where a Delhivery, Valmo, Shadowfax, Shiprocket or India Post parcel is with its tracking number. Paste several at once.","courier-tracking.html","Track a parcel"),
 ("chat","AI Assistant","Ask in plain words. It checks your parcels, works out your profit and the right price, and answers label questions. Sign in with Google to chat.","assistant.html","Ask the assistant")])}</div></section>
{GST_BAND}
<section class="sec" style="background:var(--soft)" id="crop-guides"><div class="wrap center"><span class="tag">Label crop for every marketplace</span><h2 class="h2 reveal">Crop labels from Meesho, Flipkart and Amazon</h2>
<p class="lead reveal">Cropping works on any label PDF. Pick your marketplace for a short guide.</p>
{tool_cards([("cut","Meesho label crop","Remove the empty space under Meesho labels and invoices, then sort by courier and SKU.","meesho-label-crop.html","Meesho label crop"),
 ("cut","Flipkart label crop","Trim Flipkart label PDFs for cleaner printing, many pages at once.","flipkart-label-crop.html","Flipkart label crop"),
 ("cut","Amazon label crop","Crop Amazon shipping labels, even when pages have different sizes.","amazon-label-crop.html","Amazon label crop")])}</div></section>
<!--ANALYZER--><section class="sec"><div class="wrap center"><span class="tag">Competitor Analyzer</span><h2 class="h2 reveal">See what competitors charge</h2>
<p class="lead reveal">Search a product on Meesho or Flipkart and compare the listings side by side.</p>
{tool_cards([("search","Search many products","Add several products at once, separated by commas, and choose how many results you want.","app.html","Open the Analyzer"),
 ("chart","Compare listings","Price, rating, reviews and seller tag in one clear table.","app.html","Compare prices"),
 ("upload","Export results","Copy your results or download them as a CSV or JSON file.","app.html","Try a search")])}</div></section><!--/ANALYZER-->
<section class="sec" id="how" style="background:var(--soft)"><div class="wrap center"><span class="tag">How it works</span><h2 class="h2 reveal">Four simple steps</h2>
<div class="steps">{"".join(f'<div class="step reveal"><h4>{t}</h4><p>{d}</p></div>' for t,d in [("Upload","Add your label PDFs. One big file or many small ones both work."),("Choose","Crop empty space, or sort Meesho labels by courier or by SKU."),("Check","See the print order in a clear table before you print anything."),("Download","Get one PDF, or one PDF per courier partner.")])}</div></div></section>
<section class="sec"><div class="wrap center"><span class="tag">Private and secure</span><h2 class="h2 reveal">Your labels stay yours</h2>
<p class="lead reveal">Cropping and sorting run right in your browser, so results are instant. A copy of the PDFs you upload is stored securely and is never shown to other people. GST files are read on your device and never uploaded.</p>
<div class="stats">{"".join(f'<div class="stat reveal"><b>{n}</b><span>{l}</span></div>' for n,l in [("Instant","results, processed in your browser"),("~2,000","labels sorted in one go in our test"),("Z–A","SKU order, variants kept together"),("1 click","to download a PDF for each courier")])}</div></div></section>
<section class="sec" style="background:var(--soft)"><div class="wrap center"><span class="tag">From the blog</span><h2 class="h2 reveal">Guides for labels, packing and GST</h2>
{blog_cards(["how-to-file-gstr-1-for-meesho-sales","how-to-crop-meesho-labels","sort-meesho-labels-by-courier"])}<p style="margin-top:34px"><a class="btn ghost" href="blog.html">All guides</a></p></div></section>
<section class="sec" id="faq"><div class="wrap center"><span class="tag">Questions</span><h2 class="h2 reveal">Good to know</h2>{faq_html(HOME_FAQ)}</div></section>
<section class="cta" id="cta"><div class="wrap"><div class="cta-box cta-plain reveal"><h2>Ready for packing day?</h2><p>Upload your labels and get a cropped or sorted, ready-to-print PDF in seconds.</p><div class="cta-btns"><a class="btn" href="labels.html">Crop my labels</a><a class="btn ghost-w" href="assistant.html">Ask the AI assistant</a></div></div></div></section>"""
APP_LD = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    "name": "SellerOne Label Cropper",
    "url": SITE_URL + "/labels",
    "applicationCategory": "BusinessApplication",
    "operatingSystem": "Any (web browser)",
    "description": "Crop shipping label PDFs and sort Meesho labels by courier and SKU in your browser.",
    "offers": {"@type": "Offer", "price": "0", "priceCurrency": "INR"},
    "inLanguage": "en-IN",
}
ORG_LD = {
    "@context": "https://schema.org",
    "@type": "Organization",
    "name": "SellerOne",
    "url": SITE_URL + "/",
    "logo": SITE_URL + "/logo-mark.svg",
    "email": "teamsellerone@gmail.com",
    "description": "SellerOne builds free, simple tools for online sellers in India: a label cropper and sorter, a profit calculator, a Meesho GST return helper, courier tracking and an AI selling assistant.",
    "areaServed": "IN",
    "knowsLanguage": "en-IN",
    "sameAs": ["https://github.com/omjasoliya/sellerone"],
}
SITE_LD = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "name": "SellerOne",
    "url": SITE_URL + "/",
    "inLanguage": "en-IN",
}
TOOLS_LD = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    "name": "SellerOne tools",
    "itemListElement": [
        {
            "@type": "ListItem",
            "position": i + 1,
            "item": {
                "@type": "WebApplication",
                "name": "SellerOne " + name,
                "url": url_for(href),
                "description": what,
                "applicationCategory": "BusinessApplication",
                "operatingSystem": "Any (web browser)",
                "offers": {"@type": "Offer", "price": "0", "priceCurrency": "INR"},
            },
        }
        for i, (href, name, what, _) in enumerate(g for g in GLANCE if g[0] != "app.html")
    ],
}
page(
    "index.html",
    "Label tools for online sellers",
    "index.html",
    home_hero,
    home_main,
    seo={
        "title": "Label Cropper for Meesho, Flipkart & Amazon | SellerOne",
        "desc": "Free label cropper: remove blank space from Meesho, Flipkart and Amazon label PDFs and sort Meesho labels by courier and SKU. Works in your browser.",
        "priority": "1.0",
        "ld": [ORG_LD, SITE_LD, APP_LD, TOOLS_LD, faq_ld(HOME_FAQ)],
    },
)

# ---------------------------------------------------------------- KEYWORD LANDING PAGES
for L in seo_landings.LANDINGS:
    fn = L["slug"] + ".html"
    hero = f'<div class="page-hero"><span class="tag">{L["tag"]}</span><h1>{L["h1"]}</h1><p>{L["intro"]}</p><div class="hero-btns"><a class="btn" href="labels.html">Crop my labels</a></div></div>'
    steps_h = (
        '<div class="steps">'
        + "".join(f'<div class="step reveal"><h4>{t}</h4><p>{d}</p></div>' for t, d in L["steps"])
        + "</div>"
    )
    icons = ["cut", "shield", "zap", "globe"]
    whys_h = (
        '<div class="cards3 cards4">'
        + "".join(
            f'<div class="fc reveal"><div class="ic">{icon(icons[i%4],28)}</div><h3>{t}</h3><p>{d}</p></div>'
            for i, (t, d) in enumerate(L["whys"])
        )
        + "</div>"
    )
    rel = [("Guide", x) for x in L["related"]]
    rel_h = (
        '<div class="cards3 posts3">'
        + "".join(
            (
                f'<a class="fc reveal post3" href="{x}.html"><span class="pmeta">{pretty(ART[x]["date"])} &middot; {ART[x]["read"]} min read</span><h3>{ART[x]["h1"]}</h3><p>{ART[x]["excerpt"]}</p><span class="fc-link">Read the guide &rarr;</span></a>'
                if x in ART
                else f'<a class="fc reveal post3" href="{x}.html"><span class="pmeta">Tool guide</span><h3>{LAND[x]["h1"]}</h3><p>{LAND[x]["intro"][:130].rsplit(" ",1)[0]}&hellip;</p><span class="fc-link">Open the page &rarr;</span></a>'
            )
            for x in L["related"]
        )
        + "</div>"
    )
    howto = {
        "@context": "https://schema.org",
        "@type": "HowTo",
        "name": L["h1"],
        "step": [
            {"@type": "HowToStep", "position": i + 1, "name": t, "text": strip_tags(d)}
            for i, (t, d) in enumerate(L["steps"])
        ],
    }
    crumbs = (
        [("Home", "/"), ("Label crop", "/label-cropper"), (L["nav"].capitalize(), "/" + L["slug"])]
        if L["slug"] != "label-cropper"
        else [("Home", "/"), ("Label cropper", "/label-cropper")]
    )
    ch = (
        [("Home", "index.html"), ("Label cropper", "label-cropper.html"), (L["nav"].capitalize(), None)]
        if L["slug"] != "label-cropper"
        else [("Home", "index.html"), ("Label cropper", None)]
    )
    main = f"""<section class="sec" style="padding-top:20px">{'<div class="wrap">'+crumbs_html(ch)+'</div>'}<div class="wrap center"><span class="tag">How to</span><h2 class="h2 reveal">{L["tag"].capitalize()} in four steps</h2>{steps_h}</div></section>
<section class="sec" style="background:var(--soft)"><div class="wrap center"><span class="tag">Why use it</span><h2 class="h2 reveal">Built to be accurate and quick</h2>{whys_h}</div></section>
<section class="legal"><div class="wrap legal-wrap"><h2>{L["about"][0]}</h2>{"".join(f"<p>{p}</p>" for p in L["about"][1])}<p><a class="btn" href="labels.html">Open the label tools</a></p></div></section>
<section class="sec" style="background:var(--soft)"><div class="wrap center"><span class="tag">Questions</span><h2 class="h2 reveal">{L["tag"].capitalize()}: common questions</h2>{faq_html(L["faqs"])}</div></section>
<section class="sec"><div class="wrap center"><span class="tag">Keep reading</span><h2 class="h2 reveal">Related guides</h2>{rel_h}</div></section>
<section class="cta"><div class="wrap"><div class="cta-box cta-plain reveal"><h2>Crop your labels now</h2><p>Drop in your PDF and get a clean, cropped file in seconds.</p><a class="btn" href="labels.html">Open the label tools</a></div></div></section>"""
    page(
        fn,
        L["tag"],
        fn,
        hero,
        main,
        seo={
            "title": L["title"],
            "desc": L["desc"],
            "priority": "0.9",
            "ld": [crumbs_ld(crumbs), howto, faq_ld(L["faqs"])],
        },
    )

# ---------------------------------------------------------------- BLOG
bl_hero = '<div class="page-hero"><span class="tag">Blog</span><h1>Simple guides for <em>online sellers</em></h1><p>Step by step guides on cropping and sorting shipping labels, thermal printing, packing day, profit and Meesho GST returns.</p></div>'
bl_main = f'<section class="sec" style="padding-top:20px"><div class="wrap center">{blog_cards([x["slug"] for x in seo_articles.ARTICLES])}</div></section>'
page(
    "blog.html",
    "Blog",
    "blog.html",
    bl_hero,
    bl_main,
    seo={
        "title": "Seller Guides: Labels, Packing, Profit & GST | SellerOne",
        "desc": "Step by step guides for online sellers: crop Meesho, Flipkart and Amazon labels, sort by courier and SKU, count your profit and file GSTR-1 for Meesho.",
        "priority": "0.8",
        "ld": [crumbs_ld([("Home", "/"), ("Blog", "/blog")])],
    },
)
for A in seo_articles.ARTICLES:
    fn = A["slug"] + ".html"
    hero = f'<div class="page-hero legal-hero"><span class="tag">Guide</span><h1>{A["h1"]}</h1><p class="ameta">{pretty(A["date"])} &middot; {A["read"]} min read</p></div>'
    rel = blog_cards([x for x in A["related"] if x in ART]) + ("" if all(x in ART for x in A["related"]) else "")
    land = [x for x in A["related"] if x in LAND]
    landh = (
        (
            '<p class="alinks">Related tool pages: '
            + " &middot; ".join(f'<a href="{x}.html">{LAND[x]["nav"].capitalize()}</a>' for x in land)
            + "</p>"
        )
        if land
        else ""
    )
    ct, cp, cb, ch = A.get("cta") or ("Try it on your own labels", "Crop and sort your label PDFs in your browser. No sign-up.", "Open the label tools", "labels.html")
    main = f"""<section class="legal"><div class="wrap legal-wrap">{crumbs_html([("Home","index.html"),("Blog","blog.html"),(A["h1"],None)])}{A["body"]}
<div class="acta"><h3>{ct}</h3><p>{cp}</p><a class="btn" href="{ch}">{cb}</a></div>{landh}</div></section>
<section class="sec" style="background:var(--soft)"><div class="wrap center"><span class="tag">Keep reading</span><h2 class="h2 reveal">More guides</h2>{rel}</div></section>"""
    art_ld = {
        "@context": "https://schema.org",
        "@type": "Article",
        "headline": A["h1"],
        "description": A["desc"],
        "datePublished": A["date"],
        "dateModified": A["date"],
        "inLanguage": "en-IN",
        "mainEntityOfPage": url_for(fn),
        "image": OG_IMAGE,
        "author": {"@type": "Organization", "name": "SellerOne"},
        "publisher": {
            "@type": "Organization",
            "name": "SellerOne",
            "logo": {"@type": "ImageObject", "url": SITE_URL + "/logo-mark.svg"},
        },
    }
    page(
        fn,
        A["h1"],
        fn,
        hero,
        main,
        seo={
            "title": A["title"],
            "desc": A["desc"],
            "priority": "0.7",
            "og_type": "article",
            "ld": [art_ld, crumbs_ld([("Home", "/"), ("Blog", "/blog"), (A["h1"], "/" + A["slug"])])],
        },
    )

# ---------------------------------------------------------------- PROFIT CALCULATOR
import profit_ref as _pr


def pcf(id, label, hint="", pre="₹", post="", step="any", cls=""):
    pre_h = f'<b class="pc-pre">{pre}</b>' if pre else ""
    post_h = f'<b class="pc-suf">{post}</b>' if post else ""
    return f'<label class="pc-f {cls}" for="{id}"><span class="lab">{label}</span>{f"<span class=hint>{hint}</span>" if hint else ""}<span class="pc-in">{pre_h}<input id="{id}" type="text" inputmode="decimal" autocomplete="off" aria-label="{label}">{post_h}</span></label>'


PC_HERO = """<div class="page-hero pc-hero"><span class="tag">Meesho profit calculator</span><h1>Know what you really <em>keep</em> on every order</h1>
<p>Add your costs and see your profit after GST, shipping, ads and returns. Then find the price that gets you the margin you want.</p></div>"""
PC_MAIN = f"""<section class="pc" id="calc"><div class="pc-wrap">
<div class="pc-form" id="pcForm">
 <div class="pc-card"><h2><span class="pc-n">1</span>Your product</h2><div class="pc-row">
  {pcf("cost","What it costs you","Buying price, GST included")}{pcf("price","Your selling price","What Meesho pays you, GST included")}</div></div>
 <div class="pc-card"><h2><span class="pc-n">2</span>Costs per order</h2><div class="pc-row three">
  {pcf("ship","Shipping fee","GST included")}{pcf("pack","Packaging","Bag, tape, label")}{pcf("ads","Ads","Spend per order")}</div></div>
 <div class="pc-card"><h2><span class="pc-n">3</span>Taxes</h2>
  <div class="pc-seg" role="group" aria-label="GST registration"><button type="button" data-reg="1" aria-pressed="true">GST registered</button><button type="button" data-reg="0" aria-pressed="false">Not registered</button></div>
  <div class="pc-gst" id="gstBox"><div class="pc-chips" role="group" aria-label="GST rate"><span class="cap">GST rate</span>
   <button type="button" class="pc-chip" data-gst="0">0%</button><button type="button" class="pc-chip" data-gst="5">5%</button><button type="button" class="pc-chip" data-gst="12">12%</button><button type="button" class="pc-chip" data-gst="18">18%</button>
   <span class="pc-in sm"><input id="gst" type="text" inputmode="decimal" aria-label="GST rate in percent" autocomplete="off"><b class="pc-suf">%</b></span></div>
   <p class="pc-tip">Registered sellers collect GST in the price and get credit for the GST paid on the product and on shipping. Not registered? Nothing is collected and nothing can be claimed back.</p>
   <details class="pc-adv"><summary>GST on shipping</summary>{pcf("sgst","Shipping GST rate","Logistics is usually taxed at 18%",pre="",post="%",cls="slim")}</details></div></div>
 <div class="pc-card"><h2><span class="pc-n">4</span>Returns</h2>
  <div class="pc-ret"><div class="pc-retHead"><span class="lab">Orders that come back</span><output id="retOut" for="retR ret">15%</output></div>
   <input id="retR" type="range" min="0" max="60" step="1" aria-label="Return rate slider"><input id="ret" type="hidden"></div>
  <div class="pc-row">{pcf("rship","Return shipping fee","Leave empty to use the shipping fee")}{pcf("dmg","Products you cannot resell","Share of returns that are damaged or lost",pre="",post="%")}</div></div>
 <div class="pc-card"><h2><span class="pc-n">5</span>Fees and volume</h2><div class="pc-row">
  {pcf("comm","Meesho fee","Enter the % in your account, if any",pre="",post="%")}{pcf("orders","Orders per month","For the monthly estimate",pre="")}</div></div>
 <div class="pc-actions"><button type="button" class="btn ghost" id="pcReset">Reset</button><button type="button" class="btn" id="pcCopy">Copy share link</button></div>
 <p class="pc-note">The numbers shown first are only an example. Replace them with yours. Everything is worked out in your browser; nothing is sent to us.</p>
</div>
<aside class="pc-res" id="pcRes" aria-live="polite" aria-label="Your results"><div class="pc-rescard">
 <div class="pc-top"><span class="pc-k">Your profit per order</span><div class="pc-bigrow"><span class="pc-big pos" id="resProfit">₹0.00</span><span class="pc-verdict mid" id="resVerdict">Okay</span></div>
  <div class="pc-mini"><div><span>Margin on price</span><b id="resMargin">0%</b></div><div><span>Return on cost</span><b id="resRoi">0%</b></div></div><p class="pc-month" id="resMonthly"></p></div>
 <div class="pc-sec"><h3>Where your money goes</h3><div class="pc-flow" id="flow" role="img" aria-label="Breakdown of where each order's money goes"></div><p class="pc-fnote" id="flowNote"></p><ul class="pc-legend" id="legend"></ul></div>
 <div class="pc-sec"><h3>Returns you can afford</h3><p class="pc-be ok" id="resBe"></p>
  <table class="pc-tbl sens"><thead><tr><th>If this share is returned</th><th>Profit</th><th>Margin</th></tr></thead><tbody id="sens"></tbody></table></div>
 <div class="pc-sec"><h3>Price for the margin you want</h3><label class="pc-f inline" for="target"><span class="lab">Target margin</span><span class="pc-in sm"><input id="target" type="text" inputmode="decimal" autocomplete="off" aria-label="Target margin in percent"><b class="pc-suf">%</b></span></label><p class="pc-solve" id="solve"></p></div>
 <details class="pc-sec pc-det"><summary>GST and order detail</summary><table class="pc-tbl"><tbody id="tax"></tbody></table></details>
</div></aside></div>
<button type="button" class="pc-bar" id="pcBar" aria-label="Jump to results"><span>Profit per order</span><b id="barProfit"></b><i aria-hidden="true">↑</i></button><div class="pc-toast" id="pcToast" role="status"></div></section>"""
_ex = _pr.calc(C=150, P=249, S=55, K=6, A=0, g=5, r=15)
_exp = _pr.price_for_margin(15, C=150, S=55, K=6, A=0, g=5, r=15)


def _m(v):
    return f"₹{v:,.2f}"


PC_FAQ = [
    (
        "How is profit worked out?",
        "For an order that is delivered: what you sell for without GST, minus the product cost, shipping, packaging, ads and any Meesho fee. For an order that comes back: you lose the shipping both ways, the packaging and the ads. Your profit per order is the mix of the two, based on the share of orders returned.",
    ),
    (
        "What does “not registered” change?",
        "Without GST registration no GST is collected, and you cannot claim credit on the GST you paid on the product and on shipping. The calculator then uses the full GST-inclusive costs.",
    ),
    (
        "Why is shipping GST 18%?",
        "Logistics services are normally taxed at 18% GST. You can change this under GST on shipping if your invoice shows something else.",
    ),
    (
        "What is the break-even return rate?",
        "It is the share of returned orders at which your expected profit becomes zero. Above it, you lose money on average. It depends on your price, your costs and the cost of a return.",
    ),
    (
        "Does Meesho charge commission?",
        "Enter the percentage shown in your own Meesho account. If your account shows no fee, leave it at 0%.",
    ),
    (
        "Is this exact?",
        "No. It is an estimate based on the numbers you enter. Fees, shipping charges and tax rules change, so check them against your Meesho payout statement and your accountant. This is not tax advice.",
    ),
]
PC_PROSE = f"""<section class="legal pc-prose"><div class="wrap legal-wrap"><h2>How this Meesho profit calculator works</h2>
<p>Many sellers compare only the buying price and the selling price. The real profit is lower once GST, shipping, packaging, ads and returned orders are counted. This calculator puts all of them in one place and updates as you type.</p>
<h2>A worked example</h2>
<p>A product costs <b>₹150</b> and sells for <b>₹249</b>. Shipping is ₹55, packaging ₹6, GST is 5%, and 15% of orders come back. A delivered order earns about <b>{_m(_ex["delivered"])}</b>, a returned order loses about <b>{_m(_ex["returned_loss"])}</b>, so the average profit is <b>{_m(_ex["profit"])}</b> per order, a margin of <b>{_ex["margin"]:.1f}%</b>. The most returns this seller can take before making no money is <b>{_ex["breakeven_returns"]:.1f}%</b>. To reach a 15% margin they would need to sell at about <b>{_m(_exp)}</b>.</p>
<h2>Ways to improve your profit</h2>
<ul><li><b>Lower your returns.</b> Returns are usually the biggest hidden cost. Accurate photos, sizes and descriptions help.</li><li><b>Check your price.</b> Use the target margin box to see the price you need, then compare it with competitors.</li><li><b>Watch your ads.</b> Ad spend per order comes straight out of profit.</li><li><b>Cut packaging cost</b> without risking damage.</li></ul>
<p>Want a step by step guide? Read <a href="how-to-calculate-profit-on-meesho.html">how to calculate profit on Meesho</a>. Preparing parcels? Try the <a href="labels.html">label cropper and sorter</a>.</p>
<p>Filing GST for these orders? The <a href="meesho-gst-return.html">Meesho GST return helper</a> turns your monthly GST report into GSTR-1 and GSTR-3B numbers.</p></div></section>
<section class="sec" style="background:var(--soft)"><div class="wrap center"><span class="tag">Questions</span><h2 class="h2 reveal">Profit calculator: common questions</h2>{faq_html(PC_FAQ)}</div></section>"""
page(
    "meesho-profit-calculator.html",
    "Meesho profit calculator",
    "meesho-profit-calculator.html",
    PC_HERO,
    PC_MAIN + PC_PROSE,
    '<link rel="stylesheet" href="profit.css">',
    '<script src="profit.js"></script>',
    seo={
        "title": "Meesho Profit Calculator – GST, Shipping, Returns | SellerOne",
        "desc": "Free Meesho profit calculator. See your profit per order after GST, shipping, ads and returns, your break-even return rate, and the price for your target margin.",
        "priority": "0.9",
        "ld": [
            {
                "@context": "https://schema.org",
                "@type": "WebApplication",
                "name": "SellerOne Meesho Profit Calculator",
                "url": SITE_URL + "/meesho-profit-calculator",
                "applicationCategory": "BusinessApplication",
                "operatingSystem": "Any (web browser)",
                "offers": {"@type": "Offer", "price": "0", "priceCurrency": "INR"},
                "inLanguage": "en-IN",
            },
            crumbs_ld([("Home", "/"), ("Meesho profit calculator", "/meesho-profit-calculator")]),
            faq_ld(PC_FAQ),
        ],
    },
)

# ---------------------------------------------------------------- GST RETURN HELPER (Meesho)
GS_LOCK = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>'
GS_UP = '<svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/></svg>'
GS_HERO = """<div class="page-hero gs-hero"><span class="tag">For Meesho sellers</span><h1>Meesho GST return <em>helper</em></h1>
<p>The SellerOne GST return helper turns your monthly Meesho GST report into the numbers for GSTR-1 and GSTR-3B, and points out mistakes before you file. It is free and needs no sign-in.</p></div>"""
GS_I = '<svg class="{}" width="22" height="22" viewBox="0 0 24 24" {} aria-hidden="true">{}</svg>'
GS_I_LINE = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"'
GS_I_5 = '<text x="12" y="15.4" text-anchor="middle" font-size="9.5" font-weight="700" fill="currentColor" stroke="none">5</text>'
GS_I_PLAY = GS_I.format(
    "i-play", 'fill="currentColor"', '<path d="M7 4.5v15a1 1 0 0 0 1.5.9l12-7.5a1 1 0 0 0 0-1.7l-12-7.5A1 1 0 0 0 7 4.5z"/>'
)
GS_I_PAUSE = GS_I.format(
    "i-pause",
    'fill="currentColor"',
    '<rect x="5.5" y="4" width="4.6" height="16" rx="1.4"/><rect x="13.9" y="4" width="4.6" height="16" rx="1.4"/>',
)
GS_I_BACK = GS_I.format(
    "i-back", GS_I_LINE, '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>' + GS_I_5
)
GS_I_AGAIN = GS_I.format(
    "i-again", GS_I_LINE, '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>'
)
GS_I_NEXT = GS_I.format(
    "i-next", GS_I_LINE, '<path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/>' + GS_I_5
)
GS_I_FULL = GS_I.format(
    "i-full",
    GS_I_LINE,
    '<path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/>',
)
# Where to find the files: words, and the second each step starts in the video (meesho-gst-report-steps.mp4)
GS_FIND = [
    ("Open the Meesho Supplier Panel and go to <b>Payments</b>.", 0),
    ("Choose <b>Download</b>, then <b>GST Report</b>.", 5.4),
    (
        "Pick the year, tick one month and choose <b>Download</b>. The report is usually ready by the 8th of the next month.",
        14.8,
    ),
    ("Add the .zip here, or the two files inside it: tcs_sales.xlsx and tcs_sales_return.xlsx.", 33.4),
]
GS_FIND_HTML = "".join(
    f'<li><button type="button" class="gs-step" data-t="{t}"><span>{w}</span><small><span class="sr">Play from </span>0:{int(t):02d}</small></button></li>'
    for w, t in GS_FIND
)
GS_MAIN = f"""<section class="gs" id="gst"><div class="gs-wrap">
<div class="gs-start" id="gsStart">
 <button type="button" class="gs-drop" id="gsDrop">{GS_UP}<b id="gsDropText">Drop your Meesho GST files here</b><span>or <u>choose files</u>. The .zip from Meesho works too.</span></button>
 <input type="file" id="gsFile" accept=".xlsx,.zip" multiple hidden aria-label="Choose your Meesho GST files">
 <ul class="gs-slots" aria-live="polite"><li id="gsSlot-sales"><i aria-hidden="true"></i><b>Sales file</b><em></em></li><li id="gsSlot-returns"><i aria-hidden="true"></i><b>Returns file</b><em></em></li></ul>
 <p class="gs-err" id="gsErr" role="alert" hidden></p>
 <button type="button" class="btn gs-only" id="gsOnly" hidden>I had no returns this month, continue</button>
 <p class="gs-priv">{GS_LOCK}<span>Your files stay on this device. Nothing is uploaded or saved.</span></p>
 <button type="button" class="gs-link" id="gsTry">No file yet? See an example</button>
 <div class="gs-help" id="files"><h2>Where do I find these files?</h2><p class="gs-sub">Watch the 49 second video, or pick a step to jump to it.</p>
 <div class="gs-show"><div class="gs-vbox" id="gsVbox"><div class="gs-screen"><video id="gsVid" controls muted playsinline preload="none" width="1920" height="1080" src="meesho-gst-report-steps.mp4" data-phone="meesho-gst-report-steps-phone.mp4" aria-label="Video: how to download the GST report from the Meesho Supplier Panel and add it here" aria-describedby="gsSteps"></video><button type="button" class="gs-play" id="gsPlay" aria-label="Play the video" hidden><picture><source media="(max-width: 700px)" srcset="meesho-gst-report-steps-phone.webp"><img src="meesho-gst-report-steps.webp" width="1600" height="900" alt="" loading="lazy"></picture><i>{GS_I_PLAY}{GS_I_AGAIN}</i></button></div>
 <div class="gs-bar" id="gsBar" role="group" aria-label="Video controls" hidden><button type="button" id="gsBack" aria-label="Back 5 seconds">{GS_I_BACK}</button><button type="button" class="gs-toggle" id="gsToggle" aria-label="Play">{GS_I_PLAY}{GS_I_PAUSE}</button><button type="button" id="gsNext" aria-label="Forward 5 seconds">{GS_I_NEXT}</button><span class="gs-time" id="gsTime">0:00 / 0:49</span><div class="gs-line"><input type="range" id="gsSeek" min="0" max="49.5" step="0.1" value="0" aria-label="Move through the video">{"".join(f'<i style="--at:{t / 49.5:.4f}"></i>' for w, t in GS_FIND if t)}</div><button type="button" id="gsFull" aria-label="Full screen">{GS_I_FULL}</button></div></div>
 <ol class="gs-steps" id="gsSteps">{GS_FIND_HTML}</ol></div>
 <p class="gs-note" id="gsVidNote">Real Meesho screens with private details covered. No sound needed.</p></div>
</div>
<div id="gsOut" hidden>
 <p class="gs-sample" id="gsSample" hidden>This is an example with made-up numbers.</p>
 <div class="gs-top"><div><h2 id="gsMonth" tabindex="-1"></h2><p id="gsWho"></p></div><div class="gs-btns"><button type="button" class="btn ghost" id="gsAgain">Start again</button><button type="button" class="btn" id="gsXlsx">Download Excel</button></div></div>
 <div class="gs-sum"><div class="gs-main"><span>GST on your Meesho sales</span><b id="gsGst"></b><small>Before credit for GST you already paid</small><ul class="gs-split" id="gsSplit"></ul></div><div class="gs-mini" id="gsMini"></div></div>
 <div class="gs-risk" id="gsRisk" hidden></div>
 <h3 class="gs-h">Check these before you file</h3><p class="gs-lead" id="gsCheckLead"></p>
 <ul class="gs-warn" id="gsWarn"></ul>
 <h3 class="gs-h">Your numbers for the GST portal</h3>
 <div class="gs-tabs" role="tablist" aria-label="GST tables"><button type="button" role="tab" id="gsTab-t7" data-tab="t7" aria-controls="gsPanel">By state (Table 7)</button><button type="button" role="tab" id="gsTab-t14" data-tab="t14" aria-controls="gsPanel">Meesho total (Table 14)</button><button type="button" role="tab" id="gsTab-t12" data-tab="t12" aria-controls="gsPanel">By product code (Table 12)</button><button type="button" role="tab" id="gsTab-t3b" data-tab="t3b" aria-controls="gsPanel">GSTR-3B</button></div>
 <div id="gsPanel" role="tabpanel"></div>
 <div class="gs-end"><div><h3 class="gs-h">Still needed before you file</h3><ul class="gs-todo" id="gsTodo"></ul></div><div><h3 class="gs-h">If you file every month</h3><ul class="gs-due" id="gsDue"></ul></div></div>
 <p class="gs-fine">This tool prepares numbers. It does not file your return and is not tax advice. Confirm rates and totals with your CA or on the GST portal. The rate list includes changes up to 1 November 2026.</p>
</div></div></section>"""
GS_FAQ = [
    (
        "Does SellerOne file my GST return?",
        "No. It prepares the numbers and points out possible mistakes. You enter them on the GST portal, or give the Excel file to your CA.",
    ),
    (
        "Are my files uploaded?",
        "No. The files are read inside your browser and stay on your device. Close the page and nothing is kept.",
    ),
    (
        "Which files do I need from Meesho?",
        "The monthly GST report from the Meesho Supplier Panel. It has a sales file (tcs_sales.xlsx) and a returns file (tcs_sales_return.xlsx). You can also add the .zip as it is.",
    ),
    (
        "Which GSTR-1 tables do Meesho sales go in?",
        "Sales to customers go in Table 7 by state, the product code summary in Table 12 and your total through Meesho in Table 14. Table 13 needs your invoice numbers, which are not in the Meesho GST report.",
    ),
    (
        "Do I pay tax twice if the same sales are in Table 7 and Table 14?",
        "No. Table 14 only tells the GST department how much you sold through Meesho. The portal does not add it to your total tax.",
    ),
    (
        "How are returned orders handled?",
        "Returns are taken off sales in the month they came back, by state, product code and rate. Your tables show the amount after returns.",
    ),
    (
        "How does it check GST rates?",
        "It compares the rate in your file with the official GST rate list for that product code. Some codes have more than one rate, so read what each rate covers and confirm with your CA.",
    ),
    (
        "When are GSTR-1 and GSTR-3B due?",
        "For monthly filers, GSTR-1 is due on the 11th and GSTR-3B on the 20th of the next month. For quarterly filers, GSTR-1 is due on the 13th and GSTR-3B on the 22nd or 24th after the quarter ends, depending on your state. The government sometimes extends these dates.",
    ),
    (
        "Does it work for Flipkart or Amazon?",
        "Not yet. This version reads Meesho files only. Add your other sales to the same return yourself.",
    ),
]
GS_FACTS = [
    ("What it does", "Adds up a month of Meesho orders, takes off returns and lays out the totals for the GST portal"),
    ("Who it is for", "Meesho sellers in India with a GSTIN"),
    ("Files it reads", "The monthly Meesho GST report: the .zip, or tcs_sales.xlsx and tcs_sales_return.xlsx"),
    ("Numbers you get", "GSTR-1 Tables 7, 12 and 14, and the sales part of GSTR-3B, on screen and as an Excel file"),
    ("Mistakes it looks for", "Unusual GST rates, the same order twice, files from different months, sums that do not match"),
    ("Price and sign-in", "Free, no sign-in"),
    ("Your files", "Read on your device, never uploaded"),
    ("What it does not do", "File the return, or replace advice from your CA"),
]
GS_TABLES = [
    ("GSTR-1, Table 7", "Sales to customers, by state and GST rate, after returns", "Meesho sales and returns files"),
    ("GSTR-1, Table 12", "The same sales by product code (HSN), in the B2C tab", "Meesho sales and returns files"),
    ("GSTR-1, Table 13", "First and last invoice number, and how many were cancelled", "Your own invoices"),
    ("GSTR-1, Table 14", "Total sold through Meesho, with Meesho's GSTIN", "Meesho sales and returns files"),
    ("GSTR-3B, Table 3.1(a)", "Total taxable sales and GST", "Filled from your GSTR-1"),
    ("GSTR-3B, Table 3.2", "Sales to customers in other states", "Filled from your GSTR-1, cannot be edited"),
]
GS_STEPS = [
    ("Download", "In the Meesho Supplier Panel, open Payments, then Download, then GST Report, and pick the year and month."),
    ("Add the files", "Drop the .zip or the two Excel files above. They stay on your device."),
    ("Check", "Read the warnings first, for example a product code with an unusual GST rate."),
    ("Enter or share", "Copy each total to its table on the GST portal, or send the Excel file to your CA."),
]
GS_PROSE = f"""<section class="sec glance" id="about-gst"><div class="wrap center"><h2 class="h2">The GST return helper at a glance</h2>
<p class="lead">It reads the GST report that Meesho gives its sellers each month and works out the totals the GST portal asks for.</p>
<table class="gl-facts"><tbody>{"".join(f'<tr><th scope="row">{k}</th><td>{v}</td></tr>' for k, v in GS_FACTS)}</tbody></table></div></section>
<section class="sec" style="background:var(--soft)"><div class="wrap center"><span class="tag">How it works</span><h2 class="h2">From Meesho files to GSTR-1 in four steps</h2>
<div class="steps">{"".join(f'<div class="step"><h4>{t}</h4><p>{d}</p></div>' for t, d in GS_STEPS)}</div></div></section>
<section class="sec glance"><div class="wrap center"><span class="tag">GST portal</span><h2 class="h2">Where each number goes</h2>
<p class="lead">Meesho sales to customers appear in three GSTR-1 tables. Table 14 repeats your Table 7 sales so the department can match them. The portal does not count the tax twice.</p>
<table><thead><tr><th scope="col">Table</th><th scope="col">What goes in</th><th scope="col">Where it comes from</th></tr></thead><tbody>{"".join(f'<tr><th scope="row">{a}</th><td>{b}</td><td>{c}</td></tr>' for a, b, c in GS_TABLES)}</tbody></table>
<p class="gl-more"><a href="how-to-file-gstr-1-for-meesho-sales.html">Read the step by step GSTR-1 guide</a></p></div></section>
<section class="legal gs-prose"><div class="wrap legal-wrap"><h2>Why check before you file</h2>
<p>The GST portal fills Table 3.2 of GSTR-3B from your GSTR-1, and since the November 2025 return you cannot edit it there. A mistake in GSTR-1 has to be corrected with GSTR-1A before you file GSTR-3B, or in a later GSTR-1.</p>
<h2>How do I use the tax Meesho held back?</h2>
<p>Meesho pays 0.5% of your net sales to the government for you. This is called TCS. On the GST portal, open <b>Services</b>, then <b>Returns</b>, then <b>TDS and TCS credit received</b>, accept the record and file it. The amount then goes to your cash ledger and you can use it to pay GST.</p>
<h2>Sources</h2><p>Checked on {pretty(seo_articles.GST_CHECKED)}. Rules and dates can change, so confirm anything important on the GST portal.</p>{seo_articles.gst_sources()}
<p>Pricing a product? The <a href="meesho-profit-calculator.html">Meesho profit calculator</a> shows what you keep after GST, shipping and returns.</p></div></section>
<section class="sec" style="background:var(--soft)"><div class="wrap center"><span class="tag">Questions</span><h2 class="h2">GST helper: common questions</h2>{faq_html(GS_FAQ)}</div></section>
<section class="sec"><div class="wrap center"><span class="tag">Keep reading</span><h2 class="h2">Related guides</h2>{blog_cards(["how-to-file-gstr-1-for-meesho-sales","how-to-calculate-profit-on-meesho","packing-day-checklist-for-online-sellers"]).replace(" reveal", "")}</div></section>
<section class="cta"><div class="wrap"><div class="cta-box cta-plain"><h2>Get this month's numbers</h2><p>Add your Meesho GST files, or try it first with example numbers.</p><a class="btn" href="#gst">Add my GST files</a></div></div></section>"""
page(
    "meesho-gst-return.html",
    "Meesho GST return helper",
    "meesho-gst-return.html",
    GS_HERO,
    GS_MAIN + GS_PROSE,
    '<link rel="stylesheet" href="gst.css">',
    '<script src="gst.js"></script>',
    seo={
        "title": "Meesho GST Report to GSTR-1 Numbers, Free | SellerOne",
        "desc": "Turn your Meesho GST report into GSTR-1 and GSTR-3B numbers: state-wise, HSN and Table 14 totals after returns, with a GST rate check. Free, in your browser.",
        "priority": "0.9",
        "ld": [
            {
                "@context": "https://schema.org",
                "@type": "WebApplication",
                "name": "SellerOne Meesho GST return helper",
                "url": SITE_URL + "/meesho-gst-return",
                "description": "Turns the monthly Meesho GST report into GSTR-1 and GSTR-3B numbers after returns, and checks GST rates. Files are read on the device and never uploaded.",
                "featureList": [strip_tags(v) for k, v in GS_FACTS if k in ("Numbers you get", "Mistakes it looks for")],
                "applicationCategory": "BusinessApplication",
                "operatingSystem": "Any (web browser)",
                "offers": {"@type": "Offer", "price": "0", "priceCurrency": "INR"},
                "inLanguage": "en-IN",
            },
            {
                "@context": "https://schema.org",
                "@type": "VideoObject",
                "name": "How to download the GST report from the Meesho Supplier Panel",
                "description": "Shows each click: open Payments, choose Download and GST Report, pick the year and month, then add the .zip to the SellerOne GST return helper to get your GSTR-1 and GSTR-3B numbers.",
                "thumbnailUrl": SITE_URL + "/meesho-gst-report-steps.webp",
                "contentUrl": SITE_URL + "/meesho-gst-report-steps.mp4",
                "uploadDate": "2026-12-28T12:00:00+05:30",
                "duration": "PT49S",
                "inLanguage": "en-IN",
                "transcript": " ".join(strip_tags(w) for w, t in GS_FIND),
            },
            crumbs_ld([("Home", "/"), ("Meesho GST return helper", "/meesho-gst-return")]),
            faq_ld(GS_FAQ),
        ],
    },
)

# ---------------------------------------------------------------- DELHIVERY TRACKING
import random as _rnd

_r = _rnd.Random(11)
_city = "".join(
    f'<i style="width:{w}px;height:{h}px"></i>'
    for w, h in [(_r.choice([26, 34, 44, 30, 52]), _r.choice([28, 44, 60, 36, 52, 22])) for _ in range(30)]
)
TRUCK_SVG = """<svg viewBox="0 0 260 124" aria-hidden="true"><g class="tk-speedlines"></g>
<rect x="8" y="14" width="150" height="70" rx="9" fill="#fff" stroke="#c9d8ff" stroke-width="2"/><rect x="8" y="54" width="150" height="12" fill="#3b6cf4"/>
<rect x="24" y="28" width="46" height="14" rx="4" fill="#dbe7ff"/><rect x="78" y="28" width="30" height="14" rx="4" fill="#dbe7ff"/>
<path d="M158 30h36l30 28v28h-66z" fill="#3b6cf4"/><path d="M168 38h22l17 19h-39z" fill="#dbe7ff"/><rect x="158" y="82" width="68" height="8" fill="#0c1030"/>
<circle cx="219" cy="72" r="4.5" fill="#ffd45e"/><rect x="8" y="84" width="212" height="9" rx="3" fill="#0c1030"/>
<g class="tk-wheel"><circle cx="52" cy="98" r="17" fill="#0c1030"/><circle cx="52" cy="98" r="7" fill="#9db4f4"/><path d="M52 83v30M37 98h30" stroke="#2a3566" stroke-width="3"/></g>
<g class="tk-wheel"><circle cx="112" cy="98" r="17" fill="#0c1030"/><circle cx="112" cy="98" r="7" fill="#9db4f4"/><path d="M112 83v30M97 98h30" stroke="#2a3566" stroke-width="3"/></g>
<g class="tk-wheel"><circle cx="189" cy="98" r="17" fill="#0c1030"/><circle cx="189" cy="98" r="7" fill="#9db4f4"/><path d="M189 83v30M174 98h30" stroke="#2a3566" stroke-width="3"/></g></svg>"""
TK_HERO = """<div class="page-hero tk-hero"><span class="tag">Courier tracking</span><h1>Track your parcel in <em>seconds</em></h1>
<p>Enter a tracking number and see where the parcel is. We detect the courier for you, and you can paste several numbers to check a whole batch.</p></div>"""
TK_FAQ = [
    (
        "How do I track a parcel with Delhivery, Valmo, Shadowfax, Shiprocket or India Post?",
        "Type or paste the tracking number (also called the AWB or waybill number) above and press Track. We work out which courier it belongs to. You can paste up to 30 numbers, one per line.",
    ),
    (
        "Where do I find the tracking number?",
        "It is printed on the shipping label near the barcode, and it is usually shown in the order details in your seller account. Your customer also receives it in their tracking message.",
    ),
    (
        "How can I tell Delhivery and Valmo numbers apart?",
        "Delhivery tracking numbers are usually 12 to 16 digits. Valmo numbers start with letters, for example VL or M, followed by digits. Shadowfax numbers start with SF and usually end in FPL. Shiprocket numbers often start with SHK. India Post numbers have 2 letters, 9 digits and IN, for example CP123456789IN. If we cannot tell, we try each courier in turn.",
    ),
    (
        "What does \u201cnot found\u201d mean?",
        "The number could not be matched to a shipment. Check for typing mistakes. Shipments that are very old are no longer available from the courier.",
    ),
    (
        "Can I track Meesho orders?",
        "Yes, when the courier on the label is Delhivery, Valmo or Shadowfax. Parcels booked through Shiprocket and India Post articles (Speed Post, Parcel Post and similar) can be tracked too. Use the tracking number printed on the label. Other couriers are not supported on this page yet.",
    ),
    (
        "Is this an official courier page?",
        "No. SellerOne is independent and not affiliated with Delhivery, Valmo, Shadowfax, Shiprocket, India Post or Meesho. The status comes from the couriers' tracking information, and for India Post from a third-party tracking service, so it may differ from what you see in their apps.",
    ),
    (
        "Do you store my tracking numbers?",
        "No. Tracking numbers are sent to the courier to get the status and are not saved by us.",
    ),
]
TK_MAIN = f"""<section class="tk" id="track"><div class="tk-wrap">
<div class="tk-box"><label class="tk-lab" for="tkIds">Track a parcel</label>
<p class="tk-segcap">Courier <span>(we detect it from the number)</span></p>
<div class="tk-seg" id="tkCourier" role="group" aria-label="Courier"><button type="button" class="on" data-c="auto" aria-pressed="true"><svg class="ico" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg><span>Auto detect</span></button><button type="button" data-c="delhivery" aria-pressed="false"><img class="logo" src="courier-delhivery.png" width="22" height="22" alt=""><span>Delhivery</span></button><button type="button" data-c="valmo" aria-pressed="false"><img class="logo" src="courier-valmo.svg" width="22" height="22" alt=""><span>Valmo</span></button><button type="button" data-c="shadowfax" aria-pressed="false"><img class="logo" src="courier-shadowfax.png" width="22" height="22" alt=""><span>Shadowfax</span></button><button type="button" data-c="shiprocket" aria-pressed="false"><img class="logo" src="courier-shiprocket.png" width="22" height="22" alt=""><span>Shiprocket</span></button><button type="button" data-c="indiapost" aria-pressed="false"><img class="logo" src="courier-indiapost.png" width="22" height="22" alt=""><span>India Post</span></button></div>
<div class="tk-bar"><span class="tk-ic" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg></span>
<textarea id="tkIds" rows="1" wrap="off" placeholder="Tracking number" autocomplete="off" spellcheck="false" aria-describedby="tkErr tkHint"></textarea>
<button type="button" class="tk-x" id="tkClear" aria-label="Clear" hidden><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
<button type="button" class="tk-go" id="tkGo">Track</button></div>
<p class="tk-err" id="tkErr" role="alert"></p><div class="tk-recent" id="tkRecent"></div>
<p class="tk-hint" id="tkHint">Paste up to 30 numbers, one on each line. We detect Delhivery, Valmo, Shadowfax, Shiprocket and India Post numbers automatically. Recent numbers are kept on this device only.</p>
<div class="tk-stage" id="tkStage" hidden role="status" aria-live="polite"><div class="tk-scene" aria-hidden="true"><span class="tk-sun"></span><span class="tk-cloud c1"></span><span class="tk-cloud c2"></span>
<div class="tk-city">{_city}{_city}</div><div class="tk-road"></div><div class="tk-truck"><span class="tk-speed s1"></span><span class="tk-speed s2"></span><span class="tk-speed s3"></span><span class="tk-puff"></span><span class="tk-puff p2"></span>{TRUCK_SVG}</div></div>
<div class="tk-say"><span class="tk-dots" aria-hidden="true"><i></i><i></i><i></i></span><span id="tkMsg">Checking…</span></div></div></div>
<div class="tk-sum" id="tkSum" hidden></div><div class="tk-out" id="tkOut" aria-live="polite"></div><div class="tk-toast" id="tkToast" role="status"></div>
<p class="tk-note">SellerOne is not affiliated with Delhivery, Valmo, Shadowfax, Shiprocket, India Post or Meesho. Tracking details come from the courier and can be delayed or differ from the courier's own app.</p></div></section>
<section class="legal"><div class="wrap legal-wrap"><h2>Courier tracking made simple</h2>
<p>Packing and handing over parcels is only half the job. Once a parcel is with the courier, you want to know where it is without opening another app. Enter a tracking number here and the page asks the courier for the latest status and shows the full history of scans, newest first.</p>
<h2>Check many parcels at once</h2>
<p>Sellers often need to check a whole batch: parcels handed over yesterday, or orders a customer is asking about. Paste several tracking numbers, one on each line, and each one gets its own result card with a progress bar you can read at a glance. Filter the results, copy a link to share them, or download everything as a CSV file.</p>
<h2>Before you hand parcels over</h2>
<p>Tidy labels make tracking easier. Use the <a href="labels.html">label cropper and sorter</a> to group labels by courier, and read how to <a href="sort-meesho-labels-by-courier.html">sort Meesho labels by courier</a> for pickup.</p></div></section>
<section class="sec" style="background:var(--soft)"><div class="wrap center"><span class="tag">Questions</span><h2 class="h2 reveal">Courier tracking: common questions</h2>{faq_html(TK_FAQ)}</div></section>"""
page(
    "courier-tracking.html",
    "Courier tracking",
    "courier-tracking.html",
    TK_HERO,
    TK_MAIN,
    '<link rel="stylesheet" href="track.css">',
    '<script src="parcel-core.js"></script><script src="track.js"></script>',
    seo={
        "title": "Courier Tracking: Delhivery, Valmo, Shadowfax | SellerOne",
        "desc": "Track Delhivery, Valmo, Shadowfax, Shiprocket and India Post parcels by tracking number. See status and scan history for up to 30 parcels. Free.",
        "priority": "0.8",
        "ld": [
            {
                "@context": "https://schema.org",
                "@type": "WebApplication",
                "name": "SellerOne Courier Tracking",
                "url": SITE_URL + "/courier-tracking",
                "applicationCategory": "BusinessApplication",
                "operatingSystem": "Any (web browser)",
                "offers": {"@type": "Offer", "price": "0", "priceCurrency": "INR"},
                "inLanguage": "en-IN",
            },
            crumbs_ld([("Home", "/"), ("Courier tracking", "/courier-tracking")]),
            faq_ld(TK_FAQ),
        ],
    },
)

# ---------------------------------------------------------------- AI ASSISTANT
AS_HERO = """<div class="as-top" aria-hidden="true"></div>"""
AS_FAQ = [
    (
        "What can the assistant do?",
        "It can check where a Delhivery, Valmo, Shadowfax, Shiprocket or India Post parcel is and explain what the status means, estimate your profit and the price you need for a target margin, and explain how to crop and sort your labels.",
    ),
    ("Is it free?", "Yes. To keep it free for everyone, each visitor gets a daily message limit."),
    (
        "Is the assistant always right?",
        "No. It is an AI and can make mistakes. Parcel details come from the couriers, and profit figures are estimates based on the numbers you give. Check anything important with the courier or your accountant.",
    ),
    (
        "What happens to my messages?",
        "Your conversation is kept on your own device. To answer, your message and any parcel details are sent through our server to an AI provider. We do not store them. Please do not type customers' phone numbers, addresses or payment details.",
    ),
    (
        "Can it track any courier?",
        "Delhivery, Valmo, Shadowfax, Shiprocket and India Post for now. Paste the tracking number and it works out the courier.",
    ),
]


def ic(d):
    return f'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{d}</svg>'


AS_MAIN = f"""<section class="asx-sec" id="chat"><div class="asx" id="asx">
<aside class="asx-side" id="asxSide" aria-label="Your chats">
 <div class="top"><button type="button" class="new" id="asNew"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>New chat</button>
 <label class="search"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input id="asSearch" type="search" placeholder="Search chats..." aria-label="Search chats" autocomplete="off"></label></div>
 <nav class="list" id="asList" aria-label="Chat history"></nav>
 <div class="acct" id="asAcct"></div>
 <div class="foot"><span>Saved on this device only</span><button type="button" id="asWipe">Clear all</button></div>
</aside>
<div class="asx-backdrop" id="asBack"></div>
<main class="asx-main empty">
 <div class="asx-bar"><button type="button" class="tg" id="asToggle" aria-label="Show or hide chats"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16"/></svg></button>
  <span class="crumb"><b id="asCrumb">New chat</b></span>
  <button type="button" class="newtop" id="asNew2"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg><span>New chat</span></button></div>
 <div class="asx-content">
  <div class="asx-body" id="asBody"><div class="asx-col">
   <div class="asx-empty" id="asEmpty"><img class="mark" src="logo-mark.svg" width="54" height="54" alt=""><h1>What can I do for you?</h1><p>I can check parcels, work out profit and price, and help with your labels.</p></div>
   <div class="as-log" id="asLog" role="log" aria-live="polite" aria-label="Conversation"></div></div></div>
  <button type="button" class="asx-jump" id="asJump" hidden aria-label="Jump to the latest message"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12l7 7 7-7"/></svg>Latest</button>
  <div class="asx-dock"><div class="asx-col">
   <div class="as-fups" id="asFups" hidden></div>
   <form class="asx-box" id="asForm" autocomplete="off"><textarea id="asIn" rows="1" maxlength="800" placeholder="Ask about a parcel, a price or your labels..." aria-label="Your message"></textarea>
    <div class="row"><button type="button" class="asx-plus" id="asPlus" aria-label="Upload a sales file" title="Upload a sales file (CSV, Excel or JSON)"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg></button><input type="file" id="asFile" accept=".csv,.xlsx,.json,text/csv,application/json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden><span class="mode"><img src="logo-mark.svg" width="18" height="18" alt="">SellerOne Assistant</span><span class="hint">Enter to send &middot; Shift+Enter for a new line</span>
     <button type="submit" class="asx-send" id="asSend" aria-label="Send message"><svg class="i-send" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg><svg class="i-stop" width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><rect x="5" y="5" width="14" height="14" rx="3"/></svg></button></div></form>
   <div class="asx-caps" id="asSugg">
    <button type="button" data-widget="track">{ic('<path d="M1 6h13v10H1zM14 10h4l3 3v3h-7z"/><circle cx="6" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>')}<b>Track a parcel</b><span>Paste a tracking number from Delhivery, Valmo, Shadowfax, Shiprocket or India Post</span></button>
    <button type="button" data-widget="profit">{ic('<path d="M4 19V9M10 19V5M16 19v-7M22 19H2"/>')}<b>Work out my profit</b><span>Enter your cost, selling price and shipping</span></button>
    <button type="button" data-widget="price">{ic('<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.3"/>')}<b>Find the right price</b><span>&ldquo;What price gives me a 15% margin?&rdquo;</span></button>
    <button type="button" data-send="How do I sort Meesho labels by courier?">{ic('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>')}<b>Get help with labels</b><span>Crop empty space and sort by courier or SKU</span></button></div>
   <p class="as-note">AI can make mistakes. Check important details with the courier. Please do not share customers' phone numbers or addresses.</p></div></div>
 </div></main></div><div class="sg-modal" id="asModal" role="dialog" aria-modal="true" aria-labelledby="sgTitle" hidden>
<div class="sg-card">
<aside class="sg-side" aria-hidden="true">
 <img class="sg-photo" src="seller-photo.jpg" width="760" height="1140" alt="" decoding="async">
 <div class="sg-copy"><h3>Grow your online sales with less work</h3><p>Made for Meesho, Flipkart and Amazon sellers.</p></div>
</aside>
<div class="sg-main"><button type="button" class="sg-x" id="sgClose" aria-label="Close"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
 <img class="sg-logo" src="logo-mark.svg" width="72" height="72" alt="SellerOne">
 <h2 id="sgTitle">Welcome to SellerOne</h2>
 <p class="sg-tag">Sign in to start chatting with your selling assistant.</p>
 <div class="sg-google" id="sgGoogle" hidden></div><p class="sg-status" id="sgStatus" role="status" hidden>Signing you in&hellip;</p>
 <button type="button" class="gbtn sg-go" id="asSignIn"><svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg><span>Continue with Google</span></button>
 <p class="sg-fine">By continuing you agree to our <a href="terms.html">Terms</a> and <a href="privacy.html">Privacy Policy</a>.</p>
</div></div></div>
</section>
<section class="legal"><div class="wrap legal-wrap"><h2>Your selling assistant</h2>
<p>Ask in plain words. Paste a tracking number and the assistant checks the courier and explains the status and what to do next. Tell it your product cost, selling price and shipping, and it works out your profit per order and the returns you can afford. It also knows the SellerOne tools, so it can show you how to <a href="labels.html">crop and sort your labels</a>, use the <a href="meesho-profit-calculator.html">profit calculator</a> or <a href="courier-tracking.html">track several parcels at once</a>.</p></div></section>
<section class="sec" style="background:var(--soft)"><div class="wrap center"><span class="tag">Questions</span><h2 class="h2 reveal">About the assistant</h2>{faq_html(AS_FAQ)}</div></section>"""
page(
    "assistant.html",
    "AI assistant",
    "assistant.html",
    AS_HERO,
    AS_MAIN,
    '<link rel="stylesheet" href="assistant.css">',
    '<script src="vendor/supabase.min.js"></script><script src="config.js"></script><script src="assistant.js"></script>',
    seo={
        "appbar": True,
        "title": "AI Assistant for Sellers: Parcels, Profit, Labels | SellerOne",
        "desc": "Ask the SellerOne AI assistant where your parcel is, what price gives you a good margin, or how to crop and sort labels. Free, with daily limits.",
        "priority": "0.8",
        "ld": [
            {
                "@context": "https://schema.org",
                "@type": "WebApplication",
                "name": "SellerOne AI Assistant",
                "url": SITE_URL + "/assistant",
                "description": "A free AI selling assistant for Indian online sellers: checks courier parcels, works out profit and price, answers label questions and reads a sales file (CSV, Excel or JSON) to show where to focus.",
                "featureList": [
                    "Track courier parcels and explain the status",
                    "Work out profit per order and a safe selling price",
                    "Answer label cropping and sorting questions",
                    "Upload a sales file (CSV, Excel or JSON) for insights on where to focus sales and returns",
                ],
                "applicationCategory": "BusinessApplication",
                "operatingSystem": "Any (web browser)",
                "offers": {"@type": "Offer", "price": "0", "priceCurrency": "INR"},
                "inLanguage": "en-IN",
            },
            crumbs_ld([("Home", "/"), ("AI assistant", "/assistant")]),
            faq_ld(AS_FAQ),
        ],
    },
)

# ---------------------------------------------------------------- LEGAL PAGES
import legal_pages

LEGAL_DESC = {
    "privacy.html": "How SellerOne handles your data: the PDF files you add to the label tools, how they are stored, cookies, advertising and your rights.",
    "terms.html": "The terms for using SellerOne's label cropper and sorting tools, including your responsibilities and our limits of liability.",
    "disclaimer.html": "SellerOne is independent and not affiliated with Meesho, Flipkart, Amazon or any courier. Read what our tools do and do not guarantee.",
    "about.html": "SellerOne is a free website for online sellers in India: label cropping and sorting, profit calculator, Meesho GST return helper, courier tracking and AI tools.",
    "credits.html": "Thank you to the tools and teams behind SellerOne: Vercel, TokenHarbor, Groq, Supabase, Lightpanda and more, with links so you can try them too.",
    "contact.html": "Contact the SellerOne team with questions, feedback, a problem with a file, or a request to delete your data.",
}
for _f, _t, _html in legal_pages.PAGES:
    page(
        _f,
        _t,
        _f,
        f'<div class="page-hero legal-hero"><h1>{_t}</h1></div>',
        _html,
        seo={
            "title": f"{_t} | SellerOne",
            "desc": LEGAL_DESC[_f],
            "priority": "0.3",
            "ld": (
                [
                    {
                        "@context": "https://schema.org",
                        "@type": "ContactPage",
                        "name": "Contact SellerOne",
                        "url": url_for(_f),
                    }
                ]
                if _f == "contact.html"
                else [
                    {
                        "@context": "https://schema.org",
                        "@type": "AboutPage" if _f == "about.html" else "WebPage",
                        "name": _t,
                        "url": url_for(_f),
                        "inLanguage": "en-IN",
                        "isPartOf": {"@type": "WebSite", "name": "SellerOne", "url": SITE_URL + "/"},
                    },
                    crumbs_ld([("Home", "/"), (_t, "/" + _f[:-5])]),
                ]
            ),
        },
    )

# ---------------------------------------------------------------- ANALYZER (the app)
SEARCH_SVG = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>'
app_hero = """<div class="page-hero ap-hero">
<h1>Know your <em>competition</em><br>in seconds</h1>
<p>Search any product on Meesho or Flipkart and compare competitor listings: price, discount, rating and review counts.</p>
<form id="f" class="ap-search" data-app role="search" autocomplete="off"><div class="ap-sb"><div class="ap-mk" id="mk"><button type="button" class="ap-mk-b" id="mkBtn" aria-haspopup="listbox" aria-expanded="false" aria-label="Choose a marketplace to search"><img id="mkImg" src="mk-meesho.png" width="26" height="26" alt=""><span id="mkName">Meesho</span><svg class="chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button><ul class="ap-mk-m" id="mkMenu" role="listbox" aria-label="Marketplace" hidden><li role="option" data-p="meesho" aria-selected="true" tabindex="-1"><img src="mk-meesho.png" width="34" height="34" alt=""><span><b>Meesho</b><small>Search Meesho listings</small></span><svg class="ck" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></li><li role="option" data-p="flipkart" aria-selected="false" tabindex="-1"><img src="mk-flipkart.png" width="34" height="34" alt=""><span><b>Flipkart</b><small>Search Flipkart listings</small></span><svg class="ck" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></li></ul></div><i class="ap-vr" aria-hidden="true"></i><input id="q" type="text" placeholder="Search a product" aria-label="Product to search" enterkeyhint="search" autocapitalize="off" autofocus><button class="btn" id="go" type="submit"><span class="go-l">Compare listings</span><span class="go-s">Search</span></button></div>
<p class="ap-eg" id="eg"></p></form></div>"""

app_main = (
    """<section class="ap" id="app"><div class="ap-wrap">
<aside class="ap-side" id="side">
 <div class="ap-opts" id="opts" role="group" aria-label="Search options">
  <div class="ap-oh" id="optsH"><b>Search options</b><span class="ap-osum" id="osum"></span></div>
  <div class="ap-og">
   <div class="ap-fld"><label for="lim">Results per product</label>
    <select id="lim"><option value="20" selected>20 results</option><option value="40">40 results</option><option value="60">60 results</option><option value="80">80 results</option><option value="100">100 results</option></select>
    <span class="ap-help">More results take a few seconds longer.</span></div>
   <div class="ap-fld"><label for="m">Matching</label>
    <select id="m"><option value="all">All words in query</option><option value="any">Any word</option><option value="off">Show everything</option></select>
    <span class="ap-help">Hide listings that don't match your words.</span></div>
   <div class="ap-fld"><label for="ex">Exclude words</label><input id="ex" placeholder="e.g. kids, plastic"><span class="ap-help">Comma separated.</span></div>
  </div>
  <p class="ap-note">Compare several products at once by separating them with commas.</p>
 </div>
 <div class="ap-sh" id="sideHist"></div>
</aside>
<div class="ap-main is-empty" id="results">
 <div class="ap-banner" id="bn" role="alert"></div>
 <div class="ap-empty" id="empty"><div class="ap-eic">"""
    + SEARCH_SVG.replace('width="20" height="20"', 'width="30" height="30"')
    + """</div><h3>Search a product to get started</h3><p>Results appear here with price, rating and review insights.</p></div>
 <div class="ap-load" id="load" role="status" aria-live="polite">
  <div class="ap-stage" aria-hidden="true">
   <i class="ap-glow"></i>
   <img class="ap-box" src="logo-mark.svg" alt="">
   <span class="ap-chip ap-k1"><b>₹</b>Price</span><span class="ap-chip ap-k2"><b>★</b>Rating</span><span class="ap-chip ap-k3"><b>✓</b>Reviews</span>
  </div>
  <h3>Finding the best listings for you</h3>
  <p class="ap-say" id="say">Opening Meesho…</p>
  <p class="ap-hint">This usually takes under a minute</p>
 </div>
 <div class="ap-more" id="more" role="status" aria-live="polite"><span class="ap-mdot"></span><span id="moret">Here are the first results. We're still looking for more…</span></div>
 <div class="ap-sum" id="sum"></div>
 <div class="ap-bar" id="bar">
  <span class="ap-cnt" id="cnt"></span>
  <input id="tf" type="search" placeholder="Filter results" aria-label="Filter results">
  <select id="sortm" class="ap-sortm" aria-label="Sort results"></select>
  <button class="btn sm ghost" id="cc" type="button">Copy</button><button class="btn sm ghost" id="dc" type="button">CSV</button><button class="btn sm ghost" id="dj" type="button">JSON</button>
 </div>
 <div class="ap-tw" id="tw"><table><thead><tr id="hd2"></tr></thead><tbody id="tb"></tbody></table></div>
</div></div></section>"""
)
_i = AS_MAIN.index('<div class="sg-modal"')
_j = AS_MAIN.index("</div></div></div>", _i) + len("</div></div></div>")
SG_MODAL = AS_MAIN[_i:_j].replace(
    "Sign in to start chatting with your selling assistant.",
    "Sign in with Google to compare listings on Meesho and Flipkart.",
)
APP_FAQ = [
    (
        "Which marketplaces can I search?",
        "Meesho and Flipkart. Choose one in the search box, then type a product name.",
    ),
    (
        "What can I compare?",
        "Price, discount, rating and review counts for competitor listings. Some listings have no rating to show.",
    ),
    (
        "Is it free?",
        "Yes. Sign in with Google to search. There is a daily limit of 20 searches.",
    ),
    (
        "Can I search more than one product at once?",
        "Yes. Separate the product names with commas.",
    ),
    (
        "Can I save the results?",
        "Yes. You can copy them or download them as a CSV or JSON file.",
    ),
]
APP_ABOUT = f"""<section class="legal"><div class="wrap legal-wrap"><h2>Check what other sellers charge</h2>
<p>Before you list a product or change its price, search for it and see the listings you will compete with. Compare their price, discount, rating and review counts in one table, hide listings that do not match your words, and download the results. Then use the <a href="meesho-profit-calculator.html">profit calculator</a> to check your margin at that price, or the <a href="ai-listing-writer.html">AI listing writer</a> to write your title and description.</p></div></section>
<section class="sec" style="background:var(--soft)"><div class="wrap center"><span class="tag">Questions</span><h2 class="h2 reveal">About competitor price checking</h2>{faq_html(APP_FAQ)}</div></section>"""
page(
    "app.html",
    "Competitor Analyzer",
    "app.html",
    app_hero,
    app_main + SG_MODAL + APP_ABOUT,
    '<link rel="stylesheet" href="tool.css"><link rel="stylesheet" href="signin.css">',
    '<script src="vendor/supabase.min.js"></script><script src="config.js"></script><script src="signin.js"></script><script src="tool.js"></script>',
    seo={
        "title": "Meesho & Flipkart Competitor Price Checker | SellerOne",
        "desc": "Search a product on Meesho or Flipkart and compare competitor prices, discounts, ratings and review counts. Free with Google sign-in.",
        "priority": "0.8",
        "ld": [
            {
                "@context": "https://schema.org",
                "@type": "WebApplication",
                "name": "SellerOne Competitor Analyzer",
                "url": SITE_URL + "/app",
                "description": "A free tool for Indian online sellers to compare competitor listings on Meesho and Flipkart.",
                "applicationCategory": "BusinessApplication",
                "operatingSystem": "Any (web browser)",
                "offers": {"@type": "Offer", "price": "0", "priceCurrency": "INR"},
                "inLanguage": "en-IN",
            },
            crumbs_ld([("Home", "/"), ("Competitor Analyzer", "/app")]),
            faq_ld(APP_FAQ),
        ],
    },
)

# ---------------------------------------------------------------- LISTING WRITER
LW_FAQ = [
    (
        "What does the AI Listing Writer make?",
        "Three title options, bullet points (for Flipkart and Amazon), a plain-text description and a list of search words, written for the marketplace you pick. You can write in English, Hinglish or Hindi.",
    ),
    (
        "Is it free?",
        "Yes. Sign in with Google and write up to 25 listings a day. The limit keeps the tool free for everyone.",
    ),
    (
        "Will it make up features my product does not have?",
        "It is told to use only the details you give and to leave out anything missing. Still, read every line before you publish and fix anything that does not match your product.",
    ),
    (
        "Does it follow Meesho, Flipkart and Amazon rules?",
        "It keeps to the usual title lengths, avoids all caps, emojis and claims like &ldquo;100% original&rdquo; or &ldquo;best price&rdquo;, and skips medical claims. Marketplace rules differ by category and change over time, so check your category guide before you upload.",
    ),
    (
        "What should I not type in?",
        "Only product details. Please do not enter customer names, phone numbers or addresses.",
    ),
]


def _lw_f(i, label, ph, area=False, req=False, hint=""):
    tag = (
        f'<textarea id="{i}" rows="3" maxlength="500" placeholder="{ph}"></textarea>'
        if area
        else f'<input id="{i}" type="text" maxlength="120" placeholder="{ph}" autocomplete="off"{" required" if req else ""}>'
    )
    return f'<div class="lw-f"><label for="{i}">{label}{"" if req else " <span>(optional)</span>"}</label>{tag}{f"<small>{hint}</small>" if hint else ""}</div>'


def _lw_seg(name, items, sel):
    return (
        f'<div class="lw-seg" role="radiogroup">'
        + "".join(
            f'<label><input type="radio" name="{name}" value="{v}"{" checked" if v == sel else ""}><span>{t}</span></label>'
            for v, t in items
        )
        + "</div>"
    )


LW_HERO = """<div class="page-hero lw-hero"><span class="tag">Free AI listing writer</span><h1>AI Listing Writer for <em>Meesho, Flipkart &amp; Amazon</em></h1>
<p>Tell us about your product. Get product titles, bullet points, a description and search words in seconds, in English, Hinglish or Hindi.</p></div>"""
LW_MAIN = f"""<section class="lw"><div class="lw-wrap">
<form class="lw-form" id="lwForm" data-app novalidate>
 <div class="lw-card"><h2><span class="lw-n">1</span>Where will you sell?</h2>
  {_lw_seg("market", [("meesho", "Meesho"), ("flipkart", "Flipkart"), ("amazon", "Amazon")], "meesho")}
  <p class="lw-sub">Language</p>
  {_lw_seg("lang", [("en", "English"), ("hinglish", "Hinglish"), ("hi", "&#2361;&#2367;&#2306;&#2342;&#2368;")], "en")}
 </div>
 <div class="lw-card"><h2><span class="lw-n">2</span>Your product</h2>
  {_lw_f("lwProduct", "What is it?", "e.g. Women's cotton kurti", req=True)}
  <div class="lw-row">{_lw_f("lwMaterial", "Material", "e.g. Pure cotton")}{_lw_f("lwColor", "Colour", "e.g. Blue, Maroon")}</div>
  <div class="lw-row">{_lw_f("lwSize", "Size or pack", "e.g. S to XXL, pack of 2")}{_lw_f("lwBrand", "Brand", "Leave empty if none")}</div>
  {_lw_f("lwFeatures", "Key features", "e.g. Straight fit, 3/4 sleeves, machine washable, printed", area=True)}
  <div class="lw-row">{_lw_f("lwAudience", "Made for", "e.g. Women, office wear")}{_lw_f("lwKeywords", "Words to include", "e.g. kurti for women, daily wear")}</div>
 </div>
 <button class="btn lw-go" id="lwGo" type="submit">Write my listing</button>
 <p class="lw-fine">Please enter only product details, never customer information. AI can make mistakes, so read it before you publish.</p>
</form>
<div class="lw-out" id="lwOut" aria-live="polite">
 <div class="lw-empty" id="lwEmpty"><h3>Your listing will appear here</h3>
  <ul><li>Three title options with a length check</li><li>Bullet points for Flipkart and Amazon</li><li>A clear description without risky claims</li><li>Search words buyers type</li></ul></div>
</div>
</div></section>"""
LW_PROSE = f"""<section class="legal"><div class="wrap legal-wrap"><h2>Write better product listings with AI</h2>
<p>A good title says what the product is first, then the details a buyer searches for: material, colour, size and who it is for. A good description is short, true and easy to read on a phone. The AI Listing Writer follows that pattern for you and keeps each title within a sensible length for the marketplace you choose.</p>
<p>Working out your price too? Use the <a href="meesho-profit-calculator.html">profit calculator</a>, then prepare parcels with the <a href="labels.html">label cropper</a>.</p></div></section>
<section class="sec" style="background:var(--soft)"><div class="wrap center"><span class="tag">Questions</span><h2 class="h2 reveal">AI Listing Writer: common questions</h2>{faq_html(LW_FAQ)}</div></section>"""
LW_MODAL = SG_MODAL.replace(
    "Sign in with Google to compare listings on Meesho and Flipkart.",
    "Sign in with Google to write your listing for free.",
)
page(
    "ai-listing-writer.html",
    "AI Listing Writer",
    "ai-listing-writer.html",
    LW_HERO,
    LW_MAIN + LW_PROSE + LW_MODAL,
    '<link rel="stylesheet" href="listing.css"><link rel="stylesheet" href="signin.css">',
    '<script src="vendor/supabase.min.js"></script><script src="config.js"></script><script src="signin.js"></script><script src="listing.js"></script>',
    seo={
        "title": "AI Listing Writer: Product Titles & Descriptions | SellerOne",
        "desc": "Free AI listing writer for Meesho, Flipkart and Amazon sellers. Generate product titles, descriptions, bullet points and search words in English, Hinglish or Hindi.",
        "priority": "0.9",
        "ld": [
            {
                "@context": "https://schema.org",
                "@type": "WebApplication",
                "name": "SellerOne AI Listing Writer",
                "url": SITE_URL + "/ai-listing-writer",
                "applicationCategory": "BusinessApplication",
                "operatingSystem": "Any (web browser)",
                "description": "Writes product titles, bullet points, descriptions and search words for Meesho, Flipkart and Amazon listings in English, Hinglish or Hindi.",
                "offers": {"@type": "Offer", "price": "0", "priceCurrency": "INR"},
                "inLanguage": "en-IN",
            },
            crumbs_ld([("Home", "/"), ("AI Listing Writer", "/ai-listing-writer")]),
            faq_ld(LW_FAQ),
        ],
    },
)



# ---------------------------------------------------------------- LABEL TRIMMER
UP_SVG = '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/></svg>'
labels_hero = """<div class="page-hero lb-hero">
<h1>Label cropper: crop and sort your <em>label PDFs</em></h1>
<p>Remove the blank space from Meesho, Flipkart and Amazon shipping labels, or sort Meesho labels by courier and SKU so packing and pickup go faster.</p>
<button class="btn" id="heroPick" type="button">Choose PDF files</button></div>"""

labels_main = (
    """<section class="lb" id="upload"><div class="lb-wrap">
<aside class="lb-side">
 <div class="lb-drop" id="drop" role="button" tabindex="0" aria-label="Upload PDF files">
  <div class="lb-dic">"""
    + UP_SVG
    + """</div>
  <b>Drop your PDFs here</b><span>or <u>choose files</u></span>
  <small>Large files are fine · several files at once</small>
  <input id="file" type="file" accept="application/pdf,.pdf" multiple hidden>
 </div>
 <div class="lb-opts">
  <b>What do you need?</b>
  <div class="lb-tasks" role="radiogroup" aria-label="What do you need">
   <label><input type="radio" name="task" value="trim" checked><span><i>Trim</i><strong>Remove empty space</strong><em>Cuts the blank area under each label and invoice</em></span></label>
   <label><input type="radio" name="task" value="pickup"><span><i>Pickup</i><strong>Pickup sorting</strong><em>Grouped by courier, then SKU from Z to A</em></span></label>
   <label><input type="radio" name="task" value="sku"><span><i>SKU</i><strong>SKU sorting</strong><em>All labels in one list, SKU from Z to A</em></span></label>
  </div>
 </div>
 <div class="lb-opts" id="trimOpts">
  <b>What to trim</b>
  <div class="lb-seg" role="radiogroup" aria-label="What to trim">
   <label><input type="radio" name="mode" value="bottom" checked><span>Bottom space</span></label>
   <label><input type="radio" name="mode" value="all"><span>All margins</span></label>
  </div>
  <p class="lb-help" id="modeHelp"></p>
 </div>
 <div class="lb-opts" id="sortOpts" hidden>
  <label class="lb-chk"><input type="checkbox" id="sortTrim" checked><span>Also remove the empty space under each label</span></label>
  <p class="lb-help">All files you upload are combined into one sorted PDF.</p>
 </div>
 <p class="lb-priv"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg><span>Trimming and sorting happen in your browser. A copy of your upload is stored securely and is never shown to anyone else.</span></p>
</aside>
<div class="lb-main" id="main">
 <div class="lb-banner" id="banner" role="alert"></div>
 <div class="lb-empty" id="empty">
  <div class="lb-demo" aria-hidden="true">
   <div class="lb-page"><i class="lb-l"></i><i class="lb-v"></i><em class="lb-gap"></em></div>
   <svg class="lb-arrow" width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
   <div class="lb-page lb-after"><i class="lb-l"></i><i class="lb-v"></i></div>
  </div>
  <h3>Keep the label and invoice, lose the empty space</h3>
  <ol class="lb-steps"><li><b>1</b> Upload your label PDFs</li><li><b>2</b> We find where the content ends</li><li><b>3</b> Download the trimmed PDFs</li></ol>
 </div>
 <div class="lb-sort" id="sortBox" hidden></div>
 <div class="lb-listhead" id="listhead"><span id="listcount"></span><span class="lb-hbtns"><button class="btn sm ghost" id="dlAll" type="button">Download all</button><button class="btn sm ghost" id="clearAll" type="button">Clear</button></span></div>
 <div class="lb-list" id="list"></div>
</div></div></section>"""
)
labels_main += """<section class="legal lb-about"><div class="wrap legal-wrap"><h2>About this label cropper</h2>
<p>This free label cropper removes the empty space around shipping labels in a PDF. Add a file, choose <b>Remove empty space</b>, and every page is cropped to its own content. Barcodes and text are not redrawn, so they stay sharp.</p>
<p>For Meesho labels you can also use <b>Pickup sorting</b> to group labels by courier partner, or <b>SKU sorting</b> to put them in SKU order with variants kept together.</p>
<h2>Guides for your marketplace</h2>
<ul><li><a href="meesho-label-crop.html">Meesho label crop</a>: crop and sort Meesho labels</li><li><a href="flipkart-label-crop.html">Flipkart label crop</a>: trim Flipkart label PDFs</li><li><a href="amazon-label-crop.html">Amazon label crop</a>: crop Amazon shipping labels</li><li><a href="label-cropper.html">Label cropper</a>: how automatic label cropping works</li></ul>
<p>New here? Read <a href="how-to-crop-meesho-labels.html">how to crop Meesho labels step by step</a>.</p></div></section>"""
page(
    "labels.html",
    "Label Tools",
    "labels.html",
    labels_hero,
    labels_main,
    '<link rel="stylesheet" href="labels.css">',
    '<script src="vendor/supabase.min.js"></script><script src="config.js"></script><script src="labels-store.js"></script><script src="vendor/pdf.min.js"></script><script src="vendor/pdf-lib.min.js"></script><script src="labels-engine.js"></script><script src="labels.js"></script>',
    seo={
        "title": "Label Cropper & Sorter: Meesho, Flipkart, Amazon | SellerOne",
        "desc": "Crop shipping label PDFs and sort Meesho labels by courier or SKU, right in your browser. Remove blank space, keep barcodes sharp. Free to use.",
        "priority": "1.0",
        "ld": [APP_LD, crumbs_ld([("Home", "/"), ("Label cropper", "/labels")])],
    },
)

# ---------------------------------------------------------------- JS
open(os.path.join(OUT, "app.js"), "w").write("""
(function(){
 var $=function(s,c){return Array.prototype.slice.call((c||document).querySelectorAll(s))};
 var b=document.getElementById('burger'),m=document.getElementById('menu');
 function menu(open){m.classList.toggle('open',open);b.setAttribute('aria-expanded',open?'true':'false');b.setAttribute('aria-label',open?'Close menu':'Open menu');document.documentElement.classList.toggle('menu-open',open)}
 if(b){b.addEventListener('click',function(e){e.stopPropagation();menu(!m.classList.contains('open'))});
  document.addEventListener('click',function(e){if(m.classList.contains('open')&&!m.contains(e.target))menu(false)});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&m.classList.contains('open')){menu(false);b.focus()}});
  window.addEventListener('resize',function(){if(window.innerWidth>960)menu(false)});
  m.addEventListener('click',function(e){if(e.target.closest('a'))menu(false)})}
 // reveal on scroll
 var mo=document.documentElement.hasAttribute('data-motion')&&!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches);
 if(mo){setTimeout(function(){if(!window.S1Motion)$('.reveal').forEach(function(el){el.classList.add('in')})},3500)}else if('IntersectionObserver' in window){var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}})},{threshold:.12});$('.reveal').forEach(function(el){io.observe(el)})}else{$('.reveal').forEach(function(el){el.classList.add('in')})}
 // accordion on home
 $('.acc .it').forEach(function(it){it.addEventListener('click',function(){$('.acc .it').forEach(function(x){x.classList.remove('on')});it.classList.add('on')})});
 // tabs
 $('#tabs button').forEach(function(btn){btn.addEventListener('click',function(){$('#tabs button').forEach(function(x){x.classList.remove('on')});btn.classList.add('on');$('.tabp').forEach(function(p){p.classList.remove('on')});document.getElementById('tp'+btn.dataset.t).classList.add('on')})});
 // pricing toggle
 $('#billing button').forEach(function(btn){btn.addEventListener('click',function(){$('#billing button').forEach(function(x){x.classList.remove('on')});btn.classList.add('on');var y=btn.dataset.b==='y';$('.amt').forEach(function(a){a.textContent='$'+(y?a.dataset.y:a.dataset.m)});$('.bl').forEach(function(s){s.textContent=y?'yearly':'monthly'})})});
 // blog filter
 $('#cats button').forEach(function(btn){btn.addEventListener('click',function(){$('#cats button').forEach(function(x){x.classList.remove('on')});btn.classList.add('on');var c=btn.textContent;$('#gp .post').forEach(function(p){p.style.display=(c==='All'||p.dataset.c===c)?'':'none'})})});
 // forms
 $('form').forEach(function(f){if(f.hasAttribute('data-app'))return;f.addEventListener('submit',function(e){e.preventDefault();var i=f.querySelector('input');if(i&&i.value){var bt=f.querySelector('button');var o=bt.textContent;bt.textContent='Thanks! \\u2713';i.value='';setTimeout(function(){bt.textContent=o},2200)}else if(i){i.focus()}})});
 $('form .btn').forEach(function(bt){if(bt.closest('form').hasAttribute('data-app'))return;bt.addEventListener('click',function(){bt.closest('form').dispatchEvent(new Event('submit',{cancelable:true}))})});
})();
""")
print("built")

# ---------------------------------------------------------------- SITEMAP + ROBOTS
import datetime as _dt

_today = _dt.date.today().isoformat()
_rows = "".join(
    f"<url><loc>{url_for(f)}</loc><lastmod>{_today}</lastmod><changefreq>{'weekly' if f in ('index.html','blog.html') else 'monthly'}</changefreq><priority>{p}</priority></url>\n"
    for f, p in sorted(SITEMAP, key=lambda x: -float(x[1]))
)
open(os.path.join(OUT, "sitemap.xml"), "w").write(
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    + _rows
    + "</urlset>\n"
)
open(os.path.join(OUT, "site.webmanifest"), "w").write(
    _json.dumps(
        {
            "name": "SellerOne",
            "short_name": "SellerOne",
            "description": "Free tools for online sellers in India: label cropper, profit calculator, Meesho GST return helper, courier tracking and an AI assistant.",
            "start_url": "/",
            "display": "browser",
            "background_color": "#ffffff",
            "theme_color": "#3b6cf4",
            "icons": [
                {"src": "/icon-192.png", "sizes": "192x192", "type": "image/png"},
                {"src": "/icon-512.png", "sizes": "512x512", "type": "image/png"},
            ],
        },
        indent=1,
    )
    + "\n"
)
# Search and AI crawlers are welcome on the public pages; only the private API is off limits.
_BOTS = [
    "GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "Claude-User", "anthropic-ai",
    "PerplexityBot", "Perplexity-User", "Google-Extended", "Applebot-Extended", "Bingbot", "DuckDuckBot",
    "Amazonbot", "cohere-ai", "MistralAI-User", "YouBot", "Googlebot", "Claude-Web", "Applebot",
]
_rules = "".join(f"User-agent: {b}\nAllow: /\nDisallow: /api/\n\n" for b in _BOTS)
open(os.path.join(OUT, "robots.txt"), "w").write(
    f"User-agent: *\nAllow: /\nDisallow: /api/\n\n{_rules}Sitemap: {SITE_URL}/sitemap.xml\n"
)

# ---------------------------------------------------------------- llms.txt (a plain summary for AI assistants)
def _line(f):
    t, d = PAGEMETA[f]
    return f"- [{t}]({url_for(f)}): {d}"

_tools = ["labels.html", "meesho-label-crop.html", "flipkart-label-crop.html", "amazon-label-crop.html", "label-cropper.html", "meesho-profit-calculator.html", "meesho-gst-return.html", "ai-listing-writer.html", "courier-tracking.html", "app.html", "assistant.html"]
_guides = [A["slug"] + ".html" for A in seo_articles.ARTICLES]
_about = ["about.html", "contact.html", "privacy.html", "terms.html", "disclaimer.html", "credits.html"]
_intro = (
    "# SellerOne\n\n"
    "> SellerOne is a free website with simple tools for online sellers in India (Meesho, Flipkart, Amazon). "
    "It crops shipping label PDFs, sorts Meesho labels by courier and SKU, works out profit per order, turns Meesho GST reports into GSTR-1 and GSTR-3B numbers, tracks courier parcels, "
    "and has an AI selling assistant that can also read a sales file (CSV, Excel or JSON) and say where to focus. "
    "Label PDFs are trimmed and sorted in the browser, and sales files for the assistant are read on the device with only a short summary of numbers sent. Meesho GST files are read on the device and never uploaded; the tool prepares numbers and does not file returns. SellerOne is independent and not affiliated with any marketplace or courier.\n\n"
)
_sec = lambda h, fs: f"## {h}\n\n" + "\n".join(_line(f) for f in fs if f in PAGEMETA) + "\n\n"
open(os.path.join(OUT, "llms.txt"), "w").write(
    _intro + _sec("Tools", _tools) + _sec("Guides", _guides) + "## Optional\n\n" + "\n".join(_line(f) for f in _about if f in PAGEMETA)
    + f"\n- [Full text of the main pages for AI assistants]({SITE_URL}/llms-full.txt)\n"
)

def _md_table(m):
    """An HTML table as a Markdown table, so AI assistants keep the rows and columns."""
    rows = [
        [strip_tags(c).replace("|", "/") for c in _re.findall(r"(?is)<t[hd][^>]*>(.*?)</t[hd]>", r)]
        for r in _re.findall(r"(?is)<tr[^>]*>(.*?)</tr>", m.group(0))
    ]
    if "<thead" not in m.group(0):
        rows.insert(0, ["", ""])
    rows.insert(1, ["---"] * len(rows[0]))
    return "<p></p>" + "\x01".join("| " + " | ".join(r) + " |" for r in rows) + "<p></p>"


def _plain(h):
    h = _re.sub(r"(?is)<(script|style|svg|nav|header|footer)[^>]*>.*?</\1>", " ", h)
    h = _re.sub(r"(?is)<table[^>]*>.*?</table>", _md_table, h)
    h = _re.sub(r'(?is)<a [^>]*href="(https?://[^"]+)"[^>]*>(.*?)</a>', r"[\2](\1)", h)
    h = _re.sub(r"(?i)</(p|li|h[1-6]|div|section|tr)>", "\n", h)
    t = _re.sub(r"<[^>]+>", " ", h)
    t = t.replace("&amp;", "&").replace("&middot;", "-").replace("&nbsp;", " ").replace("&#39;", "'").replace("&quot;", '"')
    t = _re.sub(r" +([.,;:!?])(?=\s|$)", r"\1", _re.sub(r"[ \t]+", " ", t))
    return _re.sub(r"\n\s*", "\n\n", t).strip().replace("\x01", "\n")

_TOOL_UI = {"meesho-gst-return.html", "ai-listing-writer.html", "labels.html", "courier-tracking.html", "meesho-profit-calculator.html", "app.html", "assistant.html"}
_full = [_intro.rstrip() + "\n"]
for f in _tools + _guides + ["about.html"]:
    if f not in PAGEMETA:
        continue
    m = _re.search(r"<main[^>]*>(.*?)</main>", open(os.path.join(OUT, f)).read(), _re.S) or _re.search(
        r"<body[^>]*>(.*)</body>", open(os.path.join(OUT, f)).read(), _re.S
    )
    body = _plain(m.group(1))[:9000]
    if f == "meesho-gst-return.html":
        body = PAGEMETA[f][1] + "\n\n" + _plain(GS_PROSE.split('<span class="tag">Keep reading</span>')[0])
    elif f in _TOOL_UI:
        body = PAGEMETA[f][1]  # interactive pages: the description reads better than the widget text
    _full.append(f"\n---\n\n# {PAGEMETA[f][0]}\nURL: {url_for(f)}\n\n{body}\n")
open(os.path.join(OUT, "llms-full.txt"), "w").write("".join(_full))

# Markdown copies for AI assistants: the home page dossier, and one per guide.
open(os.path.join(OUT, "index.html.md"), "w").write("".join(_full))
for A in seo_articles.ARTICLES:
    body = _re.sub(r"(?i)<h2[^>]*>", "\n## ", _re.sub(r"(?i)<li[^>]*>", "\n- ", A["body"]))
    open(os.path.join(OUT, A["slug"] + ".html.md"), "w").write(
        f"# {A['h1']}\n\nURL: {url_for(A['slug'] + '.html')}\nPublished: {A['date']}\n\n{_plain(body)}\n"
    )

# Branded "page not found". <base> keeps styles and links working from any address.
# The box she sits on: a blue SellerOne parcel with a "404" shipping label on it.
# Drawn on the same 690 x 1010 canvas as her picture, so the seat and floor line up.
NF_BOX = """<svg class="nf-box" viewBox="0 0 690 1010" aria-hidden="true">
<ellipse cx="345" cy="978" rx="300" ry="20" fill="#1c2540" opacity=".13"/>
<path d="M110 548h470l30 58H80z" fill="#7fa0fb"/><path d="M315 548h60l8 58h-76z" fill="#dbe5ff"/>
<path d="M80 606h530v350a16 16 0 0 1-16 16H96a16 16 0 0 1-16-16z" fill="#3b6cf4"/><path d="M80 606h530v16H80z" fill="#2a52c9"/>
<g transform="translate(-12 0) rotate(-4 160 790)"><rect x="96" y="722" width="132" height="136" rx="10" fill="#fff"/>
<text x="112" y="770" font-family="'Plus Jakarta Sans',sans-serif" font-size="42" font-weight="700" fill="#0f1729">404</text>
<text x="112" y="793" font-family="'Plus Jakarta Sans',sans-serif" font-size="14" fill="#5b6478">Not found</text>
<path d="M112 808h5v34h-5zm9 0h2v34h-2zm6 0h7v34h-7zm11 0h3v34h-3zm7 0h2v34h-2zm6 0h5v34h-5zm9 0h2v34h-2zm6 0h7v34h-7zm11 0h3v34h-3zm7 0h5v34h-5zm9 0h2v34h-2zm6 0h4v34h-4z" fill="#0f1729"/></g>
<g fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" opacity=".9"><path d="M510 850v-86M490 784l20-20 20 20"/><path d="M570 850v-86M550 784l20-20 20 20"/></g>
</svg>"""
NF_ART = (
    '<div class="nf-art">'
    + NF_BOX
    + '<img class="nf-girl" src="nf-seller.webp" width="690" height="1010" alt="A puzzled seller shrugging, sitting on a parcel box" decoding="async">'
    + '<span class="nf-q nf-q1" aria-hidden="true">?</span><span class="nf-q nf-q2" aria-hidden="true">?</span><span class="nf-q nf-q3" aria-hidden="true">?</span></div>'
)
NF_HERO = f"""<div class="page-hero nf-hero"><div class="nf-copy"><span class="tag">Error 404</span><h1>This page is <em>not here</em></h1>
<p>We checked every parcel. The link may be old, or the address has a typing mistake.</p>
<div class="hero-btns"><a class="btn" href="index.html">Go to the home page</a><a class="btn ghost" href="labels.html">Crop my labels</a></div></div>{NF_ART}</div>"""
NF_MAIN = f"""<section class="sec"><div class="wrap center"><h2 class="h2">What were you looking for?</h2>
{tool_cards([("cut","Label Cropper","Crop and sort your shipping labels.","labels.html","Crop my labels"),
 ("chart","Profit Calculator","See what you keep on every order.","meesho-profit-calculator.html","Calculate my profit"),
 ("truck","Courier Tracking","Check where your parcels are.","courier-tracking.html","Track a parcel"),
 ("edit","AI Listing Writer","Write product titles and descriptions.","ai-listing-writer.html","Write a listing"),
 ("receipt","GST Return Helper","Turn Meesho GST files into GSTR-1 numbers.","meesho-gst-return.html","Prepare my GST numbers"),
 ("search","Competitor Analyzer","See what other sellers charge.","app.html","Compare prices")]).replace(" reveal", "")}</div></section>"""
page("404.html", "Page not found", "", NF_HERO, NF_MAIN, '<base href="/">', seo={"noindex": True, "no_canonical": True})
