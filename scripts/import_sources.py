#!/usr/bin/env python3
"""Import open-licensed icon sets as composer sources.

Usage: uv run python scripts/import_sources.py [set ...]
Sets: mdi openmoji game-icons ph tabler healthicons aiga maki temaki fa7-solid iconoven uix-solid
(default: all)
Idempotent. Downloads go to sources/.cache/ (reused if present). Needs `npm` and network.
Writes sources/<set>/svg/*.svg + sources/<set>/index.jsonl, updates data/sources.json.
Does not touch sources/ATTRIBUTION.md: that file is maintained by hand.
"""
import json, re, urllib.error, shutil, subprocess, sys, tarfile, time, urllib.parse, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "sources"
CACHE = SRC / ".cache"
UA = "glyph-composer-icon-import/0.1 (open-source icon import script)"

SETS = {
 "mdi": dict(label="Material Design Icons", license="Apache-2.0"),
 "openmoji": dict(label="OpenMoji", license="CC BY-SA 4.0"),
 "game-icons": dict(label="Game-icons.net", license="CC BY 3.0"),
 "ph": dict(label="Phosphor Icons (regular, fill)", license="MIT"),
 "tabler": dict(label="Tabler Icons (outline, filled)", license="MIT"),
 "healthicons": dict(label="Health Icons", license="MIT"),
 "aiga": dict(label="AIGA/DOT symbol signs", license="Public domain"),
 "maki": dict(label="Maki (Mapbox)", license="CC0-1.0"),
 "temaki": dict(label="Temaki", license="CC0-1.0"),
 "fa7-solid": dict(label="Font Awesome 7 Free (solid)", license="CC BY 4.0"),
 "iconoven": dict(label="IconOven (rounded, sharp)", license="MIT"),
 "uix-solid": dict(label="UIX Icons (solid)", license="MIT"),
}
ICONIFY = {"game-icons": "game-icons", "ph": "ph", "tabler": "tabler", "healthicons": "healthicons",
           "maki": "maki", "temaki": "temaki", "fa7-solid": "fa7-solid",
           "iconoven": "iconoven", "uix-solid": "uix-solid"}


def log(*a): print(*a, flush=True)


def npm_pkg(pkg):
    """npm pack into cache (once), extract, return package dir."""
    CACHE.mkdir(parents=True, exist_ok=True)
    key = pkg.replace("@", "").replace("/", "-")
    out = CACHE / f"pkg-{key}"
    if not (out / "package").exists():
        tgz = next(iter(CACHE.glob(f"{key}-*.tgz")), None)
        if not tgz:
            name = subprocess.run(["npm", "pack", pkg, "--silent"], cwd=CACHE, check=True,
                                  capture_output=True, text=True).stdout.strip().splitlines()[-1]
            tgz = CACHE / name
        out.mkdir(exist_ok=True)
        with tarfile.open(tgz) as t:
            t.extractall(out, filter="data")
    return out / "package"


def slug(s):
    s = re.sub(r"[^a-z0-9]+", "-", s.lower().replace("&", " and ")).strip("-")
    return s


def words(*parts):
    out, seen = [], set()
    for p in parts:
        if not p: continue
        for w in ([p] if isinstance(p, str) else p):
            for t in re.split(r"[,;/]", w) if isinstance(w, str) else []:
                t = t.strip().lower()
                if not t: continue
                for x in {t, *re.split(r"[\s_-]+", t)}:
                    if x and x not in seen: seen.add(x); out.append(x)
    return out


def human(s): return re.sub(r"[-_]+", " ", s).strip().capitalize()


