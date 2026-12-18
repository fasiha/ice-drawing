#!/usr/bin/env python3
"""Build sources/unicode-emoji and sources/unicode-symbols from Unicode/CLDR data. Idempotent; downloads cached."""
import json, re, sys, urllib.request, unicodedata
from pathlib import Path
from collections import Counter

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / "sources/.cache/unicode"
URLS = {
 "emoji-test.txt": "https://unicode.org/Public/emoji/latest/emoji-test.txt",
 "UnicodeData.txt": "https://www.unicode.org/Public/UCD/latest/ucd/UnicodeData.txt",
 "Blocks.txt": "https://www.unicode.org/Public/UCD/latest/ucd/Blocks.txt",
 "annotations.json": "https://raw.githubusercontent.com/unicode-org/cldr-json/main/cldr-json/cldr-annotations-full/annotations/en/annotations.json",
 "annotationsDerived.json": "https://raw.githubusercontent.com/unicode-org/cldr-json/main/cldr-json/cldr-annotations-derived-full/annotationsDerived/en/annotations.json",
}
def get(name):
    p = CACHE / name
    if not p.exists():
        CACHE.mkdir(parents=True, exist_ok=True)
        req = urllib.request.Request(URLS[name], headers={"User-Agent": "glyph-importer"})
        p.write_bytes(urllib.request.urlopen(req, timeout=120).read())
    return p.read_text(encoding="utf-8")

def kebab(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")

# CLDR annotations
ann = {}
for n in ("annotations.json", "annotationsDerived.json"):
    d = json.loads(get(n))
    d = d.get("annotations") or d["annotationsDerived"]; d = d.get("annotations") or d.get("annotationsDerived") or d
    for ch, v in d.items():
        ann.setdefault(ch, [])
        ann[ch] += v.get("default", [])
def keywords(ch):
    ks = ann.get(ch) or ann.get(ch.replace("\ufe0f", "")) or ann.get(ch + "\ufe0f") or []
    out, seen = [], set()
    for k in ks:
        k = k.lower()
        if k not in seen: seen.add(k); out.append(k)
    return out

def ucode(ch): return " ".join("U+%04X" % ord(c) for c in ch) + " " + ch
def write(path, recs):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in recs), encoding="utf-8")
def uniq(base, used, suffix):
    i = base or suffix.lower()
    if i in used: i = f"{i}-{suffix.lower()}"
    n = 2
    while i in used: i = f"{base}-{suffix.lower()}-{n}"; n += 1
    used.add(i); return i

# ---- emoji
emoji, group, sub, used = [], "", "", set()
single = set()   # codepoints that are emoji by themselves
for line in get("emoji-test.txt").splitlines():
    if line.startswith("# group:"): group = line.split(":", 1)[1].strip(); continue
    if line.startswith("# subgroup:"): sub = line.split(":", 1)[1].strip(); continue
    m = re.match(r"([0-9A-F ]+?)\s*;\s*(\S+)\s*#\s*(\S+)\s+E[\d.]+\s+(.*)", line)
    if not m: continue
    cps = [int(x, 16) for x in m.group(1).split()]
    status, ch, name = m.group(2), m.group(3), m.group(4).strip()
    if any(0x1F3FB <= c <= 0x1F3FF for c in cps) or group == "Component": continue
    stripped = [c for c in cps if c != 0xFE0F]
    if len(stripped) == 1: single.add(stripped[0])
    if status != "fully-qualified": continue
    emoji.append({"id": uniq(kebab(name), used, "%X" % cps[0]), "name": name, "char": ch,
                  "unicode": ucode(ch), "category": group, "subcategory": sub, "keywords": keywords(ch)})
write(ROOT / "sources/unicode-emoji/index.jsonl", emoji)

# ---- symbols
blocks = []
for line in get("Blocks.txt").splitlines():
    m = re.match(r"([0-9A-F]+)\.\.([0-9A-F]+); (.*)", line)
    if m: blocks.append((int(m[1], 16), int(m[2], 16), m[3].strip()))
def block_of(c):
    for a, b, n in blocks:
        if a <= c <= b: return n

