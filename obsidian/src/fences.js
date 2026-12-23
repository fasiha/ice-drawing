// Finding the ```ice block around a line of Markdown. Pure.

// Fences may sit in a quote or callout ("> ```ice").
const FENCE = /^(?:\s*>)*\s*(`{3,}|~{3,})\s*(.*)$/;

// The ice block containing `line` (fence lines included) as {open, close}, or null. close is `count` when the
// block is never closed.
export function iceBlockAt(count, getLine, line) {
  let fence = '', ice = false, open = -1;
  for (let i = 0; i < count; i++) {
    const m = FENCE.exec(getLine(i));
    if (!fence) {
      if (i > line) return null;
      if (m && !(m[1][0] === '`' && m[2].includes('`'))) { fence = m[1]; ice = /^ice(?![\w-])/.test(m[2]); open = i; }
    } else if (m && m[1][0] === fence[0] && m[1].length >= fence.length && !m[2].trim()) {
      if (line >= open && line <= i) return ice ? { open, close: i } : null;
      fence = '';
    }
  }
  return fence && ice && line >= open ? { open, close: count } : null;
}

// A block's source without the quote markers its lines carry.
export function blockSource(getLine, { open, close }) {
  const depth = (/^(?:\s*>)*/.exec(getLine(open))[0].match(/>/g) || []).length;
  const strip = new RegExp(`^(?:\\s*>){0,${depth}} ?`);
  const lines = [];
  for (let i = open + 1; i < close; i++) lines.push(depth ? getLine(i).replace(strip, '') : getLine(i));
  return lines.join('\n');
}
