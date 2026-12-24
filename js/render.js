// Renders tokens (from parse.js) to DOM, and to plain Unicode text for export.
import { toFullwidth, PLUS, COMMA } from './parse.js';
import { inlineInto } from './inline-svg.js';
import { graphemes } from './glyphs.js';

const ZWJ = '\u200d', VS16 = '\ufe0f', VS15 = '\ufe0e';
const TONES = { tone1: 0x1f3fb, tone2: 0x1f3fc, tone3: 0x1f3fd, tone4: 0x1f3fe, tone5: 0x1f3ff };
const GENDER = { woman: '\u2640', female: '\u2640', man: '\u2642', male: '\u2642' };
const SIZES = { small: 0.66, big: 1.5, huge: 2 };

// Parse modifier words into a style description. Unknown words are reported, not fatal.
export function readMods(mods) {
  const m = { transforms: [], scale: 1, colour: '', gender: '', tone: 0, unknown: [] };
  for (const w of mods) {
    let r;
    if ((r = w.match(/^r(-?\d+(?:\.\d+)?)$/))) m.transforms.push(`rotate(${r[1]}deg)`);
    else if (w === 'fh' || w === 'flipx' || w === 'mirror') m.transforms.push('scaleX(-1)');
    else if (w === 'fv' || w === 'flipy') m.transforms.push('scaleY(-1)');
    else if (SIZES[w]) m.scale = SIZES[w];
    else if ((r = w.match(/^x(\d+(?:\.\d+)?)$/))) m.scale = parseFloat(r[1]);
    else if (GENDER[w]) m.gender = GENDER[w];
    else if (TONES[w]) m.tone = TONES[w];
    else if (/^#[0-9a-f]{3,8}$/i.test(w) || CSS.supports('color', w)) m.colour = w;
    else m.unknown.push(w);
  }
  return m;
}

// Apply emoji-sequence modifiers (skin tone after the first code point, gender via ZWJ).
export function emojiChar(char, m) {
  if (!char) return char;
  let cps = [...char];
  if (m.tone) cps = cps.filter(c => !/\p{Emoji_Modifier}/u.test(c));  // replace a tone already there
  if (m.tone) cps.splice(1, cps[1] === VS16 ? 1 : 0, String.fromCodePoint(m.tone));
  let s = cps.join('');
  if (m.gender) s += ZWJ + m.gender + VS16;
  return s;
}

export function renderTokens(tokens, registry, { fullwidth = true } = {}) {
  const frag = document.createDocumentFragment();
  const stack = [];  // open <a>/<ruby>/<rt> elements; content is appended to the innermost
  const add = n => (stack.length ? stack[stack.length - 1].el : frag).append(n);
  // Characters that are text glyphs (a pasted 🍎 or →) get the same tooltip as {apple}; the rest is plain text.
  const addText = (text, inRt) => {
    let buf = '';
    const flush = () => { if (buf) add(fullwidth && !inRt ? toFullwidth(buf) : buf); buf = ''; };
    for (const ch of graphemes(text)) {
      const g = !inRt && registry.forChar(ch);
      if (!g) { buf += ch; continue; }
      flush();
      const s = document.createElement('span'); s.className = 'ch'; s.textContent = ch;
      s.title = `${ch}  ${g.name} (From: ${g.source})`;
      add(s);
    }
    flush();
  };
  for (const t of tokens) {
    if (t.type === 'tag') {
      if (!t.close) {
        const el = t.tag === 'rt' && !stack.some(s => s.tag === 'ruby') ? null : makeTag(t);
        if (!el) { add(t.raw); continue; }  // unsafe href, or <rt> outside <ruby>: show as text
        add(el); stack.push({ tag: t.tag, el });
      } else if (stack.some(s => s.tag === t.tag)) {
        while (stack.pop().tag !== t.tag);
      } else add(t.raw);
      continue;
    }
    const inRt = stack.some(s => s.tag === 'rt');
    if (t.type === 'text') { addText(t.text, inRt); continue; }
    const glyphs = t.parts.map(p => registry.get(p.id));
    if (!glyphs.length || glyphs.some(g => !g)) {
      // While glyph sets are still arriving, a missing id may just not be loaded yet: show it quietly.
      const u = document.createElement('span'); u.className = registry.loading ? 'unknown pending' : 'unknown';
      u.textContent = `{${t.spec}}`;
      u.title = registry.loading ? 'Loading glyphs…' : 'Unknown glyph id'; add(u); continue;
    }
    const mods = t.parts.map(p => readMods(p.mods));
    const unknown = mods.flatMap(m => m.unknown);
    const box = document.createElement('span'); box.className = 'g';
    // Screen readers get the names only; inline SVGs and masks have no text, and a title on a span isn't read.
    box.setAttribute('role', 'img');
    box.setAttribute('aria-label', glyphs.map(g => g.name).join(', '));
    box.title = `{${t.spec}}  ${glyphs.map(g => g.name).join(' + ')}`;
    if (unknown.length) { box.classList.add('badmod'); box.title += `\nunknown modifiers: ${unknown.join(' ')}`; }
    // Always last, since the spec only names the source when it was needed to disambiguate.
    box.title += ` (From: ${[...new Set(glyphs.map(g => g.source))].join(' + ')})`;
    // A big glyph gets room around it; the largest one in the box decides how much.
    const scale = Math.max(...mods.map(m => m.scale));
    if (scale !== 1) box.style.margin = `0 ${(scale - 1) / 2}em`;
    // {a+b}: a is drawn on top of b (so {prohibited+pile-of-poo} reads "no poo").
    // {a,a,a}: shrink, first at lower left, each later one up and to the right, drawn over the previous.
    const n = glyphs.length, pile = t.spread && n > 1;
    const k = n === 2 ? 0.72 : n === 3 ? 0.6 : 0.5, travel = 1 - k;
    glyphs.forEach((g, i) => {
      const m = mods[i], l = layer(g, m, true), tf = [...m.transforms];
      if (m.scale !== 1) tf.unshift(`scale(${m.scale})`);
      if (pile) {
        const d = (i / (n - 1) - 0.5) * travel;
        tf.unshift(`translate(${d}em, ${-d}em) scale(${k})`);
      }
      if (tf.length) l.style.transform = tf.join(' ');
      l.style.zIndex = pile ? i + 1 : n - i;
      box.append(l);
    });
    for (const l of box.children) l.setAttribute('aria-hidden', 'true');  // the box's label speaks for them
    add(box);
  }
  return frag;
}

const SAFE_HREF = /^(https?:|mailto:)/i;
function makeTag(t) {
  if (t.tag === 'a') {
    if (!SAFE_HREF.test(t.href.trim())) return null;
    const a = document.createElement('a');
    a.href = t.href.trim(); a.target = '_blank'; a.rel = 'noopener noreferrer'; a.title = a.href;
    return a;
  }
  return document.createElement(t.tag);  // ruby, rt
}

// A host that can't hand SVG URLs to CSS or <img> (the Obsidian plugin) supplies the artwork itself:
// load(el, glyph, inline) fills the element, whenever it can.
let artLoader = null;
export const setArtLoader = load => { artLoader = load; };
export const hasArtLoader = () => !!artLoader;

// inline: draw monochrome SVGs as inline <svg> (the story preview; see inline-svg.js) rather than a CSS mask.
export function layer(g, m = { colour: '' }, inline = false) {
  const el = document.createElement('span');
  if (!g.svg && !g.char && g.crop) {  // no replacement glyph yet: show the Xu Bing crop
    el.className = 'layer crop';
    const im = new Image(); im.src = g.crop; im.alt = g.name; el.append(im);
    return el;
  }
  if (g.svg && artLoader) {
    el.className = g.multicolor ? 'layer img' : 'layer svg';
    if (m.colour && !g.multicolor) { el.style.background = m.colour; el.style.color = m.colour; }
    artLoader(el, g, inline);
    return el;
  }
  if (g.svg && g.multicolor) {  // colour artwork (e.g. OpenMoji colour): an image, colour modifiers don't apply
    el.className = 'layer img';
    const im = new Image(); im.src = g.svg; im.alt = g.name; el.append(im);
    return el;
  }
  if (g.svg) {
    el.className = 'layer svg';
    el.style.setProperty('--src', `url("${g.svg}")`);
    if (m.colour) { el.style.background = m.colour; el.style.color = m.colour; }
    if (inline) inlineInto(el, g.svg);
  } else {
    el.className = 'layer';
    let c = emojiChar(g.char, m);
    // A colour asks for the monochrome (text) presentation so the colour can apply.
    if (m.colour) { el.style.color = m.colour; c = c.replace(VS16, '') + VS15; }
    el.textContent = c || '?';
  }
  return el;
}

// Rewrite text-glyph names as their characters: "{rightwards-arrow}" → "→", "{red-apple:big}" → "{🍎:big}",
// "{heart:red+no-entry}" → "{❤️:red+⛔}". A lone glyph whose only modifiers are skin tone or
// gender becomes the emoji sequence itself: "{🧑:tone5}" → "🧑🏿". Names of SVG glyphs, unknown names, {sp} and {{ }} escapes are kept.
export function namesToChars(text, registry) {
  return text.replace(/\{\{|\}\}|\{([^{}\n]+)\}/g, (all, inner) => {
    if (inner === undefined || /^\s*(sp|nbsp)\s*$/i.test(inner)) return all;
    const spread = COMMA.test(inner);
    let changed = false;
    const parts = inner.split(spread ? COMMA : PLUS).map(part => {
      const colon = part.indexOf(':'), raw = colon < 0 ? part : part.slice(0, colon);
      const id = raw.trim(), g = registry.get(id);
      if (!g || !g.char || g.svg || registry.forChar(g.char) !== g || id === g.char) return part;
      changed = true; return g.char + part.slice(raw.length);
    });
    if (parts.length === 1) {
      const [raw, ...rest] = inner.split(':');
      const mods = rest.join(':').split(/\s+/).filter(Boolean);
      if (mods.length && mods.every(w => TONES[w] || GENDER[w])) {
        const g = registry.get(raw.trim());
        if (g?.char && !g.svg) return emojiChar(g.char, readMods(mods));
      }
    }
    if (!changed) return all;
    if (parts.length === 1 && !inner.includes(':')) return parts[0];
    return `{${parts.join(spread ? ',' : '+')}}`;
  });
}

// Plain-text export: Unicode where possible, {spec} for glyphs that only exist as SVG.
export function tokensToText(tokens, registry, { fullwidth = true } = {}) {
  return tokens.map(t => {
    if (t.type === 'tag') return t.raw;
    if (t.type === 'text') return fullwidth ? toFullwidth(t.text) : t.text;
    const g = t.parts.length === 1 && registry.get(t.parts[0].id);
    if (g?.char) return emojiChar(g.char, readMods(t.parts[0].mods));
    return `{${t.spec}}`;
  }).join('');
}
