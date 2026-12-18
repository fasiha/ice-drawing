"""AIGA/DOT signs are black shapes with white cut-outs. The composer draws SVGs as CSS masks (alpha only), so
white would come out solid. Wrap the artwork in a luminance->alpha filter over a white backdrop: black stays
opaque, white becomes a hole. Re-runnable. Run `python3 scripts/aiga_mask.py` to convert sources/aiga/svg in place."""
import re, sys
from pathlib import Path

MARK = "aigaMask"

def skip(sid):
    """Ids the importer leaves out: -red/-green/-white are the same sign in another colourway (colour the glyph with
    a modifier instead), no-parking duplicates noparking, and exit/exit-green are only two half-discs upstream."""
    return sid.endswith(("-red", "-green", "-white", "-25-white")) or sid in ("no-parking", "exit")

def mask_svg(text):
    if MARK in text:  # already wrapped: unwrap first, so this can be re-run (e.g. after changing the matrix)
        text = re.sub(r'<filter id="%s".*?</filter><g filter="url\(#%s\)"><rect [^>]*/>' % (MARK, MARK), '', text, flags=re.S)
        text = text[:text.rfind('</g></svg>')] + text[text.rfind('</g></svg>') + 4:]
    m = re.search(r"<svg\b[^>]*>", text, re.S)
    end = text.rfind("</svg>")
    if not m or end < 0: return text
    tag = m.group(0)
    vb = re.search(r'viewBox\s*=\s*"([^"]+)"', tag)
    if vb: x, y, w, h = [float(v) for v in re.split(r"[\s,]+", vb.group(1).strip())]
    else:
        UNIT = {"": 1, "px": 1, "pt": 4 / 3, "pc": 16, "mm": 96 / 25.4, "cm": 96 / 2.54, "in": 96}  # no viewBox: user unit = CSS px
        def num(a):
            n, u = re.search(r'\s' + a + r'\s*=\s*"\s*([-\d.]+)\s*([a-z]*)', tag).groups()
            return float(n) * UNIT[u]
        x, y, w, h = 0, 0, num("width"), num("height")
    k = max(w, h) * 0.1  # backdrop and filter region overshoot the artwork so their edges never show as a faint box
    box = f'x="{x - k}" y="{y - k}" width="{w + 2 * k}" height="{h + 2 * k}"'
    M = "-0.2126 -0.7152 -0.0722 0 1"  # alpha = 1 - luminance
    flt = (f'<filter id="{MARK}" filterUnits="userSpaceOnUse" {box} color-interpolation-filters="sRGB">'
           f'<feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  {M}"/></filter>')
    return (text[:m.end()] + flt + f'<g filter="url(#{MARK})"><rect {box} fill="#fff"/>'
            + text[m.end():end] + "</g>" + text[end:])

if __name__ == "__main__":
    for f in sorted((Path(__file__).resolve().parent.parent / "sources/aiga/svg").glob("*.svg")):
        t = f.read_text(encoding="utf-8"); n = mask_svg(t)
        if n != t: f.write_text(n, encoding="utf-8")
