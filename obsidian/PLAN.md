# Ice Drawing for Obsidian: work plan

Written 2026-12-23 after a planning session. **Steps 1 and 2 are built** (see the sections at the end);
step 1 works on the user's iPhone, step 2 awaits a try. This records the goal, the decisions and what
we learned. Implementation details are suggestions: if you find something better, do that and update this file.

## Goal

Write Ice Drawing texts in ordinary Obsidian notes on macOS and iPhone, with Obsidian Sync carrying the notes and
the plugin between devices. The problem being solved: the web app keeps a text in its URL, so moving between
devices means copying URLs around. Other people should be able to use the plugin later without accounts or tokens.

## What we're building

1. **`ice` fenced code blocks** that render as pictograms, using the same syntax as the web app (see
   [README](../README.md)). Text outside these blocks is never touched.
2. **Autocomplete** when the cursor is inside an `ice` block and the user types `{`. Searching starts with the
   first letter; a bare `{` could show recent glyphs.
3. **Glyph explorer**, which the user relies on a lot: search, source/category tree, grid, tap to insert at the
   cursor. It should stay open for several picks and have a ⌫ like the site's phone panel. On the Mac, a sidebar
   view beside the note. On iPhone, opened from a command (which can go on the mobile toolbar).
4. **Live preview of the current block** in the explorer, since a block shows its source while being edited.

Everything should work offline after a one-time glyph download.

## Decisions, and why

- **Code blocks, not a separate Ice Drawing tab or custom inline drawing.** `registerMarkdownCodeBlockProcessor`
  covers Reading view, and Live Preview when the cursor is outside the block, so no custom CodeMirror decorations
  are needed.
- **The plugin downloads a glyph pack itself**, once per device, into its own plugin folder. Obsidian's installer
  only fetches `main.js`, `manifest.json` and `styles.css`. The full data is about 113 MB raw, 18 MB gzipped.
- **It lives in this repo for now** and shares `js/` with the site. A published community plugin may need its own
  repo or a root-level manifest; deal with that then.
- **Rejected:** a gist (its token would reach all the user's gists), a private repo as storage (too much setup for
  others), an iframe of the site (needs a network), cloning this repo into the vault (tens of thousands of files).

## What we know about the platform

- Obsidian Sync carries only `main.js`, `manifest.json`, `styles.css` and `data.json` from a plugin's folder. This
  was read from the installed app's code (1.16.2) and is undocumented. So the downloaded pack should stay out of
  Sync; **confirm that**. Other sync tools (iCloud, git) would pick the pack up.
- Syncing plugins needs "Active community plugin list" and "Installed community plugin list" on, per device. A
  plugin update usually needs a restart, which on iPhone may mean a force-quit.
- `data.json` syncs, so keep it small. It suits recents and settings, but not "is the pack installed", which
  differs per device.
- No Node or Electron APIs on mobile. Use the vault adapter for files and `requestUrl` for downloads (it avoids
  CORS problems, but gives no progress, so several smaller files are friendlier than one big one).
- Obsidian loads plugins before the user can interact. Keep `onload` light and load glyph data lazily.
- `EditorSuggest` is the native autocomplete. Its docs say nothing about mobile.
- Undocumented on iPhone: how the explorer is best presented (modal, drawer or other), and whether the cursor
  survives it. Saving the editor and cursor position before opening is the safe approach.

## Reusing the web app's code

The plugin will probably need a small esbuild step to bundle the ES modules into one CommonJS `main.js`. The site
must keep working **without** a build step, so any change in `js/` has to stay plain ES modules.

| Module | State |
|---|---|
| `parse.js` | Pure; use as is |
| `render.js` | Mostly reusable; `renderTokens` takes tokens and a registry |
| `glyphs.js` | Search and lookup are reusable; `load()` assumes `fetch` and `location` |
| `inline-svg.js` | `prepareSvg` is reusable; its loader fetches by URL |
| `browser.js` | Takes its elements and an `onPick`; its shard and file loaders use `fetch` |
| `complete.js` | Tied to a textarea. Reuse the trigger and insertion rules, not the UI |
| `credits.js` | Reusable; some licences require attribution, so decide where credits appear |
| `progress.js` | Looks up a page element by id |

The main seam is **loading**: the site fetches URLs, the plugin reads pack files. A small injectable loader is
probably cleaner than forking modules.

Things to watch:

- `css/composer.css` styles bare elements (`button`, `body`, `code`) and defines its own colour variables. The
  plugin needs scoped styles that use Obsidian's theme variables. Renderer class names (`g`, `layer`, `svg`) are
  generic enough to collide too.
- Outside the story preview, monochrome glyphs are CSS masks over blob URLs. Free blob URLs when the explorer closes.
- Obsidian may auto-insert the closing `}`. `complete.js` already handles one after the cursor; `{{` is a literal brace.
- Picking follows `glyphRef`: emoji and symbols go in as the character, artwork as `{source/id}`.
- Several blocks on a page share one registry; blocks drawn before glyphs load must redraw once they have.
- The Noun Project set is local-only and gitignored. It must never enter a pack, so its glyphs show as unknown.

