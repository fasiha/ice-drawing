// Source-text syntax:
//   {id}             glyph
//   {id:mod mod}     glyph with modifiers (see readMods in render.js)
//   {a+b}            glyphs stacked on top of each other (first is on top)
//   {a:mod+b:mod}    modifiers apply to the glyph they follow, not the whole stack or pile
//   {a,a} {a,a,a}    2 or 3 glyphs piled diagonally, first at lower left (shrunk to fit)
//   {source/id}      glyph from one source when bare ids clash, e.g. {openmoji/ice}
//   <a href="https://…">…</a>   link (http, https, mailto); may wrap glyphs and text
//   <ruby>base<rt>reading</rt></ruby>   ruby annotation; base may hold glyphs, the reading is small text
//   {{ and }}        literal braces
//   {sp} / {nbsp}    a real space (U+00A0); a typed U+00A0 (Option+Space on macOS) works too
// Plain ASCII spaces are ignored (use them to lay out the source); everything else is plain text.

// <a href="…">, </a>, <ruby>, <rt>, and their closers. Anything else starting with "<" is plain text.
const TAG = /^<(\/?)(a|ruby|rt)(?:\s+href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?\s*>/i;

export function tokenize(text) {
  const out = [];
  let buf = '';
  const flush = () => { if (buf) { out.push({ type: 'text', text: buf }); buf = ''; } };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '{' && text[i + 1] === '{') { buf += '{'; i++; continue; }
    if (c === '}' && text[i + 1] === '}') { buf += '}'; i++; continue; }
    if (c === '<') {
      const m = TAG.exec(text.slice(i, i + 600));
      if (m) {
        flush();
        const close = !!m[1], tag = m[2].toLowerCase();
        out.push({ type: 'tag', tag, close, raw: m[0], href: close ? '' : (m[3] ?? m[4] ?? m[5] ?? '') });
        i += m[0].length - 1; continue;
      }
    }
    if (c === ' ') continue;
    if (c === '{') {
      const end = text.indexOf('}', i + 1);
      const nl = text.indexOf('\n', i + 1);
      if (end < 0 || (nl >= 0 && nl < end)) { buf += c; continue; } // unclosed: plain text
      const inner = text.slice(i + 1, end).trim().toLowerCase();
      if (inner === 'sp' || inner === 'nbsp') { buf += '\u00a0'; i = end; continue; }
      flush();
      out.push({ type: 'glyph', spec: text.slice(i + 1, end), ...parseSpec(text.slice(i + 1, end)) });
      i = end;
      continue;
    }
    buf += c;
  }
  flush();
  return out;
}

// "+" and "," join glyphs, except inside parentheses, as in the colour rgb(1,2,3).
export const PLUS = /\+(?![^()]*\))/, COMMA = /,(?![^()]*\))/;

// "src/id:red+id2:r90" → {parts:[{id:"src/id",mods:["red"]}, {id:"id2",mods:["r90"]}]}.
// Each glyph takes its own modifiers, after its own ":".
export function parseSpec(spec) {
  const spread = COMMA.test(spec);  // {a,a,a}: side-by-side diagonal pile instead of a superposition
  const parts = spec.trim().split(spread ? COMMA : PLUS).map(part => {
    const [id, ...rest] = part.split(':');
    return { id: id.trim(), mods: rest.join(':').split(/\s+/).filter(Boolean) };
  }).filter(p => p.id);
  return { spread, parts };
}

// ASCII → full-width forms; space/NBSP → ideographic space. Newlines/tabs untouched.
export function toFullwidth(text) {
  let o = '';
  for (const ch of text) {
    const c = ch.codePointAt(0);
    if (c >= 0x21 && c <= 0x7e) o += String.fromCodePoint(c + 0xfee0);
    else if (c === 0x20 || c === 0xa0) o += '\u3000';
    else o += ch;
  }
  return o;
}
