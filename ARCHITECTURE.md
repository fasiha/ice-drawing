# Architecture

Design decisions for Ice Drawing, and why. Setup and usage are in [README.md](README.md); glyph sources in
[sources/SOURCES.md](sources/SOURCES.md). Add a section here whenever a decision would surprise a newcomer.

## Static app, no build step

Plain ES modules (`js/`) and one stylesheet (`css/composer.css`), served as static files (GitHub Pages). The
composition lives only in the URL fragment and `localStorage`; nothing is sent to a server.

## Glyph registry

`data/sources.json` lists sources in priority order; `js/glyphs.js` loads them all in parallel and indexes
them. A bare `{id}` resolves to the first source that has it; `{source/id}` picks one explicitly.

## Drawing monochrome SVG glyphs

Single-colour SVGs must take the text colour (light/dark mode, print, `{id:red}`), whatever colours the
upstream artwork hard-codes.

- **Glyph browser and autocomplete:** a `currentColor` square with the SVG as a CSS `mask`. Cheap, and fine
  for many thousands of cells.
- **Story preview (`js/inline-svg.js`):** the SVG is fetched and inlined as `<svg>`, with every painted
  `fill`, `stroke` and `stop-color` (attributes, `style`, `<style>`) rewritten to `currentColor`, and ids
  prefixed so icons can't clash. This keeps the mask's semantics (only alpha matters) while avoiding the
  mask. The mask shows until the inline copy has loaded.
  Exception: SVGs that make their own alpha with a filter (AIGA, via `scripts/aiga_mask.py`: luminance to
  alpha over a white backdrop) keep their colours and get one more filter that floods the result with
  `currentColor`. Recolouring them would paint the backdrop and the cut-outs solid. Without a `viewBox`, one is
  made from `width`/`height` with units converted (pt, mm…) to CSS px.
  Checked by rendering all ~44.5k monochrome SVGs both ways in Chromium and diffing alpha: apart from
  antialiasing, the only real differences were AIGA (fixed as above).
  *Why:* iOS Safari's "Full Page" screenshot (PNG and PDF) ignores CSS masks, drawing a solid square with the
  icon's black artwork on top. Live Safari is fine; only the export breaks.
- `multicolor: true` records are plain `<img>`s and are never recoloured.

## Reading mode scrolls the page

In editor mode the body is fixed to the viewport and panes scroll internally. In reading mode the document
itself scrolls (`body.reading` in the CSS), so that iOS Safari's "Full Page" screenshot captures the top bar,
the whole story and the credits footer.

## Print

`@media print` shows only the story and credits, in light colours; credit links print their URLs.
