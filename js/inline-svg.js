// Monochrome SVG glyphs as inline <svg> painted in currentColor.
// The UI draws them as CSS masks over a currentColor square, but iOS Safari's "Full Page" PNG/PDF export
// ignores the mask and shows the square with the icon's own (black) artwork on top. Inline SVG survives it.
// Recolouring matches the mask exactly: a mask keeps only alpha, so every painted fill, stroke and gradient
// stop becomes currentColor, and only "none"/"transparent" stay unpainted.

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

  for (const el of [svg, ...svg.querySelectorAll('*')]) {
    for (const a of [...el.attributes]) {
      const n = a.name.toLowerCase();
      if (n.startsWith('on')) { el.removeAttribute(a.name); continue; }
      let v = a.value;
      if (PAINT.includes(n) && !keep(v)) v = 'currentColor';
      else if (n === 'style') v = recolourCss(v);
      else if ((n === 'href' || n === 'xlink:href') && v.startsWith('#') && ids.has(v.slice(1))) v = '#' + prefix + v.slice(1);
      v = fixRefs(v);
      if (v !== a.value) el.setAttribute(a.name, v);
    }
    if (el.nodeName === 'style') el.textContent = fixRefs(recolourCss(el.textContent));
  }
  // Unpainted shapes default to black fill: make that currentColor too.
  if (!svg.hasAttribute('fill')) svg.setAttribute('fill', 'currentColor');

  // Fit the 1em box like the mask did (centred, contained).
  if (!svg.hasAttribute('viewBox')) {
    const w = parseFloat(svg.getAttribute('width')), h = parseFloat(svg.getAttribute('height'));
    if (w > 0 && h > 0) svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  }
  svg.setAttribute('width', '100%'); svg.setAttribute('height', '100%');
  svg.setAttribute('aria-hidden', 'true');
  return svg.outerHTML;
}

function load(url) {
  if (!cache.has(url)) cache.set(url, fetch(url).then(r => r.ok ? r.text() : null).catch(() => null));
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
