import { Registry, glyphRef } from './glyphs.js';
import { tokenize } from './parse.js';
import { renderTokens, namesToChars } from './render.js';
import { attachComplete } from './complete.js';
import { attachBrowser } from './browser.js';
import { attachLayout, isTabbed, keepsFocusOnPick } from './layout.js';
import { renderCredits } from './credits.js';
import { decode, syncToUrl, isReading } from './share.js';

const $ = id => document.getElementById(id);
const editor = $('editor'), preview = $('preview'), status = $('status');
const STORE = 'glyph-composer:text';
const SAMPLE = `{human-greeting}!
🧊✍️ = {🖼️,🖼️}→📜.   {🖼️,🖼️,🖼️}→📚.

{🔭:fh}<a href="https://mitpress.mit.edu/9780262536226/book-from-the-ground/">Xu　Bing,“Book　from　the　Ground”</a>

✅ 🖼️
👌 ABC123
💪{new-box}
👍 {national-palace-museum-logo}

<ruby>{link-check}<rt>URL</rt></ruby>={tabler/share}{share-2}{share-3}`;

const t0 = performance.now();
// The page works as soon as the manifests are in; glyph sets arrive in the background and each one re-renders
// the story, so a shared link shows its glyphs as their sets load instead of after all of them.
const registry = await new Registry().load('data/sources.json');
function showStatus() {
  status.textContent = `${registry.all.length.toLocaleString()} glyphs · ${registry.sources.length} sources` +
    (registry.loading ? ' (loading…)' : '');
  status.title = registry.sources.map(s => s.label).join('\n') +
    (registry.loading ? '' : `\nloaded in ${Math.round(performance.now() - t0)} ms`);
}
showStatus();

const syncUrl = syncToUrl(() => editor.value, () => document.body.classList.contains('reading'));

function refresh() {
  const tokens = tokenize(editor.value);
  preview.replaceChildren(renderTokens(tokens, registry), renderCredits(tokens, registry));
  // Re-rendered as each glyph set arrives; busy tells screen readers to wait for the finished text.
  preview.setAttribute('aria-busy', registry.loading);
  localStorage.setItem(STORE, editor.value);
  syncUrl();
}

// Scroll the preview so the glyph at the caret is visible.
function revealCaret() {
  const pos = editor.selectionEnd;
  if (!editor.value.slice(pos).trim()) { preview.scrollTop = preview.scrollHeight; return; }
  const n = tokenize(editor.value.slice(0, pos)).filter(t => t.type === 'glyph').length;
  const el = preview.querySelectorAll('.g, .unknown')[Math.max(0, n - 1)];
  if (!el) return;
  const p = preview.getBoundingClientRect(), r = el.getBoundingClientRect();
  if (r.top < p.top) preview.scrollTop -= p.top - r.top + 12;
  else if (r.bottom > p.bottom) preview.scrollTop += r.bottom - p.bottom + 12;
}

// On phones the keyboard opening squeezes the preview; keep the caret's glyph in sight once writing has begun.
let begun = false;
new ResizeObserver(() => {
  if (begun && isTabbed() && !document.body.classList.contains('reading')) revealCaret();
}).observe(preview);

function edited() { begun = true; refresh(); revealCaret(); }

function insertAtCaret(text) {
  if (keepsFocusOnPick()) editor.focus();
  editor.setRangeText(text, editor.selectionStart, editor.selectionEnd, 'end');
  edited();
}

// ⌫ beside the phone glyph panel, where the keyboard is hidden: removes a whole {glyph} or tag at once.
function deleteBack() {
  const { selectionStart: a, selectionEnd: b, value } = editor;
  const start = a !== b ? a : a - (value.slice(0, a).match(/(?:\{[^{}\n]+\}|<[^<>\n]+>|[^])$/u)?.[0].length ?? 0);
  editor.setRangeText('', start, b, 'end');
  edited();
}

// A link's text wins over the last local draft.
editor.value = (await decode(location.hash).catch(() => null)) ?? localStorage.getItem(STORE) ?? SAMPLE;
addEventListener('hashchange', async () => {
  setReading(isReading(location.hash));
  const t = await decode(location.hash).catch(() => null);
  if (t !== null && t !== editor.value) { editor.value = t; refresh(); }
});
editor.addEventListener('input', edited);
$('btn-del').addEventListener('click', deleteBack);
$('opt-size').addEventListener('input', e => document.documentElement.style.setProperty('--glyph', e.target.value + 'px'));
const setReading = on => {
  document.body.classList.toggle('reading', on);
  $('btn-read').setAttribute('aria-pressed', on);
  $('btn-read').textContent = on ? 'Editor mode' : 'Reading mode';
  syncUrl();
};
setReading(isReading(location.hash));
$('btn-read').addEventListener('click', () => setReading(!document.body.classList.contains('reading')));
// ⋮ menu: closes after a choice or a click elsewhere.
const menu = $('menu');
menu.addEventListener('click', e => { if (e.target.closest('.menu-items button')) menu.open = false; });
document.addEventListener('click', e => { if (!menu.contains(e.target)) menu.open = false; });
$('btn-print').addEventListener('click', () => print());
$('btn-tochars').addEventListener('click', async () => {
  await registry.ready;  // every name must be known before rewriting
  const out = namesToChars(editor.value, registry);
  if (out === editor.value) return;
  // Through the editing machinery where possible, so Undo restores the names.
  editor.focus(); editor.select();
  if (!document.execCommand?.('insertText', false, out)) editor.value = out;
  edited();
});
$('btn-help').addEventListener('click', e => {
  const h = $('help'); h.hidden = !h.hidden; e.target.setAttribute('aria-expanded', !h.hidden);
});

attachComplete(editor, $('complete'), registry, edited);
attachLayout(editor);
attachBrowser({ input: $('browse-q'), tree: $('browse-tree'), grid: $('browse-grid'), detail: $('browse-detail') },
  // Text glyphs go in as the character itself; shift-click writes {id}.
  registry, (g, asName) => { const r = glyphRef(registry, g, asName); insertAtCaret(r.char ?? `{${r.id}}`); });
refresh();
// Re-render as sets arrive, at most once per frame (several can land together).
let pending = 0;
registry.addEventListener('change', () => {
  if (pending) return;
  pending = requestAnimationFrame(() => { pending = 0; showStatus(); refresh(); });
});
