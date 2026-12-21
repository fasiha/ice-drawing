#!/usr/bin/env python3
"""Pack the glyph SVGs into JSON shards so the glyph browser fetches a few files instead of hundreds.

Writes bundles/<source>-<n>.json ({"sources/mdi/svg/abacus.svg": "<svg…>", …}) and data/bundles.json
(per source: its shard URLs, and a string with one character per record of
its index file, in file order: chr(0x100 + n) if the record's SVG is in shard n, "-" if in none). Both are generated, gitignored, and built at deploy time by
.github/workflows/pages.yml. Without them the app fetches each SVG on its own, as before.

Shards follow the browser's tree order and break at section boundaries, so any view of a set, category or
subcategory is a contiguous run of shards.

Usage: python3 scripts/bundle_svgs.py [--clean | --pages]
  --pages: leave out gitignored sources (e.g. Noun Project), as a Pages deploy doesn't have them
"""
import json, shutil, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "bundles"
MAX_GLYPHS, MAX_BYTES, MIN_GLYPHS = 400, 400_000, 150  # per shard, before gzip


def records(path):
    text = path.read_text(encoding="utf-8")
    if text.lstrip().startswith("["): return json.loads(text)
    return [json.loads(l) for l in text.splitlines() if l.strip()]


def main():
    shutil.rmtree(OUT, ignore_errors=True)
    manifest_path = ROOT / "data/bundles.json"
    if "--clean" in sys.argv:
        manifest_path.unlink(missing_ok=True); return
    OUT.mkdir()
    sources = json.loads((ROOT / "data/sources.json").read_text(encoding="utf-8"))
    manifest = {}
    for src in sources:
        url = (ROOT / "data" / src["url"]).resolve()
        if not url.exists(): continue  # local-only sources, e.g. Noun Project
        if "--pages" in sys.argv and subprocess.run(["git", "check-ignore", "-q", str(url)], cwd=ROOT).returncode == 0: continue
        recs = records(url)
        # Browser-tree order (js/browser.js treeRank): categories by first appearance, then subcategories within
        # each by first appearance, then file order. A shard ends at a section boundary once it has MIN_GLYPHS.
        sect = [(r.get("category") or "", r.get("subcategory") or r.get("collection") or "") for r in recs]
        cats, subs = {}, {}
        for c, sb in sect:
            cats.setdefault(c, len(cats)); subs.setdefault((c, sb), len(subs))
        rank = lambda i: (cats[sect[i][0]], subs[sect[i]], i)
        which = ["-"] * len(recs)  # shard number + 0x100, as a character, of each record, in file order; "-" = none
        urls, shard, idx, size = [], {}, [], 0
        def flush():
            nonlocal shard, idx, size
            if not shard: return
            name = f"bundles/{src['id']}-{len(urls)}.json"
            (ROOT / name).write_text(json.dumps(shard, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
            for i in idx: which[i] = chr(0x100 + len(urls))
            urls.append(name); shard, idx, size = {}, [], 0
        prev = None
        for i in sorted(range(len(recs)), key=rank):
            f = recs[i].get("svg") or recs[i].get("file")
            p = (url.parent / f).resolve() if f else None
            if not p or not p.exists(): continue
            key = p.relative_to(ROOT).as_posix()
            if key in shard: idx.append(i); continue
            svg = p.read_text(encoding="utf-8")
            if len(shard) >= MAX_GLYPHS or size + len(svg) > MAX_BYTES or (sect[i] != prev and len(shard) >= MIN_GLYPHS): flush()
            prev = sect[i]
            shard[key] = svg; idx.append(i); size += len(svg)
        flush()
        if urls: manifest[src["id"]] = {"urls": urls, "of": "".join(which)}
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{sum(len(m['urls']) for m in manifest.values())} shards")


if __name__ == "__main__":
    main()
