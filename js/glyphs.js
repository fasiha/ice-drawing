// Glyph registry: loads every source listed in data/sources.json and indexes it for lookup and search.
// Paths in sources.json (url, crops) are relative to sources.json; svg paths are relative to the source file.
// A source file is a JSON array (or JSONL) of records with at least {id, name}; optional fields:
// description, keywords|tags, category, subcategory, unicode ("U+1F373 🍳"), char, svg (path relative to
// the source file), seen [{cell,part}] (Xu Bing crops).

// Sources arrive in any order; the registry fires 'change' as each one is added and sets loading = false
// (and resolves `ready`) when all are in. A bare id still resolves by manifest priority, not arrival order.
export class Registry extends EventTarget {
  constructor() { super(); this.all = []; this.byKey = new Map(); this.sources = []; this.loading = true; this.bySource = []; this.byChar = new Map(); }

  // Resolves once the manifests are read (fast); glyphs then arrive in the background, see `ready`.
  // `get` and `page` let another host (the Obsidian plugin) serve the same files from somewhere else.
  async load(manifestUrl, { get = url => fetch(url), page = globalThis.location?.href } = {}) {
    const base = new URL(manifestUrl, page);
    // data/bundles.json only exists when scripts/bundle_svgs.py has run (the Pages deploy); see ARCHITECTURE.md.
    const bundlesUrl = new URL('bundles.json', base);
    const bundlesP = get(bundlesUrl).then(r => r.ok ? r.json() : null).catch(() => null);
    const manifest = await (await get(base)).json();
    const bundles = await bundlesP;
    this.ready = Promise.all(manifest.map(async (src, prio) => {
      const url = new URL(src.url, base);
      let records, text;
      try {
        text = await (await get(url)).text();
        records = text.trimStart().startsWith('[') ? JSON.parse(text)
          : text.split('\n').filter(l => l.trim()).map(l => JSON.parse(l));
      } catch (e) { console.warn('source failed', src.id, e); return; }
      src.base = base.href; src.prio = prio;
      // A shard index for a different version of this source's file (stale bundles) is ignored: file by file.
      const b = bundles?.[src.id]?.len === text.length ? bundles[src.id] : null, glyphs = records.map((r, i) => {
        const g = normalize(r, src, url), c = b?.of.charCodeAt(i);
        g.prio = prio;
        // The JSON shard holding this glyph's SVG (keys are paths from the site root, i.e. the parent of data/)
        if (g.svg && c >= 0x100) g.shard = { url: new URL(`../${b.urls[c - 0x100]}`, bundlesUrl).href, root: new URL('..', bundlesUrl).href };
        return g;
      });
      this.bySource[prio] = { src, glyphs };
      for (const g of glyphs) this.index(g);
      this.sources = this.bySource.filter(Boolean).map(x => x.src);
      this.all = this.bySource.filter(Boolean).flatMap(x => x.glyphs);
      this.dispatchEvent(new Event('change'));
    })).then(() => { this.loading = false; this.dispatchEvent(new Event('change')); return this; });
    return this;
  }

  index(g) {
    this.byKey.set(`${g.source}/${g.id}`, g);
    const prev = this.byKey.get(g.id);  // bare id: the first source in the manifest wins
    if (!prev || prev.prio > g.prio) this.byKey.set(g.id, g);
    // Text glyphs (emoji, Unicode symbols) can also be written as the character itself, in the text or as an id.
    if (g.char && !g.svg && !isAscii(g.char)) {
      const k = charKey(g.char), p = this.byChar.get(k);
      if (!p || p.prio > g.prio) this.byChar.set(k, g);
    }
  }

  // The text glyph a character (one grapheme) stands for: exact, else ignoring a skin tone. ASCII never matches.
  forChar(ch) {
    if (!ch || isAscii(ch)) return undefined;
    const k = charKey(ch);
    return this.byChar.get(k) ?? this.byChar.get(k.replace(TONE, ''));
  }

  get(key) { return this.byKey.get(key) ?? this.forChar(key); }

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

// Characters compare without variation selectors (text vs emoji presentation is the writer's choice).
const charKey = ch => ch.replace(/[\ufe0e\ufe0f]/g, '');
const TONE = /[\u{1f3fb}-\u{1f3ff}]/gu;
const isAscii = s => /^[\x00-\x7f]*$/.test(s);
const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
export const graphemes = s => Array.from(segmenter.segment(s), x => x.segment);

// What to write for a picked glyph: the character itself for text glyphs, else {source/id}. Picture glyphs always
// carry their source: a bare id resolves by which sources are present, and that differs between deployments
// (e.g. the local-only Noun Project set), so the same text could draw differently. asName forces the {id} form;
// a text glyph's name stays bare when it is the one the bare name resolves to.
export function glyphRef(registry, g, asName = false) {
  if (!asName && g.char && !g.svg && registry.forChar(g.char) === g) return { char: g.char };
  const text = g.char && !g.svg;
  return { id: text && registry.get(g.id) === g ? g.id : `${g.source}/${g.id}` };
}
