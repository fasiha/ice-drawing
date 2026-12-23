# Ice Drawing for Obsidian (prototype)

```ice
{maki/cafe} 🍎 → {openmoji/ice}
```

- `ice` code blocks render in Reading view and Live Preview (syntax: [main README](../README.md)).
- Type `{` and a word inside a block for suggestions (Shift+Enter writes `{name}` for emoji and symbols).
- Commands: **Open glyph explorer**, **Insert ice block**, **Download glyph pack**, **Check for glyph updates**,
  **Cancel glyph download**.

## Glyph pack

Every glyph set of the website (except the local-only Noun Project), about 115 MB, downloaded once per device.
A cancelled or interrupted download continues where it stopped; keep Obsidian in the foreground on a phone.
Checking for updates fetches only what changed. The settings tab shows progress, pack size and load and search times.

## Build and install

```sh
npm install
npm run build   # dist/main.js, manifest.json, styles.css
npm test        # headless, needs the agent-browser CLI; SITE=1 also smoke-tests the website,
                # MEASURE=1 also times loading, search and browsing
```

Copy the three files in `dist/` to `<vault>/.obsidian/plugins/ice-drawing/`, enable the plugin, and download the
glyph pack (once per device).
