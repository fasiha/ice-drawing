# Architecture

Design decisions for Ice Drawing, and why. Setup and usage are in [README.md](README.md); glyph sources in
[sources/SOURCES.md](sources/SOURCES.md). Add a section here whenever a decision would surprise a newcomer.

## Static app, no build step

Plain ES modules (`js/`) and one stylesheet (`css/composer.css`), served as static files (GitHub Pages). The
composition lives only in the URL fragment and `localStorage`; nothing is sent to a server. The SVG bundles
below are generated but committed, so hosting needs no build step; the app works the same without them.

## Glyph registry

`data/sources.json` lists sources in priority order; `js/glyphs.js` loads them all in parallel and indexes
them. A bare `{id}` resolves to the first source that has it; `{source/id}` picks one explicitly.

Picking a picture glyph (autocomplete or browser) always writes `{source/id}`, never a bare id: which source
wins a bare id depends on which sources a deployment has (the Noun Project set is local-only), so a bare id
could draw differently on different machines. Text glyphs still go in as the character itself.

## Text glyphs as characters

Emoji and Unicode symbols are characters, so the text can hold them directly: no lookup or download is needed
to draw them, and links get shorter. Autocomplete and the glyph browser insert the character for these sets
(Shift inserts `{id}`), and a character may stand in for an id inside braces (`{❤️:red}`). The registry indexes
them by character (`forChar`, ignoring variation selectors, then skin tone); the preview wraps each matching
grapheme of plain text in a span with the glyph's tooltip, and credits count them. ASCII never matches, so `$`
stays text. Glyphs with SVG artwork (OpenMoji etc.) are always written as `{id}`.

## SVG bundles for the glyph browser

Opening a section of the browser shows up to 600 glyphs, each its own SVG file. On GitHub Pages hundreds of
small uncached requests are slow (seconds each), so `scripts/bundle_svgs.py`, run before every commit, packs the SVGs into JSON shards of a few hundred glyphs (`bundles/`), plus a
small index (`data/bundles.json`: one character per record saying which shard has its SVG). Gzipped together, a
shard is 2 to 5 times smaller than its files gzipped one by one.

Shards follow the browser tree (category, then subcategory, each in order of first appearance) and break at
section boundaries, and the grid lists a set or category in that same order rather than file order. So any
page of the grid is a contiguous run of one to three shards. Search results are scattered: a page of them is
100 cells rather than 600, and a shard is fetched only if it holds at least 8 of them (or is already loaded);
the rest load file by file. The grid draws every SVG from a `blob:` URL, whether it came from a shard or its
own file.

Any glyph download the app can watch (shards, grid files, the story's inline SVGs) feeds a "Loading glyphs N/M"
badge in the top bar (`js/progress.js`), shown only after 300 ms so local or cached loads never flash it.

`data/bundles.json` also lists a hash and size for every index file and shard (`"files"`). The site ignores it;
the Obsidian plugin downloads by it.

Both outputs are committed rather than built at deploy time, so that deploying stays "copy the folder" for
anyone. The costs: about 46 MB that duplicates the SVGs, and history that grows whenever a bundle changes. A
forgotten rebuild is caught per source: `data/bundles.json` records each index file's length, and the app
ignores a source's shards if the index it loaded differs, falling back to one request per SVG. Gitignored files
(a local Noun Project download) are never bundled, so they can't reach the repository; locally they load file
by file. `python3 scripts/serve_pages.py` serves the folder roughly as Pages does (gzip, 10-minute caching, no
gitignored files) for throttled tests. Only the browser grid uses bundles: the story preview and autocomplete
show few glyphs and fetch them directly.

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

## Obsidian plugin

`obsidian/` ([README](obsidian/README.md)) bundles the site's `js/` modules with esbuild. The site
still has no build step, so shared modules take what differs as parameters: `Registry.load(url, {get, page})`,
and `setArtLoader` in `render.js`.

- **Texts live in `ice` code blocks in ordinary notes**, so Obsidian Sync carries them between devices (the web app
  keeps a text in its URL). A code block processor covers Reading view and Live Preview without custom CodeMirror
  decorations.
- **The plugin downloads the glyphs itself** because Obsidian installs only `main.js`, `manifest.json` and
  `styles.css`; no accounts or tokens are needed.

- **Glyph pack = the site's files**, downloaded from ice-drawing.github.io into the plugin folder, where Obsidian
  Sync should leave them alone (it carries only those three files and `data.json`: read from the app's 1.16.2 code,
  undocumented; other sync tools would pick the pack up). Install state lives there too (`pack/installed.json`), never in the synced `data.json`.
  Every set in the live `data/sources.json` is included except the Noun Project, which `pack.js` excludes by name.
- **Updates never overwrite.** New files are stored by hash (`pack/files/<hash>`), and `installed.json`, which maps
  the site's paths to local files, is rewritten only when everything is in. A cancelled or failed download leaves
  the old pack whole; `pending.json` lists what is already here. Old files are deleted after the new pack loads.
- **Change detection** uses the hashes in `data/bundles.json`, so a forgotten `bundle_svgs.py` run makes plugin
  downloads fail (the site still works). A deployment without hashes: a source's shards are kept if its entry in
  the shard index and its index file are unchanged, and every index is fetched on each check. An SVG redrawn in
  place goes unnoticed there; "Download again" picks it up.
- **The registry takes all or nothing:** a source that can't be read fails the load, since bare ids would
  silently resolve differently.
- **Memory:** parsed shards are an LRU cache bounded by file size; grid and suggestion artwork loads only when it
  scrolls into view (search results are spread over dozens of shards).
- **All artwork comes from the SVG shards**, so the pack is hundreds of files, not tens of thousands. The registry's URLs point
  at a fake host (`pack.invalid`) that only names files within the pack; they must never reach CSS or `<img>`.
- **`data:` URLs and inline SVG, not blob URLs**, so there is nothing to free when views close.
- **The phone explorer is a modal** that holds the editor it was opened from, and inserts with `replaceRange`
  without focusing it, so the keyboard stays away during multiple picks.
