# Glyph sources beyond Unicode emoji (research, 2026-12-18)

Legend: **V** = verified this session (Iconify API https://api.iconify.design/collections, or fetched page); **M** = from memory, verify before relying on it.

## Summary table
| Set | Licence | Icons | Style | Metadata / names / tags | Bulk route |
|---|---|---|---|---|---|
| OpenMoji https://openmoji.org / github.com/hfg-gmuend/openmoji | CC BY-SA 4.0 (graphics), LGPL-3.0 (code) V | ~4,550 (Iconify) V; incl. extras-openmoji (PUA, non-Unicode: logos, flags, symbols) and extras-unicode (non-emoji Unicode symbols/arrows) M | colour + black outline variants | `data/openmoji.json` (annotation, tags, openmoji_tags, group/subgroup; extras have group `extras-openmoji`) V-exists | `npm i openmoji`, GitHub releases, unpkg |
| Twemoji (jdecked/twemoji fork) | CC BY 4.0 (art), MIT (code) V | 3,988 V | colour flat | filenames = codepoints only; names via Unicode CLDR | npm `@twemoji/svg`, GitHub |
| Noto Emoji (googlefonts/noto-emoji) | Apache-2.0 (Noto Emoji mono also OFL M) V | 3,729 colour / 2,162 v1 V | colour; mono "Noto Emoji" font is outline | filenames = codepoints; CLDR names | GitHub, npm `@iconify-json/noto` |
| Fluent Emoji (microsoft/fluentui-emoji) | MIT V | 3,126 flat; 1,595 high-contrast (mono) V | colour/flat/3D/high-contrast | per-folder `metadata.json` (cldr, keywords, group) M | GitHub repo |
| Tabler Icons | MIT V | 6,991 | outline (some filled) | `icons.json` in npm pkg: category (42) + tags per icon V (imported) | npm `@tabler/icons` |
| Material Symbols | Apache-2.0 V | 15,828 | outline/rounded/sharp, filled axis | tags in Google metadata JSON M | npm `@material-symbols/svg-400`, `@iconify-json/material-symbols` |
| Phosphor | MIT V | 9,072 (6 weights) | thin..fill, duotone | `@phosphor-icons/core` `dist/index.mjs` `icons[]`: `categories` (18, multi), `tags`, `alias` for renamed icons V (imported; NOT in `@iconify-json/ph`, which has names only) | npm `@phosphor-icons/core` |
| Lucide | ISC V | 2,199 | outline | per-icon JSON w/ tags+categories in repo `icons/*.json` M | npm `lucide-static` |
| Font Awesome Free | Icons CC BY 4.0 (attribution needed), fonts OFL, code MIT V (FA6 solid 1,402) | ~2,000 free | solid/regular/brands | `metadata/icons.json` (search terms) M | npm `@fortawesome/fontawesome-free`, GitHub |
| Remix Icon | Apache-2.0 V | 3,188 | outline+fill | tags in repo `tags.json` M | npm `remixicon` |
| Iconoir | MIT V | 1,671 | outline | repo packages/ + Iconify | npm `iconoir` |
| Game-icons.net | CC BY 3.0 (attribution to each author) V | 4,133 | black filled pictograms (many figures, fighting poses) | tags on site; Iconify has names | zip download on site, npm `@iconify-json/game-icons` |
| Simple Icons | CC0 1.0 (but TRADEMARKS belong to brands) V | 3,478 | mono brand logos | `_data/simple-icons.json` (aliases, hex) M | npm `simple-icons` |
| Health Icons | MIT V | 2,126 | filled/outline; includes people, body, medical | `meta-data.json` w/ tags M | npm `healthicons`, GitHub |
| Maki (Mapbox) | CC0 V | 215 | filled 15px map pictos | `layouts/` + name tags M | npm `@mapbox/maki` |
| Temaki (OSM iD) | CC0 V | 557 | mono | `data/icons.json` `groups` (38, multi) V (imported) | npm `@rapideditor/temaki` |
| Map Icons Collection | OFL-1.1 V | 167 | font | — | Iconify |
| OSM-Carto symbols | CC0 / PD mostly M | ~300 SVG | map symbols | filenames only | gravitystorm/openstreetmap-carto/symbols |
| AIGA/DOT 50 symbol signs | Public domain (US gov't commissioned; AIGA states free use) M | 50 | THE style of Book from the Ground | Wikimedia categories; names are sign labels | Wikimedia Commons "AIGA symbol signs"; also aiga.org/symbol-signs (verify current terms) |
| ISO 7001-like on Wikimedia Commons | mixed: ISO 7001 originals are © ISO; many Commons copies PD-simple/PD-ineligible, others CC; check each file M | hundreds | pictograms | Commons categories | Commons API; must audit licence per file |
| Openclipart | CC0 (since 2019?) M | ~160k | clip art, mixed quality | tags per clip; API/site | openclipart.org (site has been unstable; use archive) |
| Symbola font (George Douros) | Proprietary: personal use free; commercial/redistribution need licence (page fetched did not say; see dn-works.com licence PDF) — treat as NOT usable V-unclear | ~ whole Unicode symbol blocks | glyph outlines | — | avoid; use Noto Sans Symbols / Noto Sans Symbols 2 (OFL) instead M |
| Linux Libertine / Biolinum | OFL / GPL M | dingbats limited | font | — | low value |
| Noto Sans Symbols 1/2, Noto Music etc. | OFL-1.1 M | thousands of Unicode symbols/dingbats/arrows | mono glyph | Unicode names | GitHub googlefonts/noto-fonts |
| Streamline Emojis | CC BY 4.0 V | 787 | colour | Iconify | `@iconify-json/streamline-emojis` |
| IconPark | Apache-2.0 V | 1,947 solid | | | npm |
| Covid Icons | CC BY 4.0 V | 142 | people w/ masks, distancing poses | | Iconify |
| MDI (Pictogrammers) | Apache-2.0 V | 7,447 | filled; many person/run/yoga/dance icons (e.g. `run`, `yoga`, `human-handsup`, `karate`) M | `meta.json` w/ tags+aliases M | npm `@mdi/svg` |

## Metadata caveat (2026-12-18)
Iconify packages carry names/aliases only (Health Icons is the exception: its `metadata.json` has categories). Importer now pulls upstream categories/tags for Phosphor, Tabler and Temaki; first upstream category = section, remaining ones become keywords. Maki (`layouts/all.json` is a bare name list) and Game-icons (repo has no tags) have no upstream categories, so they stay one flat section.

## Iconify aggregate
- 292 collections (V). Each collection record has `license.title` + `license.spdx`, `total`, `palette` (colour vs mono).
- API: `GET https://api.iconify.design/collections` (list + licences), `/collection?prefix=tabler` (all icon names, categories, aliases; tags in some), `/{prefix}.json?icons=a,b` (SVG bodies), `/{prefix}/{name}.svg`. Search: `/search?query=run&limit=999&prefixes=mdi,ph`.
- Bulk: npm `@iconify-json/<prefix>` (full JSON with `info.license`), also `@iconify/json` (everything, ~hundreds MB). Best single ingestion path: uniform schema, licence per set.
- Names only; richer tags come from upstream repos.

## People poses / actions (hardest gap)
- Strongest: **MDI** (many human-activity icons: run, walk, yoga, karate, human-handsup, swim, dance-*), **Game Icons** (CC BY 3.0, lots of silhouetted figures, martial/combat poses), **Health Icons** (people, body, rehab/physio), **Phosphor** (person-simple-run/walk/tai-chi/swim/bike etc., MIT), **Tabler** (`yoga`, `run`, `karate`, `walk`, `swimming`, `ski-jumping`…), **Material Symbols** (sports/accessibility icons), **OpenMoji** (people in yoga/lotus/dancing = Unicode emoji), **AIGA/DOT** (only ~50 signs, few actions), **Noun Project** (best but licensing blocked, see below), **Wikimedia Commons** Olympic sport pictograms (Tokyo/Paris/etc.; licences vary, many CC BY-SA, some trademarked/© IOC — audit).
- Sex positions: I did NOT find any open-licensed pictogram set. Candidate leads (unverified): Kama Sutra line-art on Commons (PD for old illustrations, e.g. 18th–19th c. Indian miniatures; would need redrawing as pictograms); Openclipart searches ("couple", "kamasutra") — likely sparse; practical route is to draw our own (CC0) using a stick/AIGA-style figure rig with joint parameters, and generate poses procedurally. This is also the cleanest legally.
- Generate-your-own is realistic: a parametric figure (head circle + limbs as capsules) in AIGA style yields arbitrary poses, dance, yoga.

## 2. Unicode rejected / unaccepted emoji proposals
- Proposal PDFs are public: UTC document register https://www.unicode.org/L2/ (L2/YY-NNN), plus https://www.unicode.org/emoji/proposals.html (V: submissions must be publicly accessible). Subcommittee emoji docs and "Emoji Requests" status list (Prioritization Pending / Under Consideration / Declined) on the same site V.
- Declines: V page says emoji declined in the last four years are auto-declined; the submitted-requests status list is the closest to a database. Older declined ones: Emojipedia blog posts ("Emoji proposals rejected…"), Wikipedia "Emoji" / Emojipedia "Emoji Proposals". M — no single canonical compiled list found; I did not locate a machine-readable one.
- Sample art licence: the Emoji Proposal Agreement & License requires submitters to hold IP rights or cite a public-domain/open licence with URL, and grants Unicode "a broad perpetual license" V. That licence is to the Consortium, not to the public: art within a proposal is generally © the proposer (or under UC's document copyright terms). Older L2 docs have no such statement.
- Conclusion: concepts/descriptions of rejected emoji are freely citable; do NOT reuse the art in an open-source repo without per-document permission or clear open licence. Use proposals as a *wish list* (names, concepts) and redraw as original CC0/own-licence art.

## 3. Noun Project
- Terms (V, https://thenounproject.com/legal/terms-of-use/): CC BY 3.0 icons require creator credit unless a Royalty-Free licence is purchased/subscribed; public-domain icons are free. Paid plans give royalty-free use without attribution for the *end product*. 
- Prohibited: data mining, robots, scraping, automated crawling of Icons, large-scale copying even of PD content; no copying/distributing/sublicensing Content without owner's consent; scraped content cannot be used for AI/ML training. Standalone redistribution of the SVGs (as in an open-source repo) is effectively not permitted — a licence covers use in your product, not redistribution of the assets. Open-source repo commits of the SVGs would be redistribution. M interpretation, not legal advice.
- API (api.thenounproject.com): OAuth1 key/secret; SVG download endpoints (`/v2/icon/{id}/download`) require a paid API plan (free tier is small and generally limited to PNG/thumbnail/attribution-required; I could not fetch pricing page — verify at https://api.thenounproject.com/pricing M). API terms also limit caching/storing.
- Verdict: don't bundle. Possible only as a user-side runtime fetch with the user's own key — not worthwhile.

## Recommendation: first 5 to import
1. **Material Design Icons (Pictogramistas `@mdi/svg` / Iconify `mdi`)** — Apache-2.0, 7.4k filled pictograms, many people/action glyphs, tags in meta.json.
2. **OpenMoji incl. extras-openmoji/extras-unicode** — CC BY-SA 4.0 (share-alike: keep icons separate / attribute; code unaffected if icons are data), best names/tags JSON, colour + black variants, covers emoji and symbols.
3. **Game-icons.net** — CC BY 3.0 (attribution list required), 4.1k black silhouette pictograms, many figures/poses/objects.
4. **Phosphor + Tabler** (MIT) — consistent, large, tagged; bold/fill weights for Xu-Bing-like solid feel. (Plus Health Icons MIT for body/people.)
5. **AIGA/DOT symbol signs + Noto Sans Symbols 2 / Maki+Temaki (CC0)** — canonical style, arrows/dingbats/punctuation; plus a self-drawn parametric pose rig for sex/dance/yoga gaps.
Also: Simple Icons (CC0 files, but trademarked logos — include only as optional, with a trademark notice, since Book-from-the-Ground itself uses logos).

## Policy: importing one-off images (flags, emblems, historical symbols, maps)
For proper nouns that no icon set has (the Blue Sky with a White Sun, the Imperial Japanese flag, the Kuomintang party emblem, Manchukuo, a ship, a document). They go into **Custom** (`composer/data/custom.json`), not a new source. A future session should be able to act on: "follow *Policy: importing one-off images* in `sources/SOURCES.md`; import `<url>` under *Flags & emblems › Republic of China*".

**Where things go**
- File: `composer/glyphs/<section-slug>/<id>.svg` (e.g. `flags-emblems/roc-national-emblem.svg`). Keep the original bytes; edit only to fix a real problem.
- Record: append to the array in `composer/data/custom.json` (`svg` path is relative to that json file: `../glyphs/<section-slug>/<id>.svg`).
- Section = `category`; sub-section = `subcategory`. Reuse an existing pair if one fits (grep `custom.json`); current categories: `punctuation › connector`, `Flags & emblems › <polity or topic>`. Suggested new ones: `Flags & emblems › Japan`, `Flags & emblems › Historical states`, `Maps › Historical borders`.
- Source of truth for what is where is `custom.json`; this section only gives the rules.

**Record fields**: the usual (`id`, `name`, `description`, `keywords`, `category`, `subcategory`, `svg`) plus `"source_kind":"custom"`, `"multicolor":true` if it has more than one colour (it is then shown as an image and ignores colour modifiers; a single-colour SVG is a mask and takes `red` etc.), and provenance: `license`, `author`, `source_url` (the Commons `File:` page, not the upload URL), `retrieved` (date).
- `id`: lower-case, hyphenated, descriptive and stable: `<polity>-<thing>[-<years>]`, e.g. `japan-imperial-flag-1870-1945`, `roc-national-emblem`. Bare ids must not clash with emoji (`flag-taiwan` exists); do not start custom ids with `flag-`.
- `keywords`: English name, native name (青天白日), polity, party, years, "emblem"/"flag", related words people would type. A description should say what it is and what it is *not* (e.g. "party emblem is a separate file").

**Licence gate (decide before downloading)**. Fetch metadata:
`https://commons.wikimedia.org/w/api.php?action=query&titles=File:<name>&prop=imageinfo&iiprop=url|extmetadata&format=json` and read `LicenseShortName`, `Artist`, `Copyrighted`, `Restrictions`.
- Accept: Public domain, CC0, CC BY / CC BY-SA (record author; BY-SA means the file stays BY-SA, so keep it labelled; the repo is already mixing in OpenMoji CC BY-SA).
- Reject or ask the user: "no derivatives" or unclear licence. Say what you skipped.
- **Logos (relaxed 2026-12-18)**: Xu Bing's book itself uses logos of apps, messengers, social media and organisations, so non-free / fair-use / trademark logos are accepted into `Logos › <topic>` (e.g. `national-palace-museum-logo`). Record the true licence (e.g. "Non-free logo (Wikipedia fair use)"), say in `description` that it is a trademark and not for passing off, and use `en.wikipedia.org/wiki/File:` as `source_url` when the file is not on Commons (query `en.wikipedia.org/w/api.php` instead of Commons for metadata). Still reject non-free material that is not a logo/emblem.
- State symbols are often PD in law but have `Restrictions` (e.g. `insignia`): note it in `description`; the composer is for texts and art, not for passing off as official.
- Never claim PD from memory; use the Commons answer.

**Download**: `upload.wikimedia.org` rate-limits scripts (HTTP 429, returns an HTML error page, which you must not save as `.svg`: check the first bytes are `<svg` or `<?xml`). Use a generic User-Agent, one file at a time, wait and retry; if it persists ask the user to save the file from the browser into `~/Downloads/` and copy it from there (this worked on 2026-12-18). No personal contact details in the User-Agent.

**Safety / hygiene check on the SVG**: no `<script>`, `onload`, `<image>`, external `href`/`xlink:href` (internal `#id` is fine), no embedded fonts. Prefer flat shapes (text should be outlined; masks do not render `<text>` reliably). Remove `width`/`height` only if the file has a `viewBox`; the composer scales by height.

**After importing**: add a row to `sources/ATTRIBUTION.md` only for CC BY / BY-SA items; reload the composer, search for a keyword, check the glyph in the browse panel (Custom › category), and render it once in the preview in light and dark mode.

**Candidates** (not yet imported; verify each licence): Blue Sky with a White Sun is done. Kuomintang party emblem (`File:Emblem of the Kuomintang.svg`), flag of the ROC, Imperial Japanese flag and Rising Sun Flag, Manchukuo, Wang Jingwei regime, flags of Nazi Germany / USSR / Imperial Russia / Qing dragon flag (consider context; the book itself uses logos), Allied flags. Historical borders as shapes: Natural Earth has none; Wikimedia has some historical maps but check each licence.

## Policy: importing Noun Project icons
Only from files the user downloaded; never fetch or scrape the site (see *3. Noun Project*).
- Collections are local only: put them in `sources/nounproject/` (gitignored) and add records to its `composer.jsonl`, following the existing ones. Note them in `sources/ATTRIBUTION.md`; they don't need `credits.html`.
- Publish an icon only if the user picks it: it goes in Custom (`glyphs/noun-project/`, `data/custom.json`), credited in both `ATTRIBUTION.md` and `credits.html`.

## Space and science (2026-12-22)
- Imported whole: `iconoven` (MIT free stroke style, rounded and sharp) and `uix-solid` (MIT). Both are very new (2026). UIX also has regular and sharp outline styles, not imported.
- IconOven: Iconify still lists renamed icons under their old names. Where the art is identical, the old name is only a keyword (`scripts/import_sources.py`).
- Local only: Side Project, "Space exploration (Glyph)", Noun Project (neutron star, magnetar, pulsar, ...).
- Star Trek: found no fan set of astronomy pictograms (LCARS graphics are interface panels).

## Attribution file
`sources/ATTRIBUTION.md` is maintained by hand; no import script writes it. When adding an icon set (or changing one's licence or author), update its row there.

## Country outlines (Natural Earth)
Source `countries`, built by `scripts/import_naturalearth.py` (242 outlines, public domain, from Natural Earth 1:50m `admin_0_countries`; downloaded once into `sources/.cache/`). Ids are `country-<slug>`, e.g. `{country-taiwan}`, `{country-china}`, `{country-japan}`. Keywords include ISO codes, continent, and Chinese and Japanese names.
- Single-colour masks; equirectangular scaled by cos(latitude) per country, so outlines are recognisable but not area-comparable. Overseas pieces far from the main landmass (French Guiana, Réunion, etc.) are dropped; the USA keeps Alaska and Hawaii (so its outline is small and wide); see `FAR` in the script.
- Borders are Natural Earth's de facto defaults: Taiwan is drawn separately from China; Kosovo, Somaliland and N. Cyprus appear. Natural Earth has per-viewpoint variants if ever needed.
- Gaps: no historical states (USSR, Manchukuo, Empire of Japan, Korea under occupation), no regions or provinces. The next step is Natural Earth `admin_1_states_provinces` (same script, different file and ids `region-…`), or Wikimedia location maps via the policy above. Historical shapes would need to be drawn.
