#!/usr/bin/env python3
"""AIGA/DOT symbol signs from Wikimedia Commons (kept separate from import_sources.py).
Usage: uv run python scripts/import_sources_extra.py   (idempotent; cache in sources/.cache/aiga; resumable)
Public-domain/CC0 SVG files only. Polite: descriptive UA, slow pacing, backoff on 429."""
import json, re, shutil, time, urllib.error, urllib.parse, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "sources"
CACHE = SRC / ".cache" / "aiga"
UA = "glyph-composer-icon-import/0.1 (open-source icon import script)"


def log(*a): print(*a, flush=True)


def http_get(url, tries=8):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    last = None
    for i in range(tries):
        try:
            return urllib.request.urlopen(req, timeout=60).read()
        except urllib.error.HTTPError as e:
            last = e
            time.sleep(min(120, int(e.headers.get("Retry-After") or 0) or 20 * (i + 1)) if e.code == 429 else 2 * (i + 1))
        except Exception as e:
            last = e; time.sleep(2 * (i + 1))
    raise last


def slug(s): return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")
def human(s): return re.sub(r"[-_]+", " ", s).strip().capitalize()


def main():
    CACHE.mkdir(parents=True, exist_ok=True)
    listing = CACHE / "listing.json"
    if not listing.exists():
        q = {"action": "query", "generator": "categorymembers", "gcmtitle": "Category:AIGA_symbol_signs",
             "gcmtype": "file", "gcmlimit": "200", "prop": "imageinfo", "iiprop": "url|mime|extmetadata",
             "format": "json", "formatversion": "2"}
        listing.write_bytes(http_get("https://commons.wikimedia.org/w/api.php?" + urllib.parse.urlencode(q)))
    pages = json.load(open(listing))["query"]["pages"]
    d = SRC / "aiga"
    if (d / "svg").exists(): shutil.rmtree(d / "svg")
    (d / "svg").mkdir(parents=True)
    used, lines = set(), []
    for pg in sorted(pages, key=lambda x: x["title"].lower()):
        ii = pg["imageinfo"][0]; title = pg["title"][5:]
        if ii["mime"] != "image/svg+xml" or re.search(r"mirror|trans\b|reduced|\d\.svg$", title, re.I): continue
        lic = ii["extmetadata"].get("LicenseShortName", {}).get("value", "")
        if lic not in ("Public domain", "CC0"): continue
        stem = re.sub(r"\.svg$", "", title, flags=re.I)
        stem = re.sub(r"^(aiga|\d+)[ _]+", "", stem, flags=re.I)
        stem = re.sub(r"[ _]*aiga[ _]*(symbol)?", " ", stem, flags=re.I).strip()
        sid = slug(stem); n = 2
        while not sid or sid in used: sid = f"{slug(stem)}-{n}"; n += 1
        f = CACHE / f"{sid}.svg"
        if not f.exists():
            try: f.write_bytes(http_get(ii["url"])); time.sleep(4)
            except Exception as e: log(f"skipped {title}: {e}"); continue
        used.add(sid)
        shutil.copy(f, d / "svg" / f"{sid}.svg")
        kw = sorted({stem.lower(), *re.split(r"[\s_-]+", stem.lower()), "sign", "aiga", "dot"} - {""})
        lines.append(json.dumps({"id": sid, "name": human(stem), "keywords": kw, "category": "AIGA/DOT symbol signs",
                                 "file": f"svg/{sid}.svg", "license": "Public domain" if lic != "CC0" else "CC0-1.0",
                                 "author": "AIGA / U.S. DOT"}, ensure_ascii=False))
    (d / "index.jsonl").write_text("\n".join(lines) + "\n", encoding="utf-8")
    log(f"aiga: {len(lines)} glyphs")
    p = ROOT / "data/sources.json"
    cur = json.loads(p.read_text(encoding="utf-8"))
    if not any(s["id"] == "aiga" for s in cur):
        cur.append({"id": "aiga", "label": "AIGA/DOT symbol signs", "url": "../sources/aiga/index.jsonl", "license": "Public domain"})
        p.write_text("[\n" + ",\n".join(" " + json.dumps(s, ensure_ascii=False) for s in cur) + "\n]\n", encoding="utf-8")


if __name__ == "__main__":
    main()