def write_set(sid, records, svgs):
    """records: list of dicts (without 'file'); svgs: id -> svg text."""
    d = SRC / sid
    if (d / "svg").exists(): shutil.rmtree(d / "svg")
    (d / "svg").mkdir(parents=True, exist_ok=True)
    ids = set()
    lines = []
    for r in records:
        assert r["id"] not in ids, (sid, r["id"])
        ids.add(r["id"])
        (d / "svg" / f"{r['id']}.svg").write_text(svgs[r["id"]], encoding="utf-8")
        r = {**r, "file": f"svg/{r['id']}.svg"}
        r = {k: v for k, v in r.items() if v not in ("", None, [])}
        lines.append(json.dumps(r, ensure_ascii=False))
    (d / "index.jsonl").write_text("\n".join(lines) + "\n", encoding="utf-8")
    log(f"{sid}: {len(records)} glyphs")


def uniq(base, used):
    i, s = 2, base
    while s in used: s = f"{base}-{i}"; i += 1
    used.add(s); return s


def iconify_svg(body, w, h):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" '
            f'viewBox="0 0 {w} {h}" width="{w}" height="{h}">{body}</svg>\n')


def iconify_load(sid):
    p = npm_pkg(f"@iconify-json/{ICONIFY[sid]}")
    j = json.load(open(p / "icons.json"))
    aliases = {}
    for a, v in j.get("aliases", {}).items():
        aliases.setdefault(v["parent"], []).append(a)
    meta = json.load(open(p / "metadata.json")) if (p / "metadata.json").exists() else {}
    return j, aliases, meta


def iconify_svg_of(j, v):
    return iconify_svg(v["body"], v.get("width", j.get("width", 24)), v.get("height", j.get("height", 24)))


# ---------------------------------------------------------------- sets
def imp_mdi():
    p = npm_pkg("@mdi/svg")
    meta = json.load(open(p / "meta.json"))
    recs, svgs = [], {}
    for m in meta:
        f = p / "svg" / f"{m['name']}.svg"
        if not f.exists(): continue
        tags = m.get("tags") or []
        recs.append(dict(id=m["name"], name=human(m["name"]),
                         keywords=words(m["name"], m.get("aliases"), tags),
                         category=tags[0] if tags else "Other", subcategory="",
                         license="Apache-2.0", author=m.get("author", "")))
        svgs[m["name"]] = f.read_text(encoding="utf-8").strip() + "\n"
    write_set("mdi", recs, svgs)


def only_dark(svg):
    """True if the art uses nothing but black/dark grey, so it should follow the text colour."""
    cols = re.findall(r'(?:fill|stroke)(?:="|:)\s*([^";]+)', svg)
    return {c.strip().lower() for c in cols} <= {"none", "#000", "#000000", "black", "#3f3f3f", "currentcolor"}


def imp_openmoji():
    p = npm_pkg("openmoji")
    data = json.load(open(p / "data" / "openmoji.json"))
    used, recs, svgs = set(), [], {}
    for e in data:
        hexc = e["hexcode"]
        fc, fb = p / "color/svg" / f"{hexc}.svg", p / "black/svg" / f"{hexc}.svg"
        ann = e["annotation"]
        base = slug(ann) or hexc.lower()
        base = uniq(base, used)
        used.add(base + "-black")
        kw = words(ann, e["tags"], e["openmoji_tags"])
        cp = hexc.split("-")
        uni = ""
        if e["group"] != "extras-openmoji" and e.get("unicode") != "?" and all(re.fullmatch(r"[0-9A-F]{4,6}", c) for c in cp):
            uni = " ".join(f"U+{c}" for c in cp) + " " + e["emoji"].replace("\ufe0f", "")
        common = dict(name=human(ann) if ann else hexc, keywords=kw, category=e["group"],
                      subcategory=e["subgroups"], unicode=uni, license="CC BY-SA 4.0",
                      author=e.get("openmoji_author") or "OpenMoji")
        if fc.exists():
            svgs[base] = fc.read_text(encoding="utf-8")
            recs.append(dict(id=base, **({} if only_dark(svgs[base]) else {"multicolor": True}), **common))
        if fb.exists():
            recs.append(dict(id=base + "-black", **{**common, "name": common["name"] + " (outline)"}))
            svgs[base + "-black"] = fb.read_text(encoding="utf-8")
    write_set("openmoji", recs, svgs)


