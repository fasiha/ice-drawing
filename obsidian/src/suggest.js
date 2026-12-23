// "{word" autocomplete inside ice blocks. Trigger and insertion rules are the web app's (js/complete.js).
import { EditorSuggest } from 'obsidian';
import { queryAt, insertion } from '../../js/complete.js';
import { glyphRef } from '../../js/glyphs.js';
import { layer } from '../../js/render.js';
import { iceBlockAt } from './fences.js';

export class GlyphSuggest extends EditorSuggest {
  constructor(plugin) {
    super(plugin.app);
    this.plugin = plugin;
    this.limit = 30;
    // Enter is built in; add Tab, and Shift for the {name} form. `suggestions` is undocumented.
    for (const [mods, key] of [[[], 'Tab'], [['Shift'], 'Enter'], [['Shift'], 'Tab']])
      this.scope.register(mods, key, evt => {
        if (!this.context || !this.suggestions?.useSelectedItem) return true;
        this.suggestions.useSelectedItem(evt);
        return false;
      });
  }

  onTrigger(cursor, editor) {
    const q = queryAt(editor.getLine(cursor.line).slice(0, cursor.ch));
    if (!q || (!q.word && !this.plugin.settings.recents.length)) return null;
    const block = iceBlockAt(editor.lineCount(), i => editor.getLine(i), cursor.line);
    if (!block || cursor.line === block.open || cursor.line === block.close) return null;
    return { start: { line: cursor.line, ch: q.start }, end: cursor, query: q.word };
  }

  async getSuggestions({ query }) {
    const registry = await this.plugin.registry();
    if (!registry) return [];
    if (!query) return this.plugin.settings.recents.map(k => registry.get(k)).filter(Boolean);
    return registry.search(query.replace(/^[\w-]+\//, ''), 30);
  }

  renderSuggestion(g, el) {
    el.addClass('ice-drawing', 'ice-suggestion');
    el.createSpan({ cls: 'pv' }).append(layer(g));
    const text = el.createDiv({ cls: 'tx' });
    text.createDiv({ cls: 'id', text: `${g.id}  ·${g.source}` });
    text.createDiv({ cls: 'nm', text: g.name + (g.description ? ` — ${g.description}` : '') });
  }

  selectSuggestion(g, evt) {
    const { editor, start, end } = this.context;
    const registry = this.plugin.loaded;
    const line = editor.getLine(end.line);
    const e = insertion(line, { start: start.ch, end: end.ch }, glyphRef(registry, g, evt?.shiftKey));
    editor.replaceRange(e.text, { line: end.line, ch: e.from }, { line: end.line, ch: e.to });
    let ch = e.from + e.text.length;
    // Step past an auto-paired "}" so writing can continue.
    if (!e.text.endsWith('}') && editor.getLine(end.line)[ch] === '}' && line[e.from - 1] === '{') ch++;
    editor.setCursor({ line: end.line, ch });
    this.plugin.remember(g);
    this.close();
  }
}
