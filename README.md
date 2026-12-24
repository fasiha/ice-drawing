# Ice Drawing 🧊✍️

| Sample page by Xu Bing | Website screenshot |
|---|---|
| ![A page from Xu Bing's book: rows of emoji and icons with no letters. The first paragraph (the first two lines) reads: ⏰: “music notes!!” 👂! [closed eye] → 👁! 👉 ⏰ (crossed out), 👁➝[window showing rainy weather outside], 😞 👁 → [closed eye]. The rest of the page follows one morning: a cat with glowing eyes leaps onto a bed, then walks off; a surprised face and a sad face; a person walks to the toilet and sits on it, with straining faces and a crossed-out 💩; a phone with Twitter, Google+, RSS and Facebook icons; toilet paper; then a shower 🚿, hair dryer, shaving foam and razor, a glass, and a return to the toilet. The page ends with a person walking to a wardrobe for underwear, a T-shirt, trousers and a zip shirt.](./background-data/xu-bing-book-from-the-ground-sample-page.png) | ![Screenshot of the Ice Drawing webpage, showing on the left an editor pane, underneath that a glyph browser similar to an emoji picker, and on the right a preview pane. The document is a short introduction to the app using just symbols.](./background-data/ice-drawing-screenshot.png) |

TLDR: In 2012 Xu Bing published a novella with no letters, only pictograms, emoji, dingbats, logos, arrows and full-width punctuation, called [*Book from the Ground*](https://mitpress.mit.edu/9780262536226/book-from-the-ground/). You can read the first chapter at this publisher’s link. (Bīng 冰 means ice.)

This experimental web app lets _you_ write like this!

## Just want to use it?

Open **<https://ice-drawing.github.io>** and start writing. There is nothing to install.

1. Type in the box. To add a picture, type `{` and a word (like `{ice` or `{heart`) and pick from the
   suggestions, or click any glyph in the browser
   (on a phone, tap **Glyphs** to swap the keyboard for it). Emoji and Unicode symbols go in as the character
   itself (🍎, →); hold Shift while picking to write the name (`{apple}`) instead. To rewrite an older text's
   names this way, choose **Names → emoji & symbols** from the **⋮** menu (Undo reverts it).
2. Your text appears in the preview. Drag the dividers to resize things, double-click one to reset it, or choose
   **Hide glyphs** from the **⋮** menu to make more room.
3. **To share it, copy the page address from your browser's address bar.** Your whole text is stored inside that
   address, so anyone who opens it sees exactly what you wrote. Nothing is sent to a server or saved anywhere else.
4. Press **Reading mode** to hide the editor and glyph browser and show only the text. The address then ends in
   `&read`, so a link copied in this mode opens as a clean reading page for your reader.
5. Choose **Print** from the **⋮** menu (or use your browser's print command) for paper or a PDF of just the text. Reading mode and print
   both end with acknowledgements for the glyph sets the text uses.

### How to write

Glyphs go in curly braces; everything else is ordinary text (letters and punctuation are shown full-width).

| Write | You get |
|---|---|
| `{heart}` | a glyph, here a heart |
| `❤️` or `→` | emoji and symbols can be typed or pasted as they are; hover in the preview to see their names |
| `{heart:red}` | the glyph with a tweak (see "Tweaks" below) |
| `{prohibited+pile-of-poo}` | glyphs stacked, the first on top of the second |
| `{apple,apple}` or `{apple,apple,apple}` | a little pile of 2 or 3, the first at lower left |
| `{❤️:red}` `{🍎,🍎}` | an emoji or symbol character works anywhere a name does |
| `{openmoji/ice}` | a glyph from a specific set, when two sets use the same name |
| `{sp}` | a real space (ordinary spaces are ignored, so you can space your source out) |
| `{{` and `}}` | a literal `{` and `}` |
| `<a href="https://example.com">words {ice}</a>` | a link around text and glyphs (`http`, `https` and `mailto` only) |
| `<ruby>冰<rt>bīng</rt></ruby>` | a small annotation above the text, such as a pronunciation |

**Tweaks** go after a colon, separated by spaces, e.g. `{person-walking:woman tone4 big}`. In a stack or pile, each glyph has its own: `{boxing-glove:fh+pistol}` mirrors only the glove.

- colour: `red`, `blue`, `#c33` (any CSS colour)
- rotate: `r90`, `r-45`
- mirror: `fh` (left-right), `fv` (up-down)
- size: `small`, `big`, `huge`, or `x1.5` for any multiple
- emoji: `woman`, `man`, and skin tones `tone1` to `tone5`

Unknown glyph names show up in orange so you can spot typos.

---

## In Obsidian

There is also an [Obsidian plugin](obsidian/README.md), for desktop and mobile: read and write in `ice` code blocks in your notes, with autocomplete and a glyph explorer.

---

## For developers

Serve this folder statically (see Deployment below; run `python3 scripts/bundle_svgs.py` before committing). Locally: `python3 -m http.server`, then open
<http://localhost:8000/>.

### Source syntax (reference)

| Write | Gets |
|---|---|
| `{id}` | a glyph |
| `🍎` `→` | an emoji or Unicode-symbol character as plain text: drawn by the system font, with the glyph's name as tooltip and credited like `{red-apple}` |
| `{🍎:big}` | such a character in place of an id (variation selectors ignored; a skin tone falls back to the base glyph) |
| `{id:mod mod}` | glyph with modifiers: colour `red` `#c33`; rotate `r90` `r-45`; mirror `fh` `fv`; size `big` `small` `x1.5`; emoji gender `woman` `man`; skin `tone1`…`tone5` |
| `{a+b}` | stack: `a` drawn on top of `b` (`{prohibited+pile-of-poo}`) |
| `{a:fh+b:red}` | modifiers apply only to the glyph they follow |
| `{a,a}` `{a,a,a}` | a pile of 2 or 3, shrunk, first at lower left and the rest up and to the right |
| `{source/id}` | a glyph from one source when bare ids clash |
| `<a href="https://…">…</a>` | a link (http, https, mailto only) around glyphs and text |
| `<ruby>{ice}<rt>bing</rt></ruby>` | ruby annotation: small `<rt>` text over the base |
| `{{` `}}` | literal braces |
| `{sp}` or `{nbsp}` | a real space (U+00A0) |
| plain ASCII space | ignored, so you can space the source out for readability |
| anything else | text, shown as full-width forms |

Typing `{` plus a word opens autocomplete; the browse panel inserts `{id}` at the caret. The text lives in the
URL fragment (`#z=` deflate+base64url, or hand-editable `#t=`; a trailing `&read` selects reading mode), so a link reproduces a composition and
nothing reaches a server. Plain text is always shown in full-width forms.

## Layout

```
obsidian/         Obsidian plugin (see obsidian/README.md); shares js/
index.html        the composer app: static files, ES modules, no build step
css/ js/          styles and modules
data/sources.json   glyph sources in priority order (first wins a bare id)
data/custom.json    hand-made glyphs; glyphs/*.svg
credits.html      human-readable attribution (from sources/ATTRIBUTION.md)
sources/<name>/   icon sets: index.jsonl + svg/ per set
scripts/          import_*.py: rebuild sources/ from upstream (needs network; caches in sources/.cache);
                  bundle_svgs.py, serve_pages.py: see Deployment
```

Adding a source: put files under `sources/<name>/`, write an `index.jsonl` of glyph records
(`id`, `name`, `description`, `keywords`, `category`, `subcategory`, `svg`/`char`, `license`, `author`), add
`{"id","label","url","license"}` to `data/sources.json`.

SVGs are single-colour (painted in `currentColor`, so colour modifiers work) unless a record has
`multicolor: true`. How and why they are drawn, and other design decisions, are in [ARCHITECTURE.md](ARCHITECTURE.md).

## Deployment

Copy or serve this folder as static files; there is no build step. GitHub Pages: Settings → Pages → "Deploy
from a branch", `main`, `/ (root)`. A university web server or any other static host works the same way.

**Before every commit, run `python3 scripts/bundle_svgs.py`** (a few seconds) and commit what it changes in
`bundles/` and `data/bundles.json`. These pack the glyph SVGs into a few hundred JSON files so the glyph browser
loads quickly online; see [ARCHITECTURE.md](ARCHITECTURE.md). Unchanged glyphs give identical files, so running
it when nothing changed is harmless. If you forget, nothing breaks: the app notices bundles that don't match a
glyph set's index and loads that set's SVGs one by one, just more slowly. (An SVG redrawn in place without
any index change would still show its old drawing in the browser grid until you rerun it.) Gitignored files,
such as a local Noun Project download, are never bundled.

To test loading speed locally as a static host would serve it (gzip, 10-minute caching, gitignored files
hidden): `python3 scripts/serve_pages.py [port] [--kbps N]`, then <http://localhost:8001/>, ideally with
DevTools network throttling (or `--kbps` to slow every response).

## Licences

The project's own code and glyphs are released into the public domain (see
[UNLICENSE](./UNLICENSE)), but do note the AI disclosure below.

Icon sets keep their own licences, including CC BY (Game-icons.net) and CC BY-SA 4.0
(OpenMoji): see [sources/ATTRIBUTION.md](sources/ATTRIBUTION.md) and
[credits.html](credits.html). Noun Project icons are not included, apart from a few in
`custom.json`, each credited to its artist.

Logos (apps, social media, organisations) are included on purpose, since stories need them. They are trademarks
of their owners, not freely licensed; each record notes its source. Add them under category `Logos` in `custom.json`.

## AI Disclosure

The _code_ for this web app (JavaScript, HTML, Python, etc.) was written using Claude Code (Haiku/Sonnet/Opus 5.5).

AI was _not_ used to produce any artwork.
