// Monochrome SVG glyphs as inline <svg> painted in currentColor.
// The UI draws them as CSS masks over a currentColor square, but iOS Safari's "Full Page" PNG/PDF export
// ignores the mask and shows the square with the icon's own (black) artwork on top. Inline SVG survives it.
// Recolouring matches the mask exactly: a mask keeps only alpha, so every painted fill, stroke and gradient
// stop becomes currentColor, and only "none"/"transparent" stay unpainted.

import { track } from './progress.js';

const cache = new Map();  // url -> Promise<string | null>
let serial = 0;

const PAINT = ['fill', 'stroke', 'stop-color'];
const keep = v => /^\s*(none|transparent)\s*$/i.test(v);
const recolourCss = css => css.replace(/\b(fill|stroke|stop-color)\s*:\s*([^;}"]+)/gi,
  (all, prop, v) => keep(v) ? all : `${prop}:currentColor`);

export function prepareSvg(text) {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  const svg = doc.documentElement;
  if (svg.nodeName !== 'svg' || doc.querySelector('parsererror')) return null;
  for (const el of svg.querySelectorAll('script, foreignObject')) el.remove();

  // Ids must be unique in the page, and different icons reuse names like "a" or "clip0".
  const prefix = `ig${++serial}-`, ids = new Set();
  for (const el of svg.querySelectorAll('[id]')) { ids.add(el.id); el.id = prefix + el.id; }
  const fixRefs = v => ids.size ? v.replace(/url\(\s*(['"]?)#([^'")]+)\1\s*\)/g,
    (all, q, id) => ids.has(id) ? `url(#${prefix}${id})` : all) : v;

  // Artwork that builds its own alpha with a filter (AIGA: a luminance-to-alpha filter over a white backdrop, see
  // scripts/aiga_mask.py) must keep its colours, or the backdrop and cut-outs would be painted solid. Instead the
  // finished alpha is filled with currentColor by one more filter, which is exactly what the mask did.
  const filtered = !!svg.querySelector('filter');

  for (const el of [svg, ...svg.querySelectorAll('*')]) {
    for (const a of [...el.attributes]) {
      const n = a.name.toLowerCase();
      if (n.startsWith('on')) { el.removeAttribute(a.name); continue; }
      let v = a.value;
      if (filtered) { /* keep paints */ }
      else if (PAINT.includes(n) && !keep(v)) v = 'currentColor';
      else if (n === 'style') v = recolourCss(v);
      else if ((n === 'href' || n === 'xlink:href') && v.startsWith('#') && ids.has(v.slice(1))) v = '#' + prefix + v.slice(1);
      v = fixRefs(v);
      if (v !== a.value) el.setAttribute(a.name, v);
    }
    if (el.nodeName === 'style') el.textContent = fixRefs(filtered ? el.textContent : recolourCss(el.textContent));
  }
  if (filtered) {
    const NS = 'http://www.w3.org/2000/svg', mk = (tag, attrs) => {
      const e = doc.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e;
    };
    const f = mk('filter', { id: prefix + 'tint', x: '-50%', y: '-50%', width: '200%', height: '200%', 'color-interpolation-filters': 'sRGB' });
    f.append(mk('feFlood', { 'flood-color': 'currentColor' }), mk('feComposite', { in2: 'SourceGraphic', operator: 'in' }));
    const g = mk('g', { filter: `url(#${prefix}tint)` });
    g.append(...[...svg.childNodes].filter(n => n.nodeName !== 'defs' && n.nodeName !== 'style'));
    svg.append(f, g);
  } else if (!svg.hasAttribute('fill')) svg.setAttribute('fill', 'currentColor');  // unpainted shapes default to black

  // Fit the 1em box like the mask did (centred, contained).
  if (!svg.hasAttribute('viewBox')) {
    // Without a viewBox, user units are CSS px, so "1036pt" spans 1036 × 4/3 units.
    const UNIT = { '': 1, px: 1, pt: 4 / 3, pc: 16, mm: 96 / 25.4, cm: 96 / 2.54, in: 96 };
    const len = a => { const m = /^\s*([\d.]+)\s*([a-z]*)\s*$/i.exec(svg.getAttribute(a) || ''); return m ? m[1] * (UNIT[m[2].toLowerCase()] ?? NaN) : NaN; };
    const w = len('width'), h = len('height');
    if (w > 0 && h > 0) svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  }
  svg.setAttribute('width', '100%'); svg.setAttribute('height', '100%');
  svg.setAttribute('aria-hidden', 'true');
  return svg.outerHTML;
}

function load(url) {
  if (!cache.has(url)) cache.set(url, track(fetch(url).then(r => r.ok ? r.text() : null).catch(() => null)));
  return cache.get(url);
}

// Replace the mask on a .layer.svg element with inline SVG once it's loaded (the mask shows meanwhile).
export function inlineInto(el, url) {
  load(url).then(text => {
    const html = text && prepareSvg(text);  // fresh ids for each copy
    if (!html) return;
    el.innerHTML = html;
    el.classList.add('inline');
  });
}
