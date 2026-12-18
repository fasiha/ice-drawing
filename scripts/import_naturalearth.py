#!/usr/bin/env python3
"""Country outlines from Natural Earth (public domain) as a composer source `countries`.

Usage: python3 scripts/import_naturalearth.py
Needs network once (cached in sources/.cache/ne50.geojson). Pure stdlib.
Writes sources/naturalearth/svg/<id>.svg + index.jsonl, adds the source to data/sources.json.

One single-colour SVG per country (drawn as a CSS mask, so colour modifiers work). Projection: equirectangular
with x scaled by cos(mid-latitude), so shapes are recognisable but areas are not comparable. Overseas pieces far
from the main landmass (French Guiana, Hawaii, ...) are dropped so each outline is the country as a map shape,
see FAR. Antimeridian countries (Russia, Fiji) are unwrapped; Antarctica uses a south-polar projection. Natural Earth's default is de facto borders:
Taiwan is its own feature; Kosovo, Somaliland, N. Cyprus are included. Use `{country-<slug>}`, e.g. `{country-taiwan}`.
"""
import json, math, re, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / "sources" / ".cache" / "ne50.geojson"
OUT = ROOT / "sources" / "naturalearth"
URL = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson"
H = 100  # output height in svg units; width follows aspect
FAR = {"USA": 80, "RUS": 400, "FJI": 400}  # max distance (deg) of kept pieces from the largest piece; default 30
DEFAULT_FAR = 30


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower().replace("&", "and")).strip("-")


def ring_area(r):
    return abs(sum(x0 * y1 - x1 * y0 for (x0, y0), (x1, y1) in zip(r, r[1:] + r[:1]))) / 2


def main():
    if not CACHE.exists():
        CACHE.parent.mkdir(parents=True, exist_ok=True)
        req = urllib.request.Request(URL, headers={"User-Agent": "glyph-composer-import/0.1"})
        CACHE.write_bytes(urllib.request.urlopen(req).read())
    feats = json.loads(CACHE.read_text())["features"]
    (OUT / "svg").mkdir(parents=True, exist_ok=True)
    recs = []
    for f in feats:
        p = f["properties"]
        g = f["geometry"]
        polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
        # unwrap antimeridian: if the feature has both far-east and far-west longitudes, shift west ones by 360
        lons = [x for poly in polys for x, _ in poly[0]]
        polar = p["ADM0_A3"] == "ATA"
        wraps = max(lons) > 170 and min(lons) < -170 and not polar
        polys = [[[(x + 360 if wraps and x < 0 else x, y) for x, y in ring] for ring in poly] for poly in polys]
        if polar:  # south-polar azimuthal equidistant, Greenwich up: a flat map would smear it into a strip
            polys = [[[((90 + y) * math.sin(math.radians(x)), (90 + y) * math.cos(math.radians(x))) for x, y in ring]
                      for ring in poly] for poly in polys]
        info = [(ring_area(poly[0]), poly) for poly in polys]
        big_area, big = max(info, key=lambda t: t[0])
        cx = sum(x for x, _ in big[0]) / len(big[0]); cy = sum(y for _, y in big[0]) / len(big[0])
        far = 1e9 if polar else FAR.get(p["ADM0_A3"], DEFAULT_FAR)
        keep = []
        for a, poly in info:
            px = sum(x for x, _ in poly[0]) / len(poly[0]); py = sum(y for _, y in poly[0]) / len(poly[0])
            if poly is big or math.hypot(px - cx, py - cy) <= far:
                keep.append(poly)
        pts = [pt for poly in keep for ring in poly for pt in ring]
        k = 1.0 if polar else math.cos(math.radians(sum(y for _, y in pts) / len(pts)))
        x0 = min(x for x, _ in pts) * k; x1 = max(x for x, _ in pts) * k
        y0 = min(y for _, y in pts); y1 = max(y for _, y in pts)
        s = H / max(y1 - y0, 1e-6)
        w = max((x1 - x0) * s, 1)
        if w > 3 * H:  # very wide (Russia): fit by width instead
            s = 3 * H / (x1 - x0); w = 3 * H
        h = (y1 - y0) * s
        d = []
        for poly in keep:
            for ring in poly:
                d.append("M" + "L".join(f"{(x * k - x0) * s:.1f} {(y1 - y) * s:.1f}" for x, y in ring) + "Z")
        name = p["NAME"]
        gid = "country-" + slug(name)
        svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:.1f} {h:.1f}">'
               f'<path fill="#000" fill-rule="evenodd" d="{"".join(d)}"/></svg>')
        (OUT / "svg" / f"{gid}.svg").write_text(svg)
        kw = [name, p["NAME_LONG"], p["FORMAL_EN"], p["ISO_A2"], p["ISO_A3"], p["ADM0_A3"], p["CONTINENT"], p["SUBREGION"],
              p["NAME_ZH"], p["NAME_JA"], "country", "map", "outline", "border", "nation", "territory"]
        kw = list(dict.fromkeys(x for x in kw if x and x != "-99"))
        recs.append({"id": gid, "name": name + " (outline)", "description": f"outline of {p['NAME_LONG']} ({p['TYPE']})",
                     "keywords": kw, "category": "Country outlines", "subcategory": p["CONTINENT"],
                     "license": "Public domain", "file": f"svg/{gid}.svg"})
    recs.sort(key=lambda r: r["id"])
    (OUT / "index.jsonl").write_text("\n".join(json.dumps(r, ensure_ascii=False) for r in recs) + "\n")
    sp = ROOT / "composer" / "data" / "sources.json"
    srcs = json.loads(sp.read_text())
    if not any(s["id"] == "countries" for s in srcs):
        srcs.append({"id": "countries", "label": "Country outlines (Natural Earth)",
                     "url": "../sources/naturalearth/index.jsonl", "license": "Public domain"})
        sp.write_text("[\n" + ",\n".join(" " + json.dumps(s, ensure_ascii=False) for s in srcs) + "\n]\n")
    print(len(recs), "countries")


if __name__ == "__main__":
    main()
