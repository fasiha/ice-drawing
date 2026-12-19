// Browse panel: source → category → subcategory tree, a glyph grid, search, and a detail strip.
import { layer } from './render.js';

const PAGE_CELLS = 600;

export function attachBrowser({ input, tree, grid, detail }, registry, onPick) {
  let filter = null; // {source, category, subcategory}

  // Three levels, like the macOS Character Viewer: source › category › subcategory.
  // Only the path to the current selection is expanded.
  function buildTree() {
    const by = new Map();
    for (const g of registry.all) {
      const s = by.get(g.sourceLabel) || new Map(); by.set(g.sourceLabel, s);
      const c = s.get(g.category) || new Set(); s.set(g.category, c);
      c.add(g.subcategory);
    }
    tree.replaceChildren();
    for (const [src, cats] of by) {
      const sb = btn(src, { sourceLabel: src }, 'src');
      sb.title = registry.sources.find(s => s.label === src)?.blurb ?? '';  // native tooltip; works everywhere
      tree.append(sb);
      if (filter?.sourceLabel !== src) continue;
      const catNames = [...cats.keys()];
      for (const cat of catNames) {
        if (catNames.length > 1) tree.append(btn(cat, { sourceLabel: src, category: cat }, 'cat'));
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
  function more() {
    grid.append(...shown.slice(grid.childElementCount, grid.childElementCount + PAGE_CELLS).map(cell));
  }
  grid.addEventListener('scroll', () => {
    if (grid.scrollTop + grid.clientHeight > grid.scrollHeight - 200) more();
  }, { passive: true });

  function show() {
    const q = input.value.trim();
    let list = q ? registry.search(q, Infinity)
      : filter ? registry.all.filter(g => g.sourceLabel === filter.sourceLabel &&
        (!filter.category || g.category === filter.category) && (!filter.subcategory || g.subcategory === filter.subcategory))
      : registry.all;
    shown = list;
    grid.replaceChildren();
    grid.scrollTop = 0;
    more();
  }

  function cell(g) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'cell';
    b.title = `${g.id} · ${g.name}`;
    if (g.char || g.svg) b.append(layer(g));
    else if (g.crop) { const im = new Image(); im.src = g.crop; im.alt = g.name; im.loading = 'lazy'; b.append(im); }
    else { const s = document.createElement('span'); s.className = 'noart'; s.textContent = g.id; b.append(s); }
    b.onclick = () => onPick(g);
    b.onmouseenter = b.onfocus = () => describe(g);
    return b;
  }

  function describe(g) {
    detail.replaceChildren();
    if (g.crop) { const im = new Image(); im.src = g.crop; im.alt = 'reference crop'; detail.append(im); } else detail.append(document.createElement('span'));
    const t = document.createElement('div');
    t.innerHTML = '<b></b><div class="d"></div><div class="k"></div>';
    t.querySelector('b').textContent = `{${g.id}}  ${g.name}`;
    t.querySelector('.d').textContent = [g.description, `${g.category}${g.subcategory ? ' › ' + g.subcategory : ''}`, g.sourceLabel].filter(Boolean).join(' · ');
    t.querySelector('.k').textContent = g.keywords.join(', ');
    detail.append(t);
  }

  input.addEventListener('input', show);
  buildTree(); show();
}
