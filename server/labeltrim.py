"""Trim the empty space off shipping-label PDFs (keeps the label *and* the invoice).

Each page is rendered to a greyscale bitmap, the last row that holds any content is found, and the page is
cropped just below it. Nothing is rewritten or re-compressed: only the page boxes change, so text stays
text and barcodes stay sharp. Files are handled in memory and never written to disk.

Uses pypdfium2 (PDFium; BSD/Apache licensed).
"""

import base64
import io
import struct
import threading
import zlib

import pypdfium2 as pdfium

INK = 235  # a pixel darker than this counts as content
SCALE = 2.0  # scan resolution (144 dpi): sees hairlines, stays fast
PAD_PT = 10  # margin kept around the content, in points
MIN_GAIN = 0.02  # pages that would shrink by less than 2% are left untouched
MAX_BYTES = 25 * 1024 * 1024
MAX_PAGES = 300
PREVIEW_SCALE = 0.8

_LOCK = threading.Lock()  # PDFium is not thread-safe
_BLANK = bytes(255 if i >= INK else 0 for i in range(256))  # translate table: 255 = blank, 0 = content


class PdfProblem(Exception):
    """An error whose message is safe to show to the visitor."""


def _png(width, height, rgb):
    raw = b"".join(b"\x00" + rgb[y * width * 3 : (y + 1) * width * 3] for y in range(height))

    def chunk(tag, data):
        c = struct.pack(">I", len(data)) + tag + data
        return c + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress(raw, 6))
        + chunk(b"IEND", b"")
    )


def _preview(page, cut=None):
    """PNG of one page. `cut` = (x0, y0, x1, y1) in points: draws a red outline of what will be kept."""
    bm = page.render(scale=PREVIEW_SCALE, grayscale=True)
    w, h, stride = bm.width, bm.height, bm.stride
    g = bytes(bm.buffer)
    if stride != w:
        g = b"".join(g[y * stride : y * stride + w] for y in range(h))
    rgb = bytearray(w * h * 3)
    rgb[0::3] = g
    rgb[1::3] = g
    rgb[2::3] = g
    if cut:
        pw, ph = page.get_size()
        fx, fy = w / pw, h / ph
        x0, y0 = max(0, int(cut[0] * fx)), max(0, int(cut[1] * fy))
        x1, y1 = min(w - 1, int(cut[2] * fx)), min(h - 1, int(cut[3] * fy))
        red = bytes((220, 38, 38))
        for t in range(2):  # 2px outline
            for x in range(x0, x1 + 1):
                for y in (y0 + t, y1 - t):
                    if 0 <= y < h:
                        rgb[(y * w + x) * 3 : (y * w + x) * 3 + 3] = red
            for y in range(y0, y1 + 1):
                for x in (x0 + t, x1 - t):
                    if 0 <= x < w:
                        rgb[(y * w + x) * 3 : (y * w + x) * 3 + 3] = red
    return _png(w, h, bytes(rgb))


def _content_box(page):
    """(left, top, right, bottom) of the content in display points, or None for a blank page."""
    bm = page.render(scale=SCALE, grayscale=True)
    w, h, stride = bm.width, bm.height, bm.stride
    buf = bytes(bm.buffer)
    top = bottom = None
    left, right = w, -1
    for y in range(h):
        row = buf[y * stride : y * stride + w]
        if min(row) >= INK:
            continue
        mask = row.translate(_BLANK)
        a, b = mask.find(b"\x00"), mask.rfind(b"\x00")
        if top is None:
            top = y
        bottom = y
        left, right = min(left, a), max(right, b)
    if top is None:
        return None
    pw, ph = page.get_size()
    fx, fy = pw / w, ph / h
    return left * fx, top * fy, (right + 1) * fx, (bottom + 1) * fy


