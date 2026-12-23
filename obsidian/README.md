# Ice Drawing for Obsidian

Write in pictograms, emoji and icons inside your notes, on desktop and mobile. Put the text in an `ice` code block:

````markdown
```ice
{maki/cafe} 🍎 → {openmoji/ice}
```
````

The syntax is the [web app's](../README.md#how-to-write). The block is drawn as pictograms in Reading view, and in
Live Preview whenever the cursor is outside it. The rest of the note is left alone.

## Writing

- **Autocomplete:** inside a block, type `{` and a word, then pick a suggestion. A bare `{` offers recent glyphs.
  Emoji and symbols go in as the character itself; with a keyboard, Shift+Enter writes `{name}` instead.
- **Glyph explorer:** search or browse every set and insert at the cursor, several glyphs in a row. It shows a live
  preview of the block you're in, and has a ⌫ button.
- **Insert ice block** (a command) starts a new block.

**On desktop** (and iPad), open the explorer from the ribbon icon or the **Open glyph explorer** command. It sits
in the right sidebar, beside your note, and follows the cursor.

**On a phone**, run **Open glyph explorer** while editing a note; adding the command to the mobile toolbar makes it
one tap. The explorer covers the note, and the keyboard stays hidden unless you tap the search box. Close it to
go back to writing.

## Glyph pack

The first time, on each device, the plugin asks to download the glyphs (about 115 MB), then works offline. It has
every set on the website except the Noun Project. An interrupted download continues where it stopped; on a phone,
keep Obsidian in the foreground. The settings tab shows progress, checks for updates, and credits the artists.

## Install

The plugin isn't in Obsidian's community directory yet, so build it yourself:

```sh
npm install
npm run build
```

Copy the three files in `dist/` to `<vault>/.obsidian/plugins/ice-drawing/` and enable the plugin. Obsidian Sync can
carry it to your other devices: turn on syncing of installed and active community plugins on each.

## Development

`npm test` runs headless checks (needs the `agent-browser` CLI). `SITE=1` also smoke-tests the website, which shares
`../js/` with the plugin; `MEASURE=1` also times loading, search and browsing. Design decisions are in
[ARCHITECTURE.md](../ARCHITECTURE.md#obsidian-plugin).