BLOCKCAT = {
 "Arrows": "Arrows", "Supplemental Arrows-A": "Arrows", "Supplemental Arrows-B": "Arrows", "Supplemental Arrows-C": "Arrows",
 "Mathematical Operators": "Math Symbols", "Supplemental Mathematical Operators": "Math Symbols",
 "Miscellaneous Mathematical Symbols-A": "Math Symbols", "Miscellaneous Mathematical Symbols-B": "Math Symbols",
 "General Punctuation": "Punctuation", "Supplemental Punctuation": "Punctuation", "CJK Symbols and Punctuation": "Punctuation",
 "Vertical Forms": "Punctuation", "CJK Compatibility Forms": "Punctuation", "Small Form Variants": "Punctuation",
 "Halfwidth and Fullwidth Forms": "Full-width Forms", "Currency Symbols": "Currency",
 "Dingbats": "Dingbats", "Ornamental Dingbats": "Dingbats",
 "Miscellaneous Symbols": "Pictographs", "Miscellaneous Symbols and Pictographs": "Pictographs",
 "Transport and Map Symbols": "Pictographs", "Supplemental Symbols and Pictographs": "Pictographs",
 "Symbols and Pictographs Extended-A": "Pictographs", "Symbols for Legacy Computing": "Pictographs",
 "Alchemical Symbols": "Pictographs", "Chess Symbols": "Pictographs", "Playing Cards": "Pictographs",
 "Mahjong Tiles": "Pictographs", "Domino Tiles": "Pictographs",
 "Miscellaneous Technical": "Technical", "Control Pictures": "Technical", "Optical Character Recognition": "Technical",
 "Geometric Shapes": "Geometric Shapes", "Geometric Shapes Extended": "Geometric Shapes", "Block Elements": "Geometric Shapes",
 "Box Drawing": "Geometric Shapes", "Letterlike Symbols": "Letterlike", "Number Forms": "Letterlike",
 "Enclosed Alphanumerics": "Enclosed", "Enclosed Alphanumeric Supplement": "Enclosed",
 "Enclosed CJK Letters and Months": "Enclosed", "Braille Patterns": "Braille",
}
GEOM = re.compile(r"SQUARE|CIRCLE|DIAMOND|PENTAGON|HEXAGON|LOZENGE|TRIANGLE|OCTAGON")
def categorize(c, name, gc, blk):
    cat = BLOCKCAT.get(blk)
    if blk == "Halfwidth and Fullwidth Forms":
        return "Full-width Forms" if (0xFF01 <= c <= 0xFF60 or 0xFFE0 <= c <= 0xFFE6) else None
    if blk in ("Dingbats", "Miscellaneous Symbols and Arrows") and "ARROW" in name: return "Arrows"
    if blk == "Miscellaneous Symbols and Arrows":
        return "Geometric Shapes" if GEOM.search(name) else "Pictographs"
    if cat is None and gc == "Sc": return "Currency"
    return cat
BLOCKCAT["Miscellaneous Symbols and Arrows"] = "Pictographs"

def titleish(n):
    out = []
    for w in n.lower().split():
        out.append(w if w in ("and", "of", "with", "on", "in", "to", "the", "for", "or") and out else w.capitalize())
    return " ".join(out)

symbols, used = [], set()
for line in get("UnicodeData.txt").splitlines():
    f = line.split(";")
    c, name, gc = int(f[0], 16), f[1], f[2]
    if name.startswith("<") or gc[0] in "CZ" or gc in ("Mn", "Me"): continue
    if c in single: continue
    blk = block_of(c)
    cat = categorize(c, name, gc, blk)
    if not cat: continue
    ch = chr(c)
    kws = keywords(ch) or [w for w in name.lower().split() if w not in ("of", "the", "with", "and")]
    symbols.append({"id": uniq(kebab(name), used, "%04X" % c), "name": titleish(name), "char": ch,
                    "unicode": ucode(ch), "category": cat, "subcategory": blk, "keywords": kws})
write(ROOT / "sources/unicode-symbols/index.jsonl", symbols)

for label, recs in (("emoji", emoji), ("symbols", symbols)):
    ids = [r["id"] for r in recs]
    assert len(ids) == len(set(ids))
    print(label, len(recs), dict(Counter(r["category"] for r in recs)))
