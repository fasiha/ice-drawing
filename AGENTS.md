# Ice Drawing

A static web app for composing texts out of pictograms, emoji and icons, in the spirit of Xu Bing's
*Book from the Ground*.

- [README.md](README.md): usage, setup, and running locally
- [ARCHITECTURE.md](ARCHITECTURE.md): architectural decisions and their reasons (add new ones here)
- [sources/SOURCES.md](sources/SOURCES.md): the glyph sources

**Before every commit, run `python3 scripts/bundle_svgs.py`** and include any changes to `bundles/` and
`data/bundles.json` in the commit. It's quick and safe to run when nothing changed.
