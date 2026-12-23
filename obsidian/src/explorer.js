// The glyph explorer: live preview of the block at the cursor, ⌫, and the web app's browse panel.
// Hosted by a sidebar view on desktop and a modal on phones (main.js).
import { tokenize } from '../../js/parse.js';
import { renderTokens } from '../../js/render.js';
import { renderCredits } from '../../js/credits.js';
import { glyphRef, graphemes } from '../../js/glyphs.js';
import { attachBrowser } from '../../js/browser.js';
import { iceBlockAt, blockSource } from './fences.js';

// target() returns the editor to write into, or null.
export function mountExplorer(root, plugin, target) {
  root.empty();
  root.addClass('ice-drawing', 'ice-explorer');
  // Download progress, or an offer to resume or to get the sets an older pack lacks.
  const banner = root.createDiv({ cls: 'ice-banner' });
  let turn = 0;
  async function drawBanner() {
    const mine = ++turn;
    const job = plugin.job;
    const { info, partial } = job ? {} : await plugin.pack.status();
    if (dead || mine !== turn) return;
    const text = job ? job.text : !info ? '' : partial ? 'A download was interrupted.' : info.format === 1 ? 'More glyph sets are available.' : '';
    banner.hidden = !text;
    banner.empty();
    if (!text) return;
    banner.createSpan({ text });
    const button = banner.createEl('button', { text: job ? 'Cancel' : partial ? 'Resume' : 'Download (about 115 MB)' });
    button.onclick = () => job ? plugin.cancel() : void plugin.download();
  }
  let unsubscribe = null;
  const preview = root.createDiv({ cls: 'ice-preview' });
  const bar = root.createDiv({ cls: 'ice-bar' });
  const status = bar.createSpan({ cls: 'ice-status' });
  const del = bar.createEl('button', { text: '⌫', cls: 'ice-del', attr: { 'aria-label': 'Delete backwards' } });
  const body = root.createDiv({ cls: 'ice-body' });
  let registry = null, dead = false;

  const blockOf = editor => iceBlockAt(editor.lineCount(), i => editor.getLine(i), editor.getCursor().line);
  const onFence = (editor, b) => b && (editor.getCursor().line === b.open || editor.getCursor().line === b.close);

  function refresh() {
    if (dead || !registry) return;
    const editor = target(), block = editor && blockOf(editor);
    status.setText(!editor ? 'Open a note in editing view' : !block ? 'Cursor is not in an ice block'
      : onFence(editor, block) ? 'Cursor is on a ``` line' : '');
    preview.empty();
    if (!block) return;
    const getLine = i => editor.getLine(i);
    const tokens = tokenize(blockSource(getLine, block));
    preview.append(renderTokens(tokens, registry), renderCredits(tokens, registry));
    // Keep the glyph at the cursor in sight.
    const { line, ch } = editor.getCursor();
    if (line <= block.open) return;
    const upto = blockSource(i => i === line ? getLine(i).slice(0, ch) : getLine(i), { open: block.open, close: Math.min(line + 1, block.close) });
    const n = tokenize(upto).filter(t => t.type === 'glyph').length;
    const el = preview.querySelectorAll('.g, .unknown')[n - 1];
    if (!el) return;
    const p = preview.getBoundingClientRect(), r = el.getBoundingClientRect();
    if (r.top < p.top) preview.scrollTop -= p.top - r.top + 8;
    else if (r.bottom > p.bottom) preview.scrollTop += r.bottom - p.bottom + 8;
  }

  function writable() {
    const editor = target();
    if (!editor) { plugin.notice('Open a note in editing view first'); return null; }
    if (onFence(editor, blockOf(editor))) { plugin.notice('Move the cursor inside the ice block'); return null; }
    return editor;
  }

  // Replace from..to and leave the cursor after the new text, without focusing the editor (no keyboard on phones).
  function edit(editor, text, from, to) {
    const offset = editor.posToOffset(from) + text.length;
    editor.replaceRange(text, from, to);
    editor.setCursor(editor.offsetToPos(offset));
    editor.scrollIntoView({ from: editor.getCursor(), to: editor.getCursor() });
    refresh();
  }

  function pick(g, asName) {
    const editor = writable();
    if (!editor) return;
    const r = glyphRef(registry, g, asName);
    edit(editor, r.char ?? `{${r.id}}`, editor.getCursor('from'), editor.getCursor('to'));
    plugin.remember(g);
  }

  del.onclick = () => {
    const editor = writable();
    if (!editor) return;
    let from = editor.getCursor('from');
    const to = editor.getCursor('to');
    if (from.line === to.line && from.ch === to.ch) {
      const before = editor.getLine(from.line).slice(0, from.ch);
      if (before) {  // a whole {glyph} or tag at once, else one character
        const last = before.match(/(?:\{[^{}\n]+\}|<[^<>\n]+>)$/)?.[0] ?? graphemes(before).pop();
        from = { line: from.line, ch: from.ch - last.length };
      } else {
        const block = blockOf(editor);
        if (from.line === 0 || (block && from.line === block.open + 1)) return;
        from = { line: from.line - 1, ch: editor.getLine(from.line - 1).length };
      }
    }
    edit(editor, '', from, to);
  };

  unsubscribe = plugin.onJob(drawBanner);
  drawBanner();

  (async () => {
    status.setText('Loading glyphs…');
    registry = await plugin.registry();
    if (dead) return;
    if (!registry) {
      status.setText('');
      del.hide();
      plugin.downloadPrompt(body);
      return;
    }
    const browser = body.createDiv({ cls: 'browser' });
    const input = browser.createEl('input', { type: 'search', cls: 'ice-search', attr: { placeholder: 'Search glyphs…' } });
    const grid2 = browser.createDiv({ cls: 'browse-body' });
    const tree = grid2.createDiv().createDiv({ cls: 'tree' });
    const right = grid2.createDiv();
    const grid = right.createDiv({ cls: 'grid' });
    const detail = right.createDiv({ cls: 'detail' });
    attachBrowser({ input, tree, grid, detail }, registry, pick);
    refresh();
  })();

  return { refresh, destroy() { dead = true; unsubscribe(); root.empty(); } };
}
