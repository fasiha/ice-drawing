# Ice Drawing for Obsidian (prototype)

```ice
{maki/cafe} 🍎 → {openmoji/ice}
```

- `ice` code blocks render in Reading view and Live Preview (syntax: [main README](../README.md)).
- Type `{` and a word inside a block for suggestions (Shift+Enter writes `{name}` for emoji and symbols).
- Commands: **Open glyph explorer**, **Download glyph pack**, **Insert ice block**.

## Build and install

```sh
npm install
npm run build   # dist/main.js, manifest.json, styles.css
npm test        # headless, needs the agent-browser CLI; SITE=1 also smoke-tests the website
```

Copy the three files in `dist/` to `<vault>/.obsidian/plugins/ice-drawing/`, enable the plugin, and download the
glyph pack (once per device).