def imp_game_icons():
    j, aliases, _ = iconify_load("game-icons")
    tree = CACHE / "game-icons-tree.json"
    if not tree.exists():
        req = urllib.request.Request("https://api.github.com/repos/game-icons/icons/git/trees/master?recursive=1",
                                     headers={"User-Agent": UA})
        tree.write_bytes(urllib.request.urlopen(req, timeout=60).read())
    authors = {}
    for t in json.load(open(tree))["tree"]:
        m = re.fullmatch(r"([^/]+)/([^/]+)\.svg", t["path"])
        if m: authors.setdefault(m[2], m[1])
    pretty = {"lorc": "Lorc", "delapouite": "Delapouite", "skoll": "Skoll", "john-colburn": "John Colburn",
              "felbrigg": "Felbrigg", "john-redman": "John Redman", "carl-olsen": "Carl Olsen",
              "sbed": "sbed", "willdabeast": "Willdabeast", "viscious-speed": "Viscious Speed",
              "lord-berandas": "Lord Berandas", "irongamer": "Irongamer", "darkzaitzev": "DarkZaitzev",
              "quoting": "Quoting", "guard13007": "Guard13007", "cathelineau": "Cathelineau",
              "delapouite ": "Delapouite", "zajkonur": "Zajkonur", "catsu": "Catsu", "starseeker": "Starseeker",
              "pepijn-poolman": "Pepijn Poolman", "faithtoken": "Faithtoken", "generalace135": "GeneralAce135",
              "caro-asercion": "Caro Asercion", "kier-heyl": "Kier Heyl", "andymeneely": "Andy Meneely",
              "aussiesim": "Aussiesim", "sparker": "Sparker", "spencerdub": "Spencer Dub", "lucasms": "Lucas Ms",
              "heavenly-dog": "HeavenlyDog", "xavier-chinnoran": "Xavier Chinnoran", "tulipi": "Tulipi"}
    recs, svgs = [], {}
    for n, v in j["icons"].items():
        a = authors.get(n, "")
        au = pretty.get(a, a.replace("-", " ").title()) if a else "game-icons.net contributors"
        recs.append(dict(id=n, name=human(n), keywords=words(n, aliases.get(n)), category="Game icons",
                         subcategory=au, license="CC BY 3.0", author=au))
        svgs[n] = iconify_svg_of(j, v)
    write_set("game-icons", recs, svgs)


def ph_meta():
    """Upstream @phosphor-icons/core: name -> (categories, tags). Iconify's build has neither."""
    d = npm_pkg("@phosphor-icons/core")
    js = "import(process.argv[1]).then(m=>console.log(JSON.stringify(m.icons)))"
    out = subprocess.run(["node", "-e", js, str(d / "dist/index.mjs")], check=True, capture_output=True, text=True).stdout
    meta = {}
    for i in json.loads(out):
        v = (i.get("categories") or [], [t for t in i.get("tags", []) if not t.startswith("*")])
        meta[i["name"]] = v
        if i.get("alias"): meta.setdefault(i["alias"]["name"], v)  # renamed icons keep their old name in Iconify
    return meta


def imp_ph():
    j, aliases, _ = iconify_load("ph")
    meta = ph_meta()
    recs, svgs = [], {}
    for n, v in j["icons"].items():
        if n.endswith("-fill"): style, base = "fill", n[:-5]
        elif re.search(r"-(thin|light|bold|duotone)$", n): continue
        else: style, base = "regular", n
        cats, tags = meta.get(base, ([], []))
        # one record per icon: first upstream category is the section; the rest become keywords
        recs.append(dict(id=n, name=human(base) + (" (fill)" if style == "fill" else ""),
                         keywords=words(base, aliases.get(n), aliases.get(base), tags, cats[1:]),
                         category=cats[0].title() if cats else "Other",
                         subcategory=style, license="MIT"))
        svgs[n] = iconify_svg_of(j, v)
    write_set("ph", recs, svgs)


