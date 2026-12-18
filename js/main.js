import { Registry } from './glyphs.js';
import { tokenize } from './parse.js';
import { renderTokens } from './render.js';
import { attachComplete } from './complete.js';
import { attachBrowser } from './browser.js';
import { decode, syncToUrl, isReading } from './share.js';

const $ = id => document.getElementById(id);
const editor = $('editor'), preview = $('preview'), status = $('status');
const STORE = 'glyph-composer:text';
const SAMPLE = `{human-greeting}!
{ice}{writing-hand} = {framed-picture,framed-picture}{rightwards-arrow}{scroll}.   {framed-picture,framed-picture,framed-picture}{rightwards-arrow}{books}.

{telescope:fh}<a href="https://mitpress.mit.edu/9780262536226/book-from-the-ground/">Xu　Bing,“Book　from　the　Ground”</a>

{check-mark-button} {framed-picture}
{ok-hand} ABC123
{flexed-biceps}{new-box}
{thumbs-up} {national-palace-museum-logo}

<ruby>{link-check}<rt>URL</rt></ruby>={tabler/share}{share-2}{share-3}`;

const t0 = performance.now();
const registry = await new Registry().load('data/sources.json');
status.textContent = `${registry.all.length.toLocaleString()} glyphs · ${registry.sources.length} sources`;
status.title = registry.sources.map(s => s.label).join('\n') + `\nloaded in ${Math.round(performance.now() - t0)} ms`;

const syncUrl = syncToUrl(() => editor.value, () => document.body.classList.contains('reading'));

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
  setReading(isReading(location.hash));
  const t = await decode(location.hash).catch(() => null);
  if (t !== null && t !== editor.value) { editor.value = t; refresh(); }
});
editor.addEventListener('input', refresh);
$('opt-size').addEventListener('input', e => document.documentElement.style.setProperty('--glyph', e.target.value + 'px'));
const setReading = on => {
  document.body.classList.toggle('reading', on);
  $('btn-read').setAttribute('aria-pressed', on);
  $('btn-read').textContent = on ? 'Editor mode' : 'Reading mode';
  syncUrl();
};
setReading(isReading(location.hash));
$('btn-read').addEventListener('click', () => setReading(!document.body.classList.contains('reading')));
$('btn-help').addEventListener('click', e => {
  const h = $('help'); h.hidden = !h.hidden; e.target.setAttribute('aria-expanded', !h.hidden);
});

attachComplete(editor, $('complete'), registry, refresh);
attachBrowser({ input: $('browse-q'), tree: $('browse-tree'), grid: $('browse-grid'), detail: $('browse-detail') },
  registry, g => insertAtCaret(`{${registry.get(g.id) === g ? g.id : `${g.source}/${g.id}`}}`));
refresh();
