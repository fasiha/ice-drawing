// Autocomplete for "{word" in the textarea: a dropdown at the caret, keyboard-driven.
import { layer } from './render.js';

export function attachComplete(textarea, list, registry, onInsert) {
  let items = [], sel = 0, range = null;

  function query() {
    const pos = textarea.selectionStart;
    if (pos !== textarea.selectionEnd) return null;
    const before = textarea.value.slice(0, pos);
    // inside "{" … up to caret, on the id part (before any ":"), after an optional "+"
    const m = before.match(/\{(?:[^{}:\n]*\+)?([^{}:+\s\n]*)$/);
    if (!m || before.endsWith('{{')) return null;
    return { word: m[1], start: pos - m[1].length, end: pos };
  }

  function update() {
    const q = query();
    if (!q || !q.word) return hide();
    items = registry.search(q.word.replace(/^[\w-]+\//, ''), 30);
    if (!items.length) return hide();
    range = q; sel = 0;
    list.replaceChildren(...items.map((g, i) => {
      const li = document.createElement('li'); li.role = 'option';
      const pv = document.createElement('span'); pv.className = 'pv'; pv.append(layer(g));
      const tx = document.createElement('span');
      tx.innerHTML = '<div class="id"></div><div class="nm"></div>';
      tx.firstChild.textContent = g.id + (g.source !== 'xubing' ? `  ·${g.source}` : '');
      tx.lastChild.textContent = g.name + (g.description ? ` — ${g.description}` : '');
      li.append(pv, tx);
      li.onmousedown = e => { e.preventDefault(); sel = i; accept(); };
      return li;
    }));
    list.hidden = false; mark(); place();
  }

  function mark() {
    [...list.children].forEach((li, i) => li.setAttribute('aria-selected', i === sel));
    list.children[sel]?.scrollIntoView({ block: 'nearest' });
  }

  function hide() { list.hidden = true; items = []; }

  function accept() {
    const g = items[sel]; if (!g || !range) return;
    const v = textarea.value;
    const id = registry.get(g.id) === g ? g.id : `${g.source}/${g.id}`;
    const after = v.slice(range.end);
    const close = /^[^{}\n]*\}/.test(after) ? '' : '}';
    textarea.setRangeText(id + close, range.start - (v.slice(0, range.start).match(/[\w-]+\/$/)?.[0].length || 0), range.end, 'end');
    hide(); onInsert();
  }

  // Caret coordinates via a mirror div with the textarea's text styles.
  function place() {
    const cs = getComputedStyle(textarea), mirror = document.createElement('div');
    for (const p of ['font', 'lineHeight', 'padding', 'border', 'letterSpacing', 'whiteSpace', 'wordWrap', 'boxSizing'])
      mirror.style[p] = cs[p];
    Object.assign(mirror.style, { position: 'absolute', visibility: 'hidden', whiteSpace: 'pre-wrap', width: textarea.clientWidth + 'px' });
    mirror.textContent = textarea.value.slice(0, textarea.selectionStart);
    const caret = document.createElement('span'); caret.textContent = '\u200b'; mirror.append(caret);
    document.body.append(mirror);
    const top = caret.offsetTop - textarea.scrollTop + parseFloat(cs.lineHeight);
    const left = Math.min(caret.offsetLeft, textarea.clientWidth - list.offsetWidth - 10);
    mirror.remove();
    // Below the caret line, or above it when there is no room below.
    const room = innerHeight - textarea.getBoundingClientRect().top - top - 8, h = list.offsetHeight;
    const above = top - parseFloat(cs.lineHeight) - h - 4;
    const y = h > room && above + textarea.getBoundingClientRect().top > 0 ? above : top + 4;
    list.style.top = `${y}px`; list.style.left = `${Math.max(4, left)}px`;
  }

  textarea.addEventListener('input', update);
  textarea.addEventListener('click', hide);
  textarea.addEventListener('blur', () => setTimeout(hide, 100));
  textarea.addEventListener('keydown', e => {
    if (list.hidden) return;
    if (e.key === 'ArrowDown') { sel = (sel + 1) % items.length; mark(); }
    else if (e.key === 'ArrowUp') { sel = (sel - 1 + items.length) % items.length; mark(); }
    else if (e.key === 'Enter' || e.key === 'Tab') accept();
    else if (e.key === 'Escape') hide();
    else return;
    e.preventDefault();
  });
}
