# Ice Drawing 🧊✍️

A glyph composer for writing texts made of pictograms, emoji, dingbats, logos, arrows and full-width
punctuation, in the spirit of Xu Bing's *Book from the Ground*. (Bing 冰 means ice.)

Serve this folder statically (GitHub Pages works as is). Locally: `python3 -m http.server`, then open
<http://localhost:8000/>.

## Source syntax

| Write | Gets |
|---|---|
| `{id}` | a glyph |
| `{id:mod mod}` | glyph with modifiers: colour `red` `#c33`; rotate `r90` `r-45`; mirror `fh` `fv`; size `big` `small` `x1.5`; emoji gender `woman` `man`; skin `tone1`…`tone5` |
| `{a+b}` | stack: `a` drawn on top of `b` (`{prohibited+pile-of-poo}`) |
| `{a,a}` `{a,a,a}` | a pile of 2 or 3, shrunk, first at lower left and the rest up and to the right |
| `{source/id}` | a glyph from one source when bare ids clash |
| `<a href="https://…">…</a>` | a link (http, https, mailto only) around glyphs and text |
| `<ruby>{ice}<rt>bing</rt></ruby>` | ruby annotation: small `<rt>` text over the base |
| `{{` `}}` | literal braces |
| `{sp}` or `{nbsp}` | a real space (U+00A0) |
| plain ASCII space | ignored, so you can space the source out for readability |
| anything else | text, shown as full-width forms |

Typing `{` plus a word opens autocomplete; the browse panel inserts `{id}` at the caret. The text lives in the
URL fragment (`#z=` deflate+base64url, or hand-editable `#t=`), so a link reproduces a composition and
nothing reaches a server. Plain text is always shown in full-width forms.

## Layout

```
index.html        the composer app: static files, ES modules, no build step
css/ js/          styles and modules
data/sources.json   glyph sources in priority order (first wins a bare id)
data/custom.json    hand-made glyphs; glyphs/*.svg
credits.html      human-readable attribution (from sources/ATTRIBUTION.md)
sources/<name>/   icon sets: index.jsonl + svg/ per set
scripts/          import_*.py: rebuild sources/ from upstream (needs network; caches in sources/.cache)
```

Adding a source: put files under `sources/<name>/`, write an `index.jsonl` of glyph records
(`id`, `name`, `description`, `keywords`, `category`, `subcategory`, `svg`/`char`, `license`, `author`), add
`{"id","label","url","license"}` to `data/sources.json`.

SVGs are drawn as CSS masks filled with `currentColor` (so colour modifiers work); single-colour only unless
a record has `multicolor: true`.

## Licences

The project's own code and glyphs carry no licence. Icon sets keep their own licences, including
CC BY (Game-icons.net) and CC BY-SA 4.0 (OpenMoji): see [sources/ATTRIBUTION.md](sources/ATTRIBUTION.md) and
[credits.html](credits.html). Not included for now: Noun Project icons and the AIGA/DOT signs.

Logos (apps, social media, organisations) are included on purpose, since stories need them. They are trademarks
of their owners, not freely licensed; each record notes its source. Add them under category `Logos` in `custom.json`.
