// Browse panel: source → category → subcategory tree, a glyph grid, search, and a detail strip.
import { layer, hasArtLoader } from './render.js';
import { track } from './progress.js';

const PAGE_CELLS = 600, SEARCH_CELLS = 100;  // search results are scattered, so fewer at a time
// A bundle not yet loaded is fetched for a page only if it holds at least this many of the page's glyphs;
// the rest load file by file. (A bundle is ~40–150 KB gzipped, one SVG ~0.3–1 KB: on GitHub Pages request
// count, not bytes, is what's slow, but a bundle for one or two glyphs is still a waste.)
const MIN_SHARD_HITS = 8;

// SVG bundles (see scripts/bundle_svgs.py): one JSON fetch per shard of a few hundred glyphs, instead of one
// request per glyph. Each SVG becomes a blob: URL, used exactly like the file's own URL. SVGs not taken from a
// bundle are fetched the same way, one file each, so every grid download is counted by the progress indicator.
const shards = new Map();  // shard url -> Promise<Map(absolute svg url -> blob url)>
function loadShard({ url, root }) {
  if (!shards.has(url)) shards.set(url, fetch(url).then(r => { if (!r.ok) throw r.status; return r.json(); }).then(o => new Map(
    Object.entries(o).map(([k, svg]) => [new URL(k, root).href, URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))])))
    .catch(e => { console.warn('bundle failed', url, e); return new Map(); }));
  return shards.get(url);
}
const files = new Map();  // svg url -> Promise<blob url>
function loadFile(url) {
  if (!files.has(url)) files.set(url, fetch(url).then(r => { if (!r.ok) throw r.status; return r.blob(); })
    .then(b => URL.createObjectURL(new Blob([b], { type: 'image/svg+xml' }))).catch(() => url));
  return files.get(url);
}

