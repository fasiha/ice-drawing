import Plugin from '../src/main.js';
import { MarkdownView, notices } from './obsidian-shim.js';
import { iceBlockAt, blockSource } from '../src/fences.js';

const files = new Map(), dirs = new Set(['p']);
const adapter = {
  async read(p) { if (!files.has(p)) throw new Error('missing ' + p); return files.get(p); },
  async write(p, t) { if (!dirs.has(p.slice(0, p.lastIndexOf('/')))) throw new Error('no dir ' + p); files.set(p, t); },
  async exists(p) { return files.has(p) || dirs.has(p); },
  async mkdir(p) { dirs.add(p); },
  async remove(p) { files.delete(p); },
};

function editorFor(text) {
  let lines = text.split('\n'), cur = { line: 0, ch: 0 };
  const off = p => lines.slice(0, p.line).reduce((n, l) => n + l.length + 1, 0) + p.ch;
  const pos = n => { const a = lines.join('\n').slice(0, n).split('\n'); return { line: a.length - 1, ch: a.at(-1).length }; };
  return {
    getValue: () => lines.join('\n'), lineCount: () => lines.length, getLine: i => lines[i],
    getCursor: () => ({ ...cur }), setCursor: p => { cur = { ...p }; }, posToOffset: off, offsetToPos: pos,
    replaceRange(t, a, b = a) { const v = lines.join('\n'); lines = (v.slice(0, off(a)) + t + v.slice(off(b))).split('\n'); },
    scrollIntoView() {}, focus() {},
  };
}

const wait = (f, ms = 20000) => new Promise((ok, no) => {
  const t0 = Date.now();
  (function poll() { const v = f(); if (v) ok(v); else if (Date.now() - t0 > ms) no(new Error('timeout ' + f)); else setTimeout(poll, 30); })();
});
const results = [];
const check = (name, ok, extra = '') => results.push(`${ok ? 'ok ' : 'FAIL'} ${name} ${extra}`);

window.run = async () => {
  const editor = editorFor('intro\n```ice\n{maki/cafe} 🍎→ {openmoji/ice:fh}\n\n```\nafter');
  const view = Object.assign(new MarkdownView(), { editor, getMode: () => 'source' });
  const app = { vault: { adapter }, workspace: { getActiveViewOfType: () => view, getMostRecentLeaf: () => null, on: () => null } };
  const plugin = new Plugin(app, { dir: 'p' });
  await plugin.onload();

  const g = (i, n) => editorFor(n).getLine(i);
  const doc = ['````md', '```ice', 'x', '```', '````', '> ```ice', '> {a}', '> ```', '~~~ice', 'y'];
  const at = l => iceBlockAt(doc.length, i => doc[i], l);
  check('fences', !at(2) && at(6)?.open === 5 && at(9)?.close === 10 && blockSource(i => doc[i], at(6)) === '{a}');

  const el = document.body.createDiv();
  let child; plugin.processor('{maki/cafe} 🍎 {openmoji/ice:red} hi', el, { addChild: c => { child = c; c.onload(); } });
  await wait(() => el.querySelector('button'));
  check('no pack: prompt', el.textContent.includes('Download glyph pack'));

  await plugin.download();
  check('download', files.has('p/pack/installed.json'), `${files.size} files; ${notices.at(-1)}`);
  check('lazy registry', plugin.loaded?.all.length > 4000, `${plugin.loaded?.all.length}`);
  await wait(() => el.querySelector('.layer.svg.inline svg') && el.querySelector('.layer.img img'));
  check('block renders', !el.querySelector('.unknown, button'));

  const s = plugin.suggest;
  const type = async (line, ch, shift) => {
    editor.setCursor({ line, ch });
    const ctx = s.onTrigger(editor.getCursor(), editor);
    if (!ctx) return null;
    s.context = { ...ctx, editor };
    return s.getSuggestions(ctx);
  };
  editor.replaceRange('{cafe}', { line: 3, ch: 0 }); // auto-paired brace after the cursor
  let list = await type(3, 5);
  s.selectSuggestion(list.find(x => x.source === 'maki'), {});
  check('suggest picture, past }', editor.getLine(3) === '{maki/cafe}' && editor.getCursor().ch === 11, editor.getLine(3));
  editor.replaceRange('{red-apple}', { line: 3, ch: 11 });
  list = await type(3, 21);
  s.selectSuggestion(list.find(x => x.source === 'emoji'), {});
  check('suggest emoji', editor.getLine(3) === '{maki/cafe}🍎', editor.getLine(3));
  check('bare { gives recents', (editor.replaceRange('{', editor.getCursor()), (await type(3, editor.getCursor().ch + 1))?.length === 2));
  check('no trigger outside ice', s.onTrigger({ line: 5, ch: 5 }, editorFor('a\n\n\n\n\n{caf')) === null);
  editor.replaceRange('', { line: 3, ch: editor.getLine(3).length - 1 }, { line: 3, ch: editor.getLine(3).length });

  editor.setCursor({ line: 3, ch: editor.getLine(3).length });
  await plugin.openExplorer();
  const m = plugin.modal.modalEl;
  await wait(() => m.querySelector('.cell'));
  const q = m.querySelector('.ice-search'); q.value = 'cafe'; q.dispatchEvent(new Event('input'));
  const cell = await wait(() => [...m.querySelectorAll('.cell')].find(c => c.title.startsWith('cafe ·')));
  cell.click(); cell.click();
  const picked = editor.getLine(3);
  check('multi-pick at cursor', /^\{maki\/cafe\}🍎(\{[a-z]+\/cafe\}){2}$/.test(picked), picked);
  m.querySelector('.ice-del').click();
  check('⌫ removes whole glyph', editor.getLine(3).match(/cafe/g).length === 2, editor.getLine(3));
  check('explorer preview + credits', m.querySelectorAll('.ice-preview .g').length >= 3 && !!m.querySelector('.ice-preview .credits li'));
  await wait(() => m.querySelector('.cell .layer.svg[style*="--src"], .cell .layer.img img'));
  check('grid art', true);
  editor.setCursor({ line: 1, ch: 0 });
  const before = editor.getValue(); cell.click();
  check('no insert on fence line', editor.getValue() === before);
  window.shot = () => { el.hidden = true; editor.setCursor({ line: 3, ch: 0 }); q.value = ''; q.dispatchEvent(new Event('input')); [...m.querySelectorAll('.tree button.src')].find(b => b.textContent === 'OpenMoji').click(); };
  return results.join('\n');
};