## Glyph pack

Existing data: `sources/*/index.jsonl` plus `data/custom.json` (records), `data/sources.json` (sources and
priority), and `bundles/*.json` with `data/bundles.json` (SVGs in shards). `scripts/bundle_svgs.py` documents the
shard format. The pack can probably be these files, repackaged and versioned.

Open choices: file granularity, compressed or raw on disk (`DecompressionStream` needs iOS 16.4+), whether users
can choose sources, and how updates and interrupted downloads are handled. There are about 79,000 records, with
22 MB of raw indexes, so check memory and search speed on the phone.

Eventually a GitHub Action builds the pack and attaches it to a release. **The prototype doesn't need that:** the
same files are already served from <https://ice-drawing.github.io>.

## Suggested order

**1. Prototype, one or two sets.** `maki` is small (418 glyphs, 3 shards); `openmoji` would add multicolour
artwork and a realistic size. Include emoji and symbols, which need no SVGs. Build a rough version of all four
features, then stop and have the user try it on the iPhone:

- Does the download work, survive a restart, and stay out of Sync?
- Does `{` autocomplete appear above the keyboard, and does tapping a suggestion insert correctly?
- Does the explorer insert at the right place, several times in a row?
- Do blocks render in both Reading view and Live Preview, in light and dark mode?

**2. All glyph sets.** Settle the pack format, download progress and updates; measure startup, memory and search.

**3. Polish.** Recents, credits, settings, and a way to bring in texts from existing Ice Drawing URLs
(`js/share.js` decodes them).

**4. Sharing with others.** Release Action, install instructions, then perhaps the community plugin directory.

## Practical notes

- Vault: `/Users/fasiha/Downloads/obsidian/Scriviner`. Install to `.obsidian/plugins/ice-drawing/` there, copying
  only the built files (no `node_modules` or source). This is the user's real vault: don't touch other plugins or
  notes, and use a new scratch note for testing. The user turns the plugin on.
- Small examples by the user in that vault's plugins folder: `timed-audio` and `obsidian-vocab-hover` (plain
  JavaScript, Reading view), `obsidian-ichi.moe-japanese` (TypeScript and esbuild). None uses `EditorSuggest`,
  custom views or code block processors.
- Scaffolding, if useful: the official `obsidianmd/obsidian-sample-plugin`, or the third-party
  `npm create @mnaoumov/obsidian-plugin`.
- Gitignore `node_modules`. After changing anything in `js/`, check that the website still works.
- Follow [AGENTS.md](../AGENTS.md) before committing. When this was written, the working tree already held the
  user's own staged and untracked files; keep those out of plugin commits.
- Record surprising decisions in [ARCHITECTURE.md](../ARCHITECTURE.md).

## Step 1: what was built

Code in `src/`, build and tests described in [README.md](README.md). Decisions are in
[ARCHITECTURE.md](../ARCHITECTURE.md#obsidian-plugin).

Choices on the open questions:

- Pack: the site's own files, uncompressed, in `<plugin>/pack/` (about 70 files, 30 MB): emoji, symbols, OpenMoji,
  Maki. `installed.json` is written last. An interrupted download starts over.
- Explorer on iPhone: a tall modal (`Platform.isPhone`); iPad and Mac get a right-sidebar view.
- Credits sit under the explorer's preview and in the plugin's settings tab.
- Added: an "Insert ice block" command, and recents (a bare `{`), stored in `data.json`.

**Tried by the user on iPhone (2026-12-23): works.** They edited the test note with both `{` autocomplete and the
explorer. Not specifically reported on: whether the pack stays out of Sync, light and dark mode, Reading view versus
Live Preview, and Tab / Shift+Enter in suggestions on the Mac.

Open UX question: the explorer's ⌫ feels a little destructive, since it can delete text the user didn't just insert.
Experiment before deciding.

Known gap: reading-mode blocks don't show credits.

## Step 2: what was built

All sets (16, ~79,400 glyphs, 377 files, 115 MB, stored uncompressed), resumable and cancellable download,
update check, format 1 upgrade that reuses its shards. Design: [ARCHITECTURE.md](../ARCHITECTURE.md#obsidian-plugin).
The settings tab shows pack size, glyph count, load time and last search time.

Measured on the Mac, headless Chromium (`MEASURE=1 npm test`); step 1's four sets in brackets:

| | all sets | step 1 sets |
|---|---|---|
| Registry load | 290 ms (longest stall 85 ms) | 85 ms |
| Heap after load | 53 MB | 10 MB |
| Search keystroke in the explorer, median / max | 15 / 28 ms | 6 / 22 ms |
| Open the explorer's grid | 100 ms | 70 ms |

Changes to `js/glyphs.js` (also used by the site) halved all-sets load time and heap (in Node: 580 → 260 ms,
136 → 78 MB) and search's worst case (52 → 28 ms).

To do / check on the iPhone: the upgrade and its time, the speed line in settings, and scrolling far through a big
set (headless scroll timings are too noisy to say anything). Hashes reach the plugin only after this is pushed and
deployed.
