#!/usr/bin/env python3
"""Makes site/gst-rates.js, the GST rate list used by the GST return helper.

Source: the CBIC ready reckoner "CGST rates on goods as on 22.09.2025" (Notifications 9/2025, 10/2025, 02/2022 and
14/2025 - Central Tax (Rate)), turned into text with:  pdftotext -layout reckoner.pdf reckoner.txt
Run:  python3 build/gst_rates.py reckoner.txt [gazette.txt]      (the gazette text is only used to cross-check)

Later changes included by hand (read up to Notification 2/2026, in force from 1 November 2026):
  19/2025  tobacco and pan masala            -> not checked by the tool (SKIP)
  1/2026   drinks of heading 2202            -> not checked by the tool (SKIP)
  2/2026   4012 retreaded tractor tyres 5%   -> added below
When a new rate notification comes out, update this file and AS_OF.
"""
import json, os, re, sys

AS_OF = "2026-11-01"
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "site", "gst-rates.js")
SECTIONS = [
    (r"Schedule I – 2\.5", 5),
    (r"Schedule II – ?9", 18),
    (r"Schedule III ?– ?20", 40),
    (r"Schedule IV ?– ?1\.5", 3),
    (r"Schedule V – 0\.125", 0.25),
    (r"Schedule VI – 0\.75", 1.5),
    (r"Schedule VII – 14", 28),
]
EXPECT = {5: 516, 18: 640, 40: 13, 3: 15, 0.25: 3, 1.5: 2, 28: 6, 0: 161}  # last serial number of each list
SKIP = ["24", "2202", "21069020"]
CODE = r"(?:\d{4}(?: ?\d{2}){0,2}|\d{2}(?: \d{2}){1,3}|\d{2})"

# entries whose code column cannot be read automatically: (rate, serial number) -> codes ("!" = except)
FIX = {
    (5, 15): "0507 !050790",
    (5, 106): "1701 1702",
    (5, 143): "210690",
    (5, 145): "2106 !21069020",
    (5, 176): "2515 !25151220 !25151290 6802",
    (5, 179): "2516 !25161100 !25161200",
    (5, 209): "27111200 27111300 27111910",
    (5, 224): "29061110 30 3301",
    (5, 226): "30",
    (5, 292): "44",
    (5, 390): "63 !63053200 !63053300 !6309",
    (5, 462): "88",
    (5, 472): "89",
    (5, 474): "90",
    (5, 475): "90",
    (5, 476): "90",
    (5, 477): "90",
    (5, 478): "90",
    (5, 503): "9603",
    (5, 515): "",
    (5, 516): "",
    (18, 38): "29061190 30 3301",
    (18, 164): "44",
    (18, 183): "4817 !481730",
    (18, 185): "4819 !481910 !481920",
    (18, 199): "63 !6309",
    (18, 302): "73239410",
    (18, 610): "9401 !94011000",
    (18, 623): "9603 !96031000 !96032100",
    (18, 637): "",
    (18, 638): "",
    (18, 639): "",
    (40, 6): "870340 870360",
    (40, 7): "870350 870370",
    (40, 13): "",
    (0, 26): "06",
    (0, 113): "30",
    (0, 145): "50 51 52 53 54 55",
}
EXTRA = [
    (5, "4012", "Retreaded tractor tyres"),
    (6, "6815 69010010 69041000 69051000", "Fly ash and other listed bricks, blocks and tiles, when no input tax credit is taken"),
    (12, "6815 69010010 69041000 69051000", "Fly ash and other listed bricks, blocks and tiles"),
]


def read(path):
    out, cur, last, e = [], None, 0, None
    for s in open(path, encoding="utf-8").read().replace("\f", "\n").split("\n"):
        s = s.rstrip()
        hit = [r for p, r in SECTIONS if re.match(r"^\s*" + p, s)]
        if hit or re.match(r"^2\. Exempted Goods", s):
            cur, e, last = (hit[0] if hit else 0), None, 0
            continue
        if re.search(r"^\s*(LIST|List|ANNEXURE|Annexure)[ -]*[0-9I]|^3\. CGST Rates", s) or re.search(
            r"^\s*Explanation\.?\s*[—–-]+ ?For the purposes of this (notification|Schedule)", s
        ):
            if not (cur == 0 and s.lstrip().startswith("Expl")):
                cur = e = None
            continue
        if cur is None or not s.strip() or re.match(r"^\s*\d{1,3}\s*$", s):
            continue
        m = re.match(r"^\s{0,12}(\d{1,3})\.\s+(\S.*)$", s)
        if m and int(m[1]) == last + 1:
            last, rest = int(m[1]), m[2]
            off = s.index(rest, s.index(".") + 1)
            mm = re.match(
                r"^((?:%s|Any Chapter|Any|Chapter|or|to|and|[,/&\s\[\]().-])+?)(?:\s{2,}|(?<=[\d,]) (?=[A-Z\[]))(\S.*)$" % CODE, rest
            )
            code, desc = (mm[1], mm[2]) if mm else ("?", rest)
            col = off + rest.index(desc, len(code)) if mm else off
            e = {"rate": cur, "n": last, "code": code, "desc": desc, "col": col}
            out.append(e)
            continue
        if e is None:
            continue
        t, ind = s.strip(), len(s) - len(s.lstrip())
        mm = re.match(r"^((?:%s|or|[,\s])+?)(?:\s{2,}(\S.*))?$" % CODE, t)  # only codes in the left column
        if ind < e["col"] - 2 and mm and re.search(r"\d{4}", mm[1]):
            e["code"] += " " + mm[1]
            e["desc"] += " " + (mm[2] or "")
            continue
        mm = re.match(r"^((?:%s|Chapter|or|to|and|[,/&\s\[\]().-])+?)(?:(?:\s{1,})([^\d\s,].*|\d.*))?$" % CODE, t)
        if ind < e["col"] - 2 and mm and re.search(r"\d", mm[1] or ""):
            e["code"] += " " + mm[1]
            e["desc"] += " " + (mm[2] or "")
        elif not re.match(r"^(S\.|S |No\.|Chapter ?/|Heading|heading|Sub-|sub|Tariff|item|ing/|\(1\))", t):
            e["desc"] += " " + t
    return out