def _to_page_box(page, rect):
    """Display-space rectangle (points, origin top-left) -> PDF box (left, bottom, right, top)."""
    L, B, R, T = page.get_cropbox()
    W, H = R - L, T - B
    rot = page.get_rotation() % 360

    def un(dx, dy):  # display -> unrotated, origin top-left
        return {0: (dx, dy), 90: (dy, H - dx), 180: (W - dx, H - dy), 270: (W - dy, dx)}[rot]

    (ax, ay), (bx, by) = un(rect[0], rect[1]), un(rect[2], rect[3])
    ux0, ux1, uy0, uy1 = min(ax, bx), max(ax, bx), min(ay, by), max(ay, by)
    return L + ux0, T - uy1, L + ux1, T - uy0


def trim_pdf(data, mode="bottom"):
    """mode 'bottom': remove only the empty space under the last content (label + invoice stay as they are).
    mode 'all':    also remove empty margins at the top and sides.
    Returns a dict with the new PDF bytes, page stats and before/after previews of page 1."""
    if len(data) > MAX_BYTES:
        raise PdfProblem(f"This file is too large (limit {MAX_BYTES // (1024 * 1024)} MB).")
    if not data.lstrip()[:5] == b"%PDF-":
        raise PdfProblem("This doesn't look like a PDF file.")
    with _LOCK:
        try:
            pdf = pdfium.PdfDocument(data)
        except pdfium.PdfiumError as e:
            raise PdfProblem("This PDF can't be opened. It may be damaged or password-protected.") from e
        try:
            n = len(pdf)
            if n == 0:
                raise PdfProblem("This PDF has no pages.")
            if n > MAX_PAGES:
                raise PdfProblem(f"Too many pages (limit {MAX_PAGES}).")
            old_area = new_area = 0.0
            changed, pages = 0, []
            before_png = after_png = None
            for i in range(n):
                page = pdf[i]
                pw, ph = page.get_size()
                box = _content_box(page)
                keep = (0.0, 0.0, pw, ph)
                if box:
                    l, t, r, b = box
                    if mode == "all":
                        keep = (max(0.0, l - PAD_PT), max(0.0, t - PAD_PT), min(pw, r + PAD_PT), min(ph, b + PAD_PT))
                    else:
                        keep = (0.0, 0.0, pw, min(ph, b + PAD_PT))
                area_keep = (keep[2] - keep[0]) * (keep[3] - keep[1])
                gain = 1 - area_keep / (pw * ph)
                do_crop = bool(box) and gain >= MIN_GAIN
                if i == 0:
                    before_png = _preview(page, keep if do_crop else None)
                old_area += pw * ph
                if do_crop:
                    l, b_, r, t_ = _to_page_box(page, keep)
                    for setter in (
                        page.set_mediabox,
                        page.set_cropbox,
                        page.set_trimbox,
                        page.set_bleedbox,
                        page.set_artbox,
                    ):
                        setter(l, b_, r, t_)
                    new_area += area_keep
                    changed += 1
                else:
                    new_area += pw * ph
                pages.append(
                    {
                        "w": round(pw),
                        "h": round(ph),
                        "new_h": round(keep[3] - keep[1]) if do_crop else round(ph),
                        "trimmed": do_crop,
                        "blank": box is None,
                    }
                )
                if i == 0:
                    after_png = _preview(page)
            out = io.BytesIO()
            pdf.save(out)
        finally:
            pdf.close()
    return {
        "pages": n,
        "trimmed_pages": changed,
        "saved_pct": round(100 * (1 - new_area / old_area), 1) if old_area else 0.0,
        "per_page": pages[:50],
        "pdf": out.getvalue(),
        "before_png": before_png,
        "after_png": after_png,
    }


def as_json(result):
    """JSON-safe version of a trim_pdf() result (binary parts base64-encoded)."""
    r = dict(result)
    for k in ("pdf", "before_png", "after_png"):
        r[k + "_b64"] = base64.b64encode(r.pop(k)).decode()
    if "parts" in r:
        r["parts_b64"] = [base64.b64encode(x).decode() for x in r.pop("parts")]
    return r


# ------------------------------------------------------------------ SORTING (courier / SKU)
import re