def imp_tabler():
    j, aliases, _ = iconify_load("tabler")
    meta = json.load(open(npm_pkg("@tabler/icons") / "icons.json"))  # name -> {category, tags}
    recs, svgs = [], {}
    for n, v in j["icons"].items():
        filled = n.endswith("-filled")
        base = n[:-7] if filled else n
        m = meta.get(base, {})
        recs.append(dict(id=n, name=human(base) + (" (filled)" if filled else ""),
                         keywords=words(base, aliases.get(n), m.get("tags")), category=m.get("category") or "Other",
                         subcategory="filled" if filled else "outline", license="MIT"))
        svgs[n] = iconify_svg_of(j, v)
    write_set("tabler", recs, svgs)


# Uncategorized copies of pictures that upstream also has, categorized, under another name
HEALTHICONS_COPIES = {
    "donkey", "donkey-outline",                                  # animal-donkey
    "exercise-running-outline",                                  # running-outline
    "exercise-weights", "exercise-weights-outline",              # weights
    "medical-search-1", "medical-search-1-outline",              # lab-search
    "network-4g2x-outline",                                      # network-4g-outline
}


# Search terms for names that don't explain themselves
HEALTHICONS_KEYWORDS = {"imm": ["immunology", "immune"]}


def imp_healthicons():
    j, aliases, meta = iconify_load("healthicons")
    cat = {}
    for c, names in meta.get("categories", {}).items():
        for n in names: cat[n] = c
    recs, svgs = [], {}
    for n, v in j["icons"].items():
        if n.endswith("-24px"): continue
        # "x-negative" is a picture cut out of a black square. All are copies of another icon, some under a
        # different name (bandaged-negative is face-bandaged). The bare "negative" icon is not one of them.
        if n.endswith("-negative"): continue
        if n in HEALTHICONS_COPIES: continue
        outline = n.endswith("-outline")
        base = n[:-8] if outline else n
        # prefix numeric ids so they don't shadow other sources' bare ids
        recs.append(dict(id=n, name=human(base) + (" (outline)" if outline else ""),
                         keywords=words(base, aliases.get(n), HEALTHICONS_KEYWORDS.get(base)),
                         category=cat.get(n) or cat.get(base) or "Misc",
                         subcategory="outline" if outline else "filled", license="MIT"))
        svgs[n] = iconify_svg_of(j, v)
    recs.sort(key=lambda r: r["category"] == "Misc")  # the browser lists sections by first appearance
    write_set("healthicons", recs, svgs)


def imp_iconify_plain(sid, category, groups=None, license="CC0-1.0"):
    """groups: optional icon-name -> list of upstream groups; first becomes the category, rest keywords."""
    j, aliases, _ = iconify_load(sid)
    recs, svgs = [], {}
    for n, v in j["icons"].items():
        m = re.search(r"-(11|15)$", n)
        g = (groups or {}).get(n, [])
        recs.append(dict(id=n, name=human(re.sub(r"-(11|15)$", "", n)),
                         keywords=words(re.sub(r"-(11|15)$", "", n), aliases.get(n), g[1:]),
                         category=(g[0] if g[0][0].isupper() else g[0].title()) if g else category, subcategory=f"{m[1]}px" if m else "", license=license))
        svgs[n] = iconify_svg_of(j, v)
    write_set(sid, recs, svgs)


def fa_categories():
    """icon name or alias -> category labels, from Font Awesome's own metadata (Iconify's covers only half)."""
    d = npm_pkg("@fortawesome/fontawesome-free") / "metadata"
    cats, label = {}, []
    # categories.yml is flat: "  icons:", "    - name" lines, then "  label: X" closing each category
    for line in (d / "categories.yml").read_text(encoding="utf-8").splitlines():
        if line.startswith("    - "): label.append(line[6:].strip().strip("'\""))
        elif line.startswith("  label: "):
            for n in label: cats.setdefault(n, []).append(line[9:].strip().strip("'\""))
            label = []
    for n, v in json.load(open(d / "icon-families.json")).items():
        for a in v.get("aliases", {}).get("names", []):
            if n in cats: cats.setdefault(a, cats[n])
    for n in [*"0123456789", *"abcdefghijklmnopqrstuvwxyz"]:
        cats.setdefault(n, ["Alphanumeric"])
    return cats