def codes(e):
    """'5004 to 5006' -> 5004-5006, '0101 21 00, 0101 29' -> 01012100 010129"""
    k = (e["rate"], e["n"])
    if k in FIX:
        return FIX[k]
    if "Any" in e["code"] or "?" in e["code"] or "[" in e["code"] or "]" in e["code"]:
        return None
    t = re.sub(r"(\d{4}) to (\d{4})", r"\1-\2", e["code"])
    parts = [p for p in re.split(r"\s*(?:,|/|\bor\b|\band\b|&)\s*", t) if p.strip()]
    got = []
    for p in parts:
        p = re.sub(r"\s+", "", p)
        if not re.fullmatch(r"\d{2}|\d{4}|\d{6}|\d{8}|\d{4}-\d{4}", p):
            return None
        got.append(p)
    return " ".join(got)


def short(d, n=170):
    d = re.sub(r"\s+", " ", d)
    d = re.sub(r"\s*(2\.5%|9%|20%|1\.5%|0\.125%|0\.75%|14%|\bNil\b)", "", d, count=1).strip()
    d = d.replace("―", "“").replace("‖", "”")
    d = re.sub(r"(\w)- (\w)", r"\1-\2", d)
    d = re.sub(r"^\[?\(?(other than|Except|except) (?=[A-Z])", "", d)  # words that belong to the code column
    if len(d) <= n:
        return d.rstrip(" ;,.")
    return d[:n].rsplit(" ", 1)[0].rstrip(" ;,.(") + " …"


def main():
    E = read(sys.argv[1])
    last = {}
    for e in E:
        last[e["rate"]] = e["n"]
    assert last == EXPECT, f"serial numbers do not match the notification: {last}"
    rows, bad = [], []
    for e in E:
        c = codes(e)
        if c is None:
            bad.append((e["rate"], e["n"], e["code"], e["desc"][:60]))
        elif c and e["rate"] != 28 and not all(any(x.startswith(s) for s in SKIP) for x in c.split()):
            rows.append([e["rate"], c, short(e["desc"])])
    assert not bad, "please add these to FIX:\n" + "\n".join(map(str, bad))
    rows += [[r, c, d] for r, c, d in EXTRA]
    if len(sys.argv) > 2:  # cross-check: same serial number, same headings in the gazette
        G = {(g["rate"], g["n"]): g for g in read(sys.argv[2])}
        same = diff = 0
        head = lambda t: set(re.findall(r"(?<!\d)\d{4}", re.sub(r"(\d{2}) (?=\d{2}\b)", r"\1", t)))
        for e in E:
            g = G.get((e["rate"], e["n"]))
            if not g:
                continue
            a, b = {x[:4] for x in re.findall(r"\d{4}", e["code"])}, {x[:4] for x in re.findall(r"\d{4}", g["code"])}
            if a == b or re.findall(r"\d+", e["code"]) == re.findall(r"\d+", g["code"]):
                same += 1
            else:
                diff += 1
                print("  differs", e["rate"], e["n"], repr(e["code"][:50]), "|", repr(g["code"][:50]))
        print(f"gazette cross-check: {len(G)} entries, {same} same codes, {diff} to look at")
    js = (
        "/* GST rates on goods, from the official CBIC list. Made by build/gst_rates.py: do not edit by hand.\n"
        "   Each row: [total GST %, HSN codes (! = except), what it covers]. */\n"
        "(function (root) {\n  var R = " + json.dumps({"asOf": AS_OF, "from": "2025-09-22", "skip": SKIP, "rows": rows}, ensure_ascii=False, separators=(",", ":"))
        + ";\n  if (typeof module !== 'undefined' && module.exports) module.exports = R;\n  else root.GSTRates = R;\n})(typeof self !== 'undefined' ? self : this);\n"
    )
    open(OUT, "w", encoding="utf-8").write(js)
    print(f"{len(rows)} entries written, {len(js)//1024} KB")


if __name__ == "__main__":
    main()
