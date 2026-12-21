// Glyph registry: loads every source listed in data/sources.json and indexes it for lookup and search.
// Paths in sources.json (url, crops) are relative to sources.json; svg paths are relative to the source file.
// A source file is a JSON array (or JSONL) of records with at least {id, name}; optional fields:
// description, keywords|tags, category, subcategory, unicode ("U+1F373 🍳"), char, svg (path relative to
// the source file), seen [{cell,part}] (Xu Bing crops).

export class Registry {
  constructor() { this.all = []; this.byKey = new Map(); this.sources = []; }

  async load(manifestUrl) {
    const base = new URL(manifestUrl, location.href);
    // data/bundles.json only exists when scripts/bundle_svgs.py has run (the Pages deploy); see ARCHITECTURE.md.
    const bundlesUrl = new URL('bundles.json', base);
    const bundlesP = fetch(bundlesUrl).then(r => r.ok ? r.json() : null).catch(() => null);
    const manifest = await (await fetch(base)).json();
    // Fetch every source in parallel (sequential round trips dominated load time), then add in manifest order
    // so "first source wins a bare id" still holds.
    const loaded = await Promise.all(manifest.map(async src => {
      const url = new URL(src.url, base);
      try {
        const text = await (await fetch(url)).text();
        const records = text.trimStart().startsWith('[') ? JSON.parse(text)
          : text.split('\n').filter(l => l.trim()).map(l => JSON.parse(l));
        return { src, url, records };
      } catch (e) { console.warn('source failed', src.id, e); return null; }
    }));
    const bundles = await bundlesP;
    for (const l of loaded) {
      if (!l) continue;
      l.src.base = base.href; this.sources.push(l.src);
      const b = bundles?.[l.src.id];
      l.records.forEach((r, i) => {
        const g = normalize(r, l.src, l.url), c = b?.of.charCodeAt(i);
        // The JSON shard holding this glyph's SVG (keys are paths from the site root, i.e. the parent of data/)
        if (g.svg && c >= 0x100) g.shard = { url: new URL(`../${b.urls[c - 0x100]}`, bundlesUrl).href, root: new URL('..', bundlesUrl).href };
        this.add(g);
      });
    }
    return this;
  }

  add(g) {
    this.all.push(g);
    this.byKey.set(`${g.source}/${g.id}`, g);
    if (!this.byKey.has(g.id)) this.byKey.set(g.id, g); // bare id: first source in the manifest wins
  }

  get(key) { return this.byKey.get(key); }

  search(query, limit = 40) {
    const terms = query.toLowerCase().split(/[\s-]+/).filter(Boolean);
    if (!terms.length) return [];
    const scored = [];
    for (const g of this.all) {
      let s = 0;
      for (const t of terms) {
        if (g.id === t) s += 6;
        else if (g.id.startsWith(t)) s += 4;
        else if (g.words.has(t)) s += 3;
        else if (g.hay.includes(t)) s += 1;
        else { s = -1; break; }
      }
      if (s > 0) scored.push([s + (g.char || g.svg ? 0.5 : 0), g]);
    }
    scored.sort((a, b) => b[0] - a[0] || a[1].id.length - b[1].id.length);
    // Within a score, sources take turns, so one with dozens of "thinking-N" doesn't bury the others.
    const taken = new Map();
    for (const x of scored) {
      const key = `${x[0]} ${x[1].source}`, n = taken.get(key) || 0;
      taken.set(key, n + 1); x.push(n);
    }
    scored.sort((a, b) => b[0] - a[0] || a[2] - b[2]);
    return scored.slice(0, limit).map(x => x[1]);
  }
}

function normalize(r, src, url) {
  const keywords = r.keywords || r.tags || [];
  const g = {
    id: String(r.id), source: src.id, sourceLabel: src.label || src.id,
    name: r.name || r.id, description: r.description || '', keywords,
    category: r.category || src.label || src.id, subcategory: r.subcategory || r.collection || '',
    char: r.char || charFromUnicode(r.unicode),
    svg: r.svg ? new URL(r.svg, url).href : r.file ? new URL(r.file, url).href : '',
    crop: r.seen?.[0] && src.crops ? new URL(`${src.crops}${r.seen[0].cell}.png`, src.base).href : '',
    multicolor: !!r.multicolor,
    author: r.author || '', license: r.license || '', sourceUrl: r.source_url || '',
    kind: r.source_kind || (r.svg || r.file ? 'svg' : 'char'),
  };
  g.hay = [g.id, g.name, g.description, ...keywords, g.category, g.subcategory].join(' ').toLowerCase();
  g.words = new Set(g.hay.split(/[^a-z0-9]+/));
  return g;
}

export function charFromUnicode(u) {
  if (!u) return '';
  const hex = String(u).match(/U\+([0-9A-Fa-f]{4,6})/g);
  if (!hex) return '';
  try { return hex.map(h => String.fromCodePoint(parseInt(h.slice(2), 16))).join(''); } catch { return ''; }
}