def http_get(url, tries=6):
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


sys.path.insert(0, str(Path(__file__).resolve().parent))
from aiga_mask import mask_svg, skip


def imp_aiga():
    cdir = CACHE / "aiga"; cdir.mkdir(parents=True, exist_ok=True)
    listing = cdir / "listing.json"
    if not listing.exists():
        q = {"action": "query", "generator": "categorymembers", "gcmtitle": "Category:AIGA_symbol_signs",
             "gcmtype": "file", "gcmlimit": "200", "prop": "imageinfo", "iiprop": "url|mime|extmetadata",
             "format": "json", "formatversion": "2"}
        listing.write_bytes(http_get("https://commons.wikimedia.org/w/api.php?" + urllib.parse.urlencode(q)))
    pages = json.load(open(listing))["query"]["pages"]
    recs, svgs, used = [], {}, set()
    for pg in sorted(pages, key=lambda x: x["title"].lower()):
        ii = pg["imageinfo"][0]
        title = pg["title"][5:]
        if ii["mime"] != "image/svg+xml": continue
        if re.search(r"mirror|trans\b|reduced|\d\.svg$", title, re.I): continue
        lic = ii["extmetadata"].get("LicenseShortName", {}).get("value", "")
        if lic not in ("Public domain", "CC0"): continue
        stem = re.sub(r"\.svg$", "", title, flags=re.I)
        stem = re.sub(r"^(aiga|\d+)[ _]+", "", stem, flags=re.I)
        stem = re.sub(r"[ _]*aiga[ _]*(symbol)?", " ", stem, flags=re.I).strip()
        nm = re.sub(r"(?<=[a-z])(?=(sq|and|arrow|flights|transportation|shop|room|exchange|information|purchase|disposal|lockers|rental|shop|fountain|extinguisher)\b)", " ", stem)
        sid = uniq(slug(stem), used)
        if skip(sid): used.discard(sid); continue
        f = cdir / f"{sid}.svg"
        if not f.exists():
            try:
                f.write_bytes(http_get(ii["url"], tries=int(__import__("os").environ.get("AIGA_TRIES", 6)))); time.sleep(2)
            except Exception as e:
                log(f"aiga: skipped {title}: {e}"); used.discard(sid); continue
        recs.append(dict(id=sid, name=human(stem), keywords=words(stem), category="AIGA/DOT symbol signs",
                         subcategory="", license="Public domain" if lic != "CC0" else "CC0-1.0",
                         author="AIGA / U.S. DOT"))
        svgs[sid] = mask_svg(f.read_text(encoding="utf-8"))
    write_set("aiga", recs, svgs)


def category(c):
    return {"ai": "AI", "home-iot": "Home IoT"}.get(c) or c.replace("-", " ").capitalize()