export function attachBrowser({ input, tree, grid, detail }, registry, onPick) {
  let filter = null; // {source, category, subcategory}

  // A set or category lists its glyphs in tree order (category, then subcategory, each in order of first
  // appearance), not file order, so every view is one contiguous run, matching scripts/bundle_svgs.py's shards.
  let treeRank = new Map();
  function rankTree() {
    treeRank = new Map();
    const cats = new Map();  // "source\0category" -> [category index, Map(subcategory -> index)]
    const rank = [];
    registry.all.forEach((g, i) => {
      const ck = `${g.source}\0${g.category}`;
      if (!cats.has(ck)) cats.set(ck, [cats.size, new Map()]);
      const [ci, subs] = cats.get(ck);
      if (!subs.has(g.subcategory)) subs.set(g.subcategory, subs.size);
      rank.push([ci, subs.get(g.subcategory), i, g]);
    });
    rank.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]).forEach((x, i) => treeRank.set(x[3], i));
  }

  function buildTree() {
    const by = new Map();
    const artists = new Map();  // Noun Project section (one icon set) -> its artist
    for (const g of registry.all) {
      if (g.source === 'nounproject' && g.author) artists.set(g.category, g.author);
      const s = by.get(g.sourceLabel) || new Map(); by.set(g.sourceLabel, s);
      const c = s.get(g.category) || new Set(); s.set(g.category, c);
      c.add(g.subcategory);
    }
    const npLabel = registry.sources.find(s => s.id === 'nounproject')?.label;
    tree.replaceChildren();
    for (const [src, cats] of by) {
      const sb = btn(src, { sourceLabel: src }, 'src');
      sb.title = registry.sources.find(s => s.label === src)?.blurb ?? '';  // native tooltip; works everywhere
      tree.append(sb);
      if (filter?.sourceLabel !== src) continue;
      const catNames = [...cats.keys()];
      for (const cat of catNames) {
        const artist = src === npLabel && artists.get(cat);
        if (catNames.length > 1) tree.append(btn(artist ? `${cat} (by ${artist})` : cat, { sourceLabel: src, category: cat }, 'cat'));
        if (filter.category !== cat && catNames.length > 1) continue;
        for (const sub of cats.get(cat)) if (sub && sub !== cat)
          tree.append(btn(sub, { sourceLabel: src, category: cat, subcategory: sub }, 'sub'));
      }
    }
  }

  const same = (a, b) => !!a && !!b && a.sourceLabel === b.sourceLabel && a.category === b.category && a.subcategory === b.subcategory;

  function btn(label, f, cls) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.className = cls;
    b.setAttribute('aria-current', same(f, filter));
    b.onclick = () => { filter = same(f, filter) && !f.category ? null : f; input.value = ''; buildTree(); show(); revealCurrent(); };
    return b;
  }

  // When the tree is a sideways strip (narrow browser), keep the chosen entry and its children in view.
  function revealCurrent() {
    const b = tree.querySelector('[aria-current="true"]');
    if (b && tree.scrollWidth > tree.clientWidth) tree.scrollLeft = b.offsetLeft - tree.offsetLeft - 10;
    grid.scrollTop = 0;
  }

  // The grid renders in pages, adding the next one as the user scrolls near the bottom.
  let shown = [];
  let pageSize = PAGE_CELLS;
  function more() {
    const page = shown.slice(grid.childElementCount, grid.childElementCount + pageSize);
    const count = new Map();
    for (const g of page) if (g.shard) count.set(g.shard.url, (count.get(g.shard.url) || 0) + 1);
    const use = new Set([...count].filter(([url, n]) => shards.has(url) || n >= MIN_SHARD_HITS).map(x => x[0]));
    const waits = new Map();  // promise -> glyphs waiting on it, for the progress indicator
    grid.append(...page.map(g => {
      if (!g.svg || hasArtLoader()) return cell(g);
      const b = cell(g, false);  // art arrives with its bundle or file; until then the cell is empty
      const p = g.shard && use.has(g.shard.url) ? loadShard(g.shard).then(m => m.get(g.svg) || loadFile(g.svg)) : loadFile(g.svg);
      waits.set(p, (waits.get(p) || 0) + 1);
      p.then(svg => b.prepend(layer({ ...g, svg })));
      return b;
    }));
    for (const [p, n] of waits) track(p, n);
  }

  grid.addEventListener('scroll', () => {
    if (grid.scrollTop + grid.clientHeight > grid.scrollHeight - 200) more();
  }, { passive: true });

  function show() {
    const q = input.value.trim();
    let list = q ? registry.search(q, Infinity)
      : filter ? registry.all.filter(g => g.sourceLabel === filter.sourceLabel &&
        (!filter.category || g.category === filter.category) && (!filter.subcategory || g.subcategory === filter.subcategory))
        .sort((a, b) => treeRank.get(a) - treeRank.get(b))
      : registry.all;
    shown = list; pageSize = q ? SEARCH_CELLS : PAGE_CELLS;
    grid.replaceChildren();
    grid.scrollTop = 0;
    more();
  }

  function cell(g, art = true) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'cell';
    b.title = `${g.id} · ${g.name}`;
    if (g.char || g.svg) { if (art) b.append(layer(g)); }
    else if (g.crop) { const im = new Image(); im.src = g.crop; im.alt = g.name; im.loading = 'lazy'; b.append(im); }
    else { const s = document.createElement('span'); s.className = 'noart'; s.textContent = g.id; b.append(s); }
    b.onclick = e => onPick(g, e.shiftKey);
    b.onmouseenter = b.onfocus = () => describe(g);
    return b;
  }

  function describe(g) {
    detail.replaceChildren();
    detail.scrollTop = 0;
    if (g.crop) { const im = new Image(); im.src = g.crop; im.alt = 'reference crop'; detail.append(im); } else detail.append(document.createElement('span'));
    const t = document.createElement('div');
    t.innerHTML = '<b></b><div class="d"></div><div class="k"></div>';
    t.querySelector('b').textContent = `{${g.char && !g.svg ? g.id : `${g.source}/${g.id}`}}  ${g.name}`;
    t.querySelector('.d').textContent = [g.description, `${g.category}${g.subcategory ? ' › ' + g.subcategory : ''}`, g.sourceLabel].filter(Boolean).join(' · ');
    t.querySelector('.k').textContent = g.keywords.join(', ');
    detail.append(t);
  }

  input.addEventListener('input', show);
  rankTree(); buildTree(); show();
  // Glyph sets arrive in the background: refresh the tree, and the grid unless the user has scrolled into it.
  let pending = 0;
  registry.addEventListener('change', () => {
    if (pending) return;
    pending = requestAnimationFrame(() => {
      pending = 0; rankTree(); buildTree();
      if (grid.scrollTop < 50) show();
    });
  });
}