MAX_SORT_BYTES = 100 * 1024 * 1024
MAX_SORT_PAGES = 1500
SIZES = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "XXXL", "3XL", "4XL", "5XL"]
_SIZE_RE = re.compile(r"^(?:XXS|XS|S|M|L|XL|XXL|XXXL|\d?XL|\d{1,3}|FREE ?SIZE|FREE|ONE ?SIZE)$", re.I)
_ROW_A = re.compile(
    r"^(.+)\s+(XXS|XS|S|M|L|XL|XXL|XXXL|\dXL|Free\s?Size|One\s?Size|Free)\s+(\d+)\s+(.+?)\s+\d{6,}_\d+$", re.I
)  # SKU may end in a number: size must follow it
_ROW_B = re.compile(r"^(.+)\s+(\d{1,3})\s+(\d+)\s+(.+?)\s+\d{6,}_\d+$")  # numeric sizes (28, 30 ...)
_UNKNOWN = "Courier not found"


def read_label(page):
    """Read courier + product rows from one Meesho label page. Returns {'courier','items':[{sku,size,qty,color}]}."""
    t = page.get_textpage().get_text_range().replace("\r", "")
    lines = [x.strip() for x in t.split("\n")]
    courier = None
    for i, s in enumerate(lines):
        if re.search(r"\bpickup\b", s, re.I):
            if s.lower() == "pickup":
                j = i - 1
                while j >= 0 and (not lines[j] or re.match(r"(COD|Prepaid)\b", lines[j], re.I)):
                    j -= 1
                courier = lines[j] if j >= 0 else None
            else:
                courier = re.sub(r"\s*\bpickup\b\s*", " ", s, flags=re.I).strip() or None
            break
    items = []
    start = next((i for i, s in enumerate(lines) if re.match(r"SKU\s+Size\s+Qty", s, re.I)), None)
    if start is not None:
        end = next((i for i in range(start + 1, len(lines)) if lines[i].lower().startswith("fold here")), len(lines))
        blob = " ".join(x for x in lines[start + 1 : end] if x)
        for row in re.findall(r".+?\d{6,}_\d+", blob):  # one product row each, ends with the order number
            row = row.strip()
            m = _ROW_A.match(row) or _ROW_B.match(row)
            if m:
                items.append(
                    {
                        "sku": m.group(1).strip(),
                        "size": ("Free Size" if re.match(r"free\s?size$", m.group(2), re.I) else m.group(2).upper()),
                        "qty": int(m.group(3)),
                        "color": m.group(4).strip(),
                    }
                )
    return {"courier": courier, "items": items}


def _nat(s):
    return [(0, int(p)) if p.isdigit() else (1, p) for p in re.findall(r"\d+|\D+", s.lower())]


def _base(sku):
    """Product family of a SKU: 'SUHANA WATCH 1S' and 'SUHANA WATCH 1A' -> 'suhana watch 1' (variant letters dropped)."""
    return re.sub(r"(?<=\d)[A-Za-z]{1,2}$", "", sku.strip()).lower()


def _size_rank(s):
    s = (s or "").upper()
    return SIZES.index(s) if s in SIZES else (len(SIZES) if not s.isdigit() else 100 + int(s))


