// Acknowledgements for the glyphs a composition actually uses, shown under the text in reading mode and print.
// Set-wide details (by, link, license, licenseUrl) come from data/sources.json; a record's own author,
// license and source_url refine them.
import { graphemes } from './glyphs.js';

const el = (tag, ...children) => { const e = document.createElement(tag); e.append(...children); return e; };
const link = (text, href) => {
  if (!href) return text;
  const a = el('a', text); a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer';
  return a;
};
// Emoji and symbols come from system fonts, and a PDF embeds them, so say whose drawings these are.
function osName() {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'iOS or iPadOS';
  return [[/Android/, 'Android'], [/CrOS/, 'ChromeOS'], [/Windows/, 'Windows'], [/Macintosh/, 'macOS'], [/Linux/, 'Linux']]
    .find(([re]) => re.test(ua))?.[1] ?? 'this device';
}

const list = items => [...new Set(items.filter(Boolean))].sort((a, b) => a.localeCompare(b));

export function renderCredits(tokens, registry) {
  const used = new Set([
    ...tokens.filter(t => t.type === 'glyph').flatMap(t => t.parts.map(p => registry.get(p.id))),
    ...tokens.filter(t => t.type === 'text').flatMap(t => graphemes(t.text).map(ch => registry.forChar(ch))),
  ].filter(Boolean));
  const footer = el('footer'); footer.className = 'credits';
  if (!used.size) return footer;
  const items = el('ul');
  for (const src of registry.sources) {
    const glyphs = [...used].filter(g => g.source === src.id);
    if (!glyphs.length) continue;
    if (src.id === 'custom') {  // one-off artwork, each with its own provenance; the rest is this project's own
      for (const g of glyphs.filter(g => g.license))
        items.append(el('li', link(g.name, g.sourceUrl), ` — ${list([g.author, g.license]).join('; ')}`));
      continue;
    }
    const authors = list(glyphs.map(g => g.author)).filter(a => !src.by?.includes(a) && !a.startsWith('AIGA'));
    const by = [src.by?.replace('{os}', osName()), authors.length ? `icons by ${authors.join(', ')}` : ''].filter(Boolean).join('; ');
    const li = el('li', link(src.credit || src.label, src.link));
    if (by) li.append(` — ${by}`);
    if (src.license) li.append(' (', link(src.license, src.licenseUrl), ')');
    items.append(li);
  }
  if (items.children.length) footer.append(el('p', 'Glyphs used here (some may be recoloured, resized or combined):'), items);
  return footer;
}
