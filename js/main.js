import { Registry } from './glyphs.js';
import { tokenize } from './parse.js';
import { renderTokens } from './render.js';
import { attachComplete } from './complete.js';
import { attachBrowser } from './browser.js';
import { decode, syncToUrl } from './share.js';

const $ = id => document.getElementById(id);
const editor = $('editor'), preview = $('preview'), status = $('status');
const STORE = 'glyph-composer:text';
const SAMPLE = '{person-walking}{dash-paren}{house}{arrow-right}{person-sitting-framed}\n{smiley-beaming:big} {heart:red} {person-running:fh} {prohibited+pile-of-poo} {person-walking:woman tone4}';

const t0 = performance.now();
const registry = await new Registry().load('data/sources.json');
status.textContent = `${registry.all.length.toLocaleString()} glyphs · ${registry.sources.length} sources`;
status.title = registry.sources.map(s => s.label).join('\n') + `\nloaded in ${Math.round(performance.now() - t0)} ms`;

const syncUrl = syncToUrl(() => editor.value);

function refresh() {
  preview.replaceChildren(renderTokens(tokenize(editor.value), registry));
  localStorage.setItem(STORE, editor.value);
  syncUrl();
}

function insertAtCaret(text) {
  editor.focus();
  editor.setRangeText(text, editor.selectionStart, editor.selectionEnd, 'end');
  refresh();
}

// A link's text wins over the last local draft.
editor.value = (await decode(location.hash).catch(() => null)) ?? localStorage.getItem(STORE) ?? SAMPLE;
addEventListener('hashchange', async () => {
  const t = await decode(location.hash).catch(() => null);
  if (t !== null && t !== editor.value) { editor.value = t; refresh(); }
});
editor.addEventListener('input', refresh);
$('opt-size').addEventListener('input', e => document.documentElement.style.setProperty('--glyph', e.target.value + 'px'));
const setReading = on => {
  document.body.classList.toggle('reading', on);
  $('btn-read').setAttribute('aria-pressed', on);
  $('btn-read').textContent = on ? 'Edit' : 'Reading mode';
  localStorage.setItem(STORE + ':reading', on ? '1' : '');
};
setReading(!!localStorage.getItem(STORE + ':reading'));
$('btn-read').addEventListener('click', () => setReading(!document.body.classList.contains('reading')));
$('btn-help').addEventListener('click', e => {
  const h = $('help'); h.hidden = !h.hidden; e.target.setAttribute('aria-expanded', !h.hidden);
});

attachComplete(editor, $('complete'), registry, refresh);
attachBrowser({ input: $('browse-q'), tree: $('browse-tree'), grid: $('browse-grid'), detail: $('browse-detail') },
  registry, g => insertAtCaret(`{${registry.get(g.id) === g ? g.id : `${g.source}/${g.id}`}}`));
refresh();
