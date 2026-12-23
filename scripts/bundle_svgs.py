#!/usr/bin/env python3
"""Pack the glyph SVGs into JSON shards so the glyph browser fetches a few files instead of hundreds.

Run it before every commit:  python3 scripts/bundle_svgs.py
It takes a few seconds and always rewrites everything; unchanged glyphs give identical files, so git only
sees real changes.

Writes bundles/<source>-<n>.json ({"sources/mdi/svg/abacus.svg": "<svg…>", …}) and data/bundles.json. Both are
committed, so any static host serves them with no build step. data/bundles.json holds, per source: its shard
URLs; "of", one character per record of its index file in file order, chr(0x100 + n) if the record's SVG is in
shard n, "-" if in none; and "len", the index file's length in UTF-16 units. The app ignores a source's shards
when "len" doesn't match the index it loaded (a stale bundle), and anything not in a shard loads file by file.

data/bundles.json also has "files": {path: [first 16 hex digits of its SHA-256, size in bytes]} for every index
file and shard. The site ignores it; the Obsidian plugin uses it to download only what changed.

Gitignored files (e.g. sources/nounproject) are never bundled, so they can't reach the repository; locally
they load file by file.

Shards follow the browser's tree order and break at section boundaries, so any view of a set, category or
subcategory is a contiguous run of shards.
"""
import hashlib, json, shutil, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MAX_GLYPHS, MAX_BYTES, MIN_GLYPHS = 400, 400_000, 150  # per shard, before gzip


def stamp(path):
    b = path.read_bytes()
    return [hashlib.sha256(b).hexdigest()[:16], len(b)]


def records(text):
    if text.lstrip().startswith("["): return json.loads(text)
    return [json.loads(l) for l in text.splitlines() if l.strip()]


_ignored = None
def ignored(paths):
    """The subset of paths (relative to ROOT) that git ignores."""
    global _ignored
    if _ignored is None:  # every ignored file or folder ("x/"), listed once by git
        r = subprocess.run(["git", "ls-files", "--others", "--ignored", "--exclude-standard", "--directory", "-z"],
                           cwd=ROOT, capture_output=True, text=True, check=True)
        _ignored = tuple(filter(None, r.stdout.split("\0")))
    return {p for p in paths if any(p == i or (i.endswith("/") and p.startswith(i)) for i in _ignored)}


def build(out):
    """Write bundles/ and data/bundles.json under the directory `out` (the repository)."""
    (out / "bundles").mkdir(parents=True)
    (out / "data").mkdir(exist_ok=True)
    sources = json.loads((ROOT / "data/sources.json").read_text(encoding="utf-8"))
    manifest, files = {}, {}
    for src in sources:
        url = (ROOT / "data" / src["url"]).resolve()
        rel_url = url.relative_to(ROOT).as_posix()
        if not url.exists() or ignored([rel_url]): continue  # local-only sources, e.g. Noun Project
        files[rel_url] = stamp(url)
        text = url.read_bytes().decode("utf-8-sig")  # as a browser sees it: newlines kept, BOM dropped
        recs = records(text)
        # Browser-tree order (js/browser.js treeRank): categories by first appearance, then subcategories within
        # each by first appearance, then file order. A shard ends at a section boundary once it has MIN_GLYPHS.
        sect = [(r.get("category") or "", r.get("subcategory") or r.get("collection") or "") for r in recs]
        cats, subs = {}, {}
        for c, sb in sect:
            cats.setdefault(c, len(cats)); subs.setdefault((c, sb), len(subs))
        order = sorted(range(len(recs)), key=lambda i: (cats[sect[i][0]], subs[sect[i]], i))
        paths = {}
        for i in order:
            f = recs[i].get("svg") or recs[i].get("file")
            p = (url.parent / f).resolve() if f else None
            if p and p.is_file() and p.is_relative_to(ROOT): paths[i] = p.relative_to(ROOT).as_posix()
        skip = ignored(sorted(set(paths.values())))  # e.g. Noun Project artwork referenced from custom.json

        which = ["-"] * len(recs)
        urls, shard, idx, size, prev = [], {}, [], 0, None
        def flush():
            nonlocal shard, idx, size
            if not shard: return
            name = f"bundles/{src['id']}-{len(urls)}.json"
            (out / name).write_text(json.dumps(shard, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
            for i in idx: which[i] = chr(0x100 + len(urls))
            files[name] = stamp(out / name)
            urls.append(name); shard, idx, size = {}, [], 0
        for i in order:
            key = paths.get(i)
            if not key or key in skip: continue
            if key in shard: idx.append(i); continue
            svg = (ROOT / key).read_text(encoding="utf-8")
            if len(shard) >= MAX_GLYPHS or size + len(svg) > MAX_BYTES or (sect[i] != prev and len(shard) >= MIN_GLYPHS): flush()
            prev = sect[i]
            shard[key] = svg; idx.append(i); size += len(svg)
        flush()
        if urls:
            manifest[src["id"]] = {"len": len(text.encode("utf-16-le")) // 2, "urls": urls, "of": "".join(which)}
    count = sum(len(m["urls"]) for m in manifest.values())
    (out / "data/bundles.json").write_text(json.dumps({**manifest, "files": files}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    return count


def main():
    shutil.rmtree(ROOT / "bundles", ignore_errors=True)
    print(f"wrote {build(ROOT)} shards to bundles/ and data/bundles.json")


if __name__ == "__main__":
    main()
