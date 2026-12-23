# Future work

## OpenMoji colour glyphs in dark mode

OpenMoji's colour artwork is drawn for light backgrounds. Its black lines disappear in dark mode wherever
they aren't backed by a fill: `{openmoji/wine-glass}`, `{openmoji/tumbler-glass}`, `{openmoji/cocktail-glass}`.

**We're hoping this gets fixed upstream** and aren't patching it here. It's tracked in
[openmoji#31](https://github.com/hfg-gmuend/openmoji/issues/31), with related work in
[openmoji#231](https://github.com/hfg-gmuend/openmoji/issues/231). Both were open as of December 2026.

It needs artistic judgement and real redrawing, not surface tweaks, which is why upstream has spent so long
on it. We tried:

- **CSS filters** (a light halo, or invert plus hue-rotate): lines looked doubled, or colours changed.
- **One replacement colour for black** (light or mid grey): black does several jobs (edge, separator,
  detail, contrast against a fill), and no single colour suits them all.
- **Having small models edit each SVG** (Haiku and Sonnet, 25 sample glyphs): results were inconsistent and
  often unattractive.

Workarounds for now:

- Use the single-colour version, which follows the text colour and takes colour modifiers:
  `{openmoji/wine-glass-black}`.
- Use the system emoji (`🍷`), which usually reads well on dark backgrounds.