def sort_pdfs(blobs, by="pickup", trim=True):
    """Merge several label PDFs into one, sorted.
    by='pickup': grouped by courier (A-Z), each group SKU Z-A.   by='sku': every label SKU Z-A.
    Labels whose size is the same stay in S -> XXXL order. Unreadable pages go last."""
    total = sum(len(b) for b in blobs)
    if not blobs:
        raise PdfProblem("No file was received.")
    if total > MAX_SORT_BYTES:
        raise PdfProblem(f"Those files are too large together (limit {MAX_SORT_BYTES // (1024 * 1024)} MB).")
    with _LOCK:
        docs = []
        try:
            for b in blobs:
                if not b.lstrip()[:5] == b"%PDF-":
                    raise PdfProblem("One of the files doesn't look like a PDF.")
                try:
                    docs.append(pdfium.PdfDocument(b))
                except pdfium.PdfiumError as e:
                    raise PdfProblem("One of the PDFs can't be opened. It may be damaged or password-protected.") from e
            if sum(len(d) for d in docs) > MAX_SORT_PAGES:
                raise PdfProblem(f"Too many pages (limit {MAX_SORT_PAGES}).")
            recs = []
            for di, d in enumerate(docs):
                for pi in range(len(d)):
                    info = read_label(d[pi])
                    first = info["items"][0] if info["items"] else None
                    recs.append(
                        {
                            "d": di,
                            "p": pi,
                            "courier": info["courier"],
                            "sku": first["sku"] if first else "",
                            "size": first["size"] if first else "",
                            "qty": sum(i["qty"] for i in info["items"]) if first else 0,
                            "more": max(0, len(info["items"]) - 1),
                            "n": len(recs),
                            "color": first["color"] if first else "",
                        }
                    )
            # stable sorts: size ladder first, then SKU Z-A, then courier A-Z (last sort wins)
            for r in recs:
                r["base"] = _base(r["sku"])
            recs.sort(key=lambda r: _size_rank(r["size"]))
            recs.sort(key=lambda r: _nat(r["sku"]), reverse=True)  # variants: 1S before 1A
            tot = {}
            for r in recs:
                tot[r["sku"].lower()] = tot.get(r["sku"].lower(), 0) + (r["qty"] or 1)
                r["total"] = 0
            for r in recs:
                r["total"] = tot[r["sku"].lower()]
            recs.sort(key=lambda r: -r["total"])  # inside a family: the SKU with more pieces first
            recs.sort(key=lambda r: _nat(r["base"]), reverse=True)  # product families Z-A, variants kept together
            recs.sort(key=lambda r: not r["sku"])  # pages with no SKU go last
            if by == "pickup":
                recs.sort(
                    key=lambda r: (
                        (r["courier"] or _UNKNOWN).lower() == _UNKNOWN.lower() or not r["courier"],
                        (r["courier"] or "").lower(),
                    )
                )
            out = pdfium.PdfDocument.new()
            for r in recs:
                out.import_pages(docs[r["d"]], [r["p"]], index=len(out))
            buf = io.BytesIO()
            out.save(buf)
            out.close()
        finally:
            for d in docs:
                d.close()
    data = buf.getvalue()
    res = {"pages": len(recs)}
    groups = []
    if by == "pickup":
        for r in recs:
            name = r["courier"] or _UNKNOWN
            if groups and groups[-1]["name"].lower() == name.lower():
                groups[-1]["count"] += 1
            else:
                groups.append({"name": name, "count": 1})
    res["groups"] = groups
    res["unreadable"] = sum(1 for r in recs if not r["sku"])
    res["no_courier"] = sum(1 for r in recs if not r["courier"])
    rows, prev, g = [], None, 0
    for r in recs[:MAX_SORT_PAGES]:
        if r["base"] != prev:
            g += 1
            prev = r["base"]
        rows.append(
            {
                "courier": r["courier"] or "",
                "sku": r["sku"],
                "size": r["size"],
                "color": r["color"],
                "qty": r["qty"],
                "more": r["more"],
                "g": g,
                "total": r["total"],
            }
        )
    res["rows"] = rows
    if trim:
        t = trim_pdf(data, "bottom")
        res.update(
            saved_pct=t["saved_pct"],
            trimmed_pages=t["trimmed_pages"],
            pdf=t["pdf"],
            before_png=t["before_png"],
            after_png=t["after_png"],
        )
    else:
        res.update(saved_pct=0.0, trimmed_pages=0, pdf=data, before_png=b"", after_png=b"")
    # one PDF per courier (pickup mode): cut the finished PDF at the group boundaries
    res["parts"] = []
    if by == "pickup" and groups:
        with _LOCK:
            full = pdfium.PdfDocument(res["pdf"])
            try:
                pos = 0
                for g in groups:
                    part = pdfium.PdfDocument.new()
                    part.import_pages(full, list(range(pos, pos + g["count"])))
                    b = io.BytesIO()
                    part.save(b)
                    part.close()
                    res["parts"].append(b.getvalue())
                    pos += g["count"]
            finally:
                full.close()
    return res