def imp_iconoven():
    """Categories and tags come from @iconoven/icons, read as text (its code is not run). Iconify still lists
    names that upstream has renamed; one drawn identically to its new name becomes a keyword of that icon."""
    j, _, _ = iconify_load("iconoven")
    d = npm_pkg("@iconoven/icons")
    js = "".join(f.read_text(encoding="utf-8") for f in sorted(d.glob("dist/**/*.js")))
    # tags are JavaScript string literals (with escapes JSON rejects), so take the quoted words
    meta = {n: (c, re.findall(r'"([^"\\]*)"', t)) for n, c, t in
            re.findall(r'"name": "([a-z0-9-]+)", "category": "([^"]+)", "tags": (\[[^\]]*\])', js)}
    pascal = lambda n: "".join(w[:1].upper() + w[1:] for w in n.split("-"))
    by_pascal = {pascal(n): n for n in meta}
    renamed = json.load(open(d / "RENAMED.json"))["renamed"]
    icons = j["icons"]
    body = lambda n: icons.get(n, {}).get("body")
    bases = [n for n in icons if not n.endswith("-sharp")]
    target, old_names = {}, {}
    for n in bases:
        t = None if n in meta else by_pascal.get(renamed.get(pascal(n)))
        if not t: continue
        target[n] = t
        if t in icons and body(n) == body(t) and body(n + "-sharp") == body(t + "-sharp"):
            old_names.setdefault(t, []).append(n)
    dropped = {n for ns in old_names.values() for n in ns}
    recs, svgs = [], {}
    for base in bases:
        if base in dropped: continue
        cat, tags = meta.get(base) or meta.get(target.get(base), ("other", []))
        for n, style in ((base, "rounded"), (base + "-sharp", "sharp")):
            if n not in icons: continue
            recs.append(dict(id=n, name=human(base) + (" (sharp)" if style == "sharp" else ""),
                             keywords=words(base, tags, old_names.get(base)), category=category(cat),
                             subcategory=style, license="MIT"))
            svgs[n] = iconify_svg_of(j, icons[n])
    log(f"iconoven: {len(dropped)} renamed duplicates (per style) folded into keywords")
    write_set("iconoven", recs, svgs)


def imp_uix_solid():
    j, aliases, _ = iconify_load("uix-solid")
    f = CACHE / "uix-icons-v0.2.0.json"
    if not f.exists():
        f.write_bytes(http_get("https://raw.githubusercontent.com/mdrakibshekh/uix-icons/v0.2.0/icons.json"))
    meta = {m["name"]: m for m in json.load(open(f))}
    recs, svgs = [], {}
    for n, v in j["icons"].items():
        m = meta.get(n, {})
        recs.append(dict(id=n, name=human(n),
                         keywords=words(n, aliases.get(n), m.get("tags"), m.get("synonyms")),
                         category=category(m.get("category") or "other"), subcategory="", license="MIT"))
        svgs[n] = iconify_svg_of(j, v)
    write_set("uix-solid", recs, svgs)


IMPORTERS = {
    "iconoven": imp_iconoven, "uix-solid": imp_uix_solid,
    "mdi": imp_mdi, "openmoji": imp_openmoji, "game-icons": imp_game_icons, "ph": imp_ph,
    "tabler": imp_tabler, "healthicons": imp_healthicons, "aiga": imp_aiga,
    "maki": lambda: imp_iconify_plain("maki", "Map symbols"),
    "fa7-solid": lambda: imp_iconify_plain("fa7-solid", "Other", fa_categories(), license="CC BY 4.0"),
    "temaki": lambda: imp_iconify_plain("temaki", "Other", {
        k.replace("_", "-"): v["groups"]
        for k, v in json.load(open(npm_pkg("@rapideditor/temaki") / "data/icons.json")).items()}),
}


def update_sources_json():
    p = ROOT / "data/sources.json"
    text = p.read_text(encoding="utf-8")
    cur = json.loads(text)
    have = {s["id"] for s in cur}
    for sid, m in SETS.items():
        if sid in have or not (SRC / sid / "index.jsonl").exists(): continue
        cur.append({"id": sid, "label": m["label"], "url": f"../sources/{sid}/index.jsonl", "license": m["license"]})
    p.write_text("[\n" + ",\n".join(" " + json.dumps(s, ensure_ascii=False) for s in cur) + "\n]\n", encoding="utf-8")


def main():
    want = sys.argv[1:] or list(IMPORTERS)
    for w in want:
        if w not in IMPORTERS: sys.exit(f"unknown set {w}; choose from {list(IMPORTERS)}")
    for w in want:
        IMPORTERS[w]()
    update_sources_json()


if __name__ == "__main__":
    main()
