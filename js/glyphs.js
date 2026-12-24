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
  // `get` and `page` let another host (the Obsidian plugin) serve the same files from somewhere else. With `pause`,
  // sources are read and parsed one at a time with `await pause()` before each, so a slow device stays responsive.
  async load(manifestUrl, { get = url => fetch(url), page = globalThis.location?.href, pause } = {}) {
    const base = new URL(manifestUrl, page);
    // data/bundles.json only exists when scripts/bundle_svgs.py has run (the Pages deploy); see ARCHITECTURE.md.
    const bundlesUrl = new URL('bundles.json', base);
    const bundlesP = get(bundlesUrl).then(r => r.ok ? r.json() : null).catch(() => null);
    const manifest = await (await get(base)).json();
    const bundles = await bundlesP;
    const add = async (src, prio) => {
      const url = new URL(src.url, base);
      let records, text;
      try {
        text = await (await get(url)).text();
        records = text.trimStart().startsWith('[') ? JSON.parse(text)
          : text.split('\n').filter(l => l.trim()).map(l => JSON.parse(l));
      } catch (e) { console.warn('source failed', src.id, e); return; }
      src.base = base.href; src.prio = prio;
      // A shard index for a different version of this source's file (stale bundles) is ignored: file by file.
      const b = bundles?.[src.id]?.len === text.length ? bundles[src.id] : null;
      // The JSON shards holding the SVGs (keys are paths from the site root, i.e. the parent of data/)
      const root = b && new URL('..', bundlesUrl).href, shards = b?.urls.map(u => ({ url: new URL(`../${u}`, bundlesUrl).href, root }));
      const dir = new URL('.', url).href, glyphs = records.map((r, i) => {
        const g = normalize(r, src, url, dir), c = b?.of.charCodeAt(i);
        g.prio = prio;
        if (g.svg && c >= 0x100) g.shard = shards[c - 0x100];
        return g;
      });
      this.bySource[prio] = { src, glyphs };
      for (const g of glyphs) this.index(g);
      this.sources = this.bySource.filter(Boolean).map(x => x.src);
      this.all = this.bySource.filter(Boolean).flatMap(x => x.glyphs);
      this.dispatchEvent(new Event('change'));
    };
    let turn = Promise.resolve();
    this.ready = Promise.all(manifest.map(pause ? (src, prio) => turn = turn.then(pause).then(() => add(src, prio)) : add)).then(() => { this.loading = false; this.dispatchEvent(new Event('change')); return this; });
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

  // A toned emoji used as an id ({👶🏿+⏪}) finds the toneless glyph, but is drawn as typed.
  get(key) {
    const exact = this.byKey.get(key);
    if (exact) return exact;
    const g = this.forChar(key);
    return g && charKey(key).match(TONE) && !charKey(g.char).match(TONE) ? { ...g, char: key } : g;
  }

  search(query, limit = 40) {
    const terms = query.toLowerCase().split(/[\s-]+/).filter(Boolean);
    if (!terms.length) return [];
    // Matches are filed by score, then id length (shorter first), rather than sorted: one letter matches most of
    // ~80k glyphs, on every keystroke.
    const scores = new Map();  // score -> [glyphs with an id of length 1, of length 2, …]
    for (const g of this.all) {
      let s = 0;
      for (const t of terms) {
        if (g.id === t) s += 6;
        else if (g.id.startsWith(t)) s += 4;
        else {
          const at = g.hay.indexOf(t);
          if (at < 0) { s = -1; break; }
          s += hasWord(g.hay, t, at) ? 3 : 1;
        }
      }
      if (s <= 0) continue;
      if (g.char || g.svg) s += 0.5;
      let lengths = scores.get(s);
      if (!lengths) scores.set(s, lengths = []);
      (lengths[g.id.length] ??= []).push(g);
    }
    // Within a score, sources take turns, so one with dozens of "thinking-N" doesn't bury the others.
    const found = [];
    for (const s of [...scores.keys()].sort((a, b) => b - a)) {
      const taken = new Map(), rounds = [];
      for (const list of scores.get(s)) for (const g of list ?? []) {
        const n = taken.get(g.source) || 0;
        taken.set(g.source, n + 1); (rounds[n] ??= []).push(g);
      }
      for (const round of rounds) for (const g of round) found.push(g);
      if (found.length >= limit) break;
    }
    return found.length > limit ? found.slice(0, limit) : found;
  }
}

// A plain relative path appends to the folder; anything else (.., spaces, a full URL) is resolved properly.
// Far cheaper than new URL() for each of tens of thousands of records.
const PLAIN = /^[\w-][\w.-]*(\/[\w-][\w.-]*)*$/;
const fileUrl = (path, url, dir) => PLAIN.test(path) ? dir + path : new URL(path, url).href;

const shared = new Map();  // one copy of each string that repeats across thousands of records
const share = s => shared.get(s) ?? (shared.set(s, s), s);

function normalize(r, src, url, dir) {
  const keywords = r.keywords || r.tags || [];
  const g = {
    id: String(r.id), source: src.id, sourceLabel: src.label || src.id,
    name: r.name || r.id, description: r.description || '', keywords,
    category: share(r.category || src.label || src.id), subcategory: share(r.subcategory || r.collection || ''),
    char: r.char || charFromUnicode(r.unicode),
    svg: r.svg ? fileUrl(r.svg, url, dir) : r.file ? fileUrl(r.file, url, dir) : '',
    crop: r.seen?.[0] && src.crops ? new URL(`${src.crops}${r.seen[0].cell}.png`, src.base).href : '',
    multicolor: !!r.multicolor,
    author: share(r.author || ''), license: share(r.license || ''), sourceUrl: r.source_url || '',
    kind: r.source_kind || (r.svg || r.file ? 'svg' : 'char'),
  };
  g.hay = [g.id, g.name, g.description, ...keywords, g.category, g.subcategory, g.source, g.sourceLabel].join(' ').toLowerCase();
  return g;
}

export function charFromUnicode(u) {
  if (!u) return '';
  const hex = String(u).match(/U\+([0-9A-Fa-f]{4,6})/g);
  if (!hex) return '';
  try { return hex.map(h => String.fromCodePoint(parseInt(h.slice(2), 16))).join(''); } catch { return ''; }
}

// Whether t occurs in hay as a whole word (a run of a-z0-9), from its first occurrence `at`. Scanning costs far
// less memory than a set of words per glyph.
function hasWord(hay, t, at) {
  if (!/^[a-z0-9]+$/.test(t)) return false;
  for (; at >= 0; at = hay.indexOf(t, at + 1))
    if (!isWordChar(hay.charCodeAt(at - 1)) && !isWordChar(hay.charCodeAt(at + t.length))) return true;
  return false;
}
const isWordChar = c => (c >= 97 && c <= 122) || (c >= 48 && c <= 57);  // NaN past either end is not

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
