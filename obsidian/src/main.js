import { Plugin, ItemView, Modal, Notice, Platform, MarkdownView, MarkdownRenderChild, PluginSettingTab, Setting, debounce } from 'obsidian';
import { EditorView } from '@codemirror/view';
import { tokenize } from '../../js/parse.js';
import { renderTokens, setArtLoader } from '../../js/render.js';
import { Registry } from '../../js/glyphs.js';
import { Pack } from './pack.js';
import { GlyphSuggest } from './suggest.js';
import { mountExplorer } from './explorer.js';

const VIEW = 'ice-drawing-explorer';
const RECENTS = 30;

export default class IceDrawingPlugin extends Plugin {
  // Keep this light: Obsidian waits for it. Glyph data loads on first use.
  async onload() {
    this.settings = { recents: [], ...(await this.loadData()) };
    this.pack = new Pack(this.app.vault.adapter, this.manifest.dir);
    this.blocks = new Set();
    this.explorers = new Set();
    this.loaded = null;
    this.loadingPromise = null;
    setArtLoader((el, g, inline) => this.pack.art(el, g, inline).catch(e => console.warn('ice-drawing: art', g.id, e)));

    this.registerMarkdownCodeBlockProcessor('ice', (source, el, ctx) => {
      const child = new MarkdownRenderChild(el);
      child.draw = () => this.drawBlock(el, source);
      child.onload = () => { this.blocks.add(child); child.draw(); };
      child.onunload = () => this.blocks.delete(child);
      ctx.addChild(child);
    });

    this.registerEditorSuggest(new GlyphSuggest(this));
    this.registerView(VIEW, leaf => new ExplorerView(leaf, this));
    this.addSettingTab(new IceSettings(this.app, this));

    this.addCommand({ id: 'open-explorer', name: 'Open glyph explorer', icon: 'shapes', callback: () => this.openExplorer() });
    this.addCommand({ id: 'download-pack', name: 'Download glyph pack', icon: 'download', callback: () => this.download() });
    this.addCommand({
      id: 'insert-block', name: 'Insert ice block', icon: 'snowflake',
      editorCallback: editor => {
        const { line, ch } = editor.getCursor();
        const lead = ch ? '\n' : '';
        editor.replaceRange(`${lead}\`\`\`ice\n\n\`\`\`\n`, { line, ch });
        editor.setCursor({ line: line + (ch ? 2 : 1), ch: 0 });
      },
    });
    this.addRibbonIcon('shapes', 'Ice Drawing glyphs', () => this.openExplorer());

    const update = debounce(() => { for (const x of this.explorers) x.refresh(); }, 120);
    this.registerEditorExtension(EditorView.updateListener.of(u => { if (u.docChanged || u.selectionSet) update(); }));
    this.registerEvent(this.app.workspace.on('active-leaf-change', update));
    this.registerEvent(this.app.workspace.on('file-open', update));
  }

  onunload() { setArtLoader(null); this.modal?.close(); }

  // The glyph registry, loading it on first use; null when the pack isn't downloaded (or is unreadable).
  registry() {
    this.loadingPromise ??= (async () => {
      if (!(await this.pack.installed())) return null;
      try { return (this.loaded = await this.pack.loadRegistry()); }
      catch (e) { console.error('ice-drawing: pack', e); this.notice(`Ice Drawing: couldn't read the glyph pack (${e.message})`); return null; }
    })();
    const p = this.loadingPromise;
    p.then(r => { if (!r && this.loadingPromise === p) this.loadingPromise = null; });
    return p;
  }

  async drawBlock(el, source) {
    const show = (registry, missing) => {
      el.empty();
      const box = el.createDiv({ cls: 'ice-drawing ice-block' });
      box.createDiv({ cls: 'ice-story' }).append(renderTokens(tokenize(source), registry));
      if (missing) this.downloadPrompt(box);
    };
    const registry = this.loaded ?? await this.registry();
    if (registry) show(registry, false);
    else { const empty = new Registry(); show(empty, true); }  // text still shows; glyph specs look pending
  }

  downloadPrompt(parent) {
    const div = parent.createDiv({ cls: 'ice-drawing ice-prompt' });
    div.createSpan({ text: 'Ice Drawing needs its glyphs (one download per device). ' });
    const button = div.createEl('button', { text: 'Download glyph pack' });
    button.onclick = e => { e.preventDefault(); e.stopPropagation(); this.download(); };
  }

  async download() {
    if (this.downloading) return;
    this.downloading = true;
    const notice = new Notice('Ice Drawing: starting download…', 0);
    try {
      await this.pack.download((n, total) => notice.setMessage(`Ice Drawing: downloading ${n}/${total}. Keep Obsidian open.`));
      this.loaded = null; this.loadingPromise = null;
      if (!(await this.registry())) throw new Error('downloaded pack could not be read');
      notice.setMessage('Ice Drawing: glyphs ready.');
      for (const b of this.blocks) b.draw();
      for (const x of this.explorers) x.remount();
    } catch (e) {
      console.error('ice-drawing: download', e);
      notice.setMessage(`Ice Drawing: download failed. ${e.message}`);
    } finally {
      this.downloading = false;
      setTimeout(() => notice.hide(), 6000);
    }
  }

  notice(text) { new Notice(text); }

  remember(g) {
    const key = `${g.source}/${g.id}`;
    this.settings.recents = [key, ...this.settings.recents.filter(k => k !== key)].slice(0, RECENTS);
    this.save ??= debounce(() => this.saveData(this.settings), 2000);
    this.save();
  }

  // The editor of the most recently used note, if it's in editing view.
  targetEditor() {
    const view = this.app.workspace.getActiveViewOfType(MarkdownView)
      ?? this.app.workspace.getMostRecentLeaf()?.view;
    return view instanceof MarkdownView && view.getMode() === 'source' ? view.editor : null;
  }

  async openExplorer() {
    if (Platform.isPhone) {
      const editor = this.targetEditor();
      if (!editor) return this.notice('Open a note in editing view first');
      this.modal = new ExplorerModal(this, editor);
      this.modal.open();
      return;
    }
    const { workspace } = this.app;
    let leaf = workspace.getLeavesOfType(VIEW)[0];
    if (!leaf) {
      leaf = workspace.getRightLeaf(false);
      await leaf.setViewState({ type: VIEW, active: true });
    }
    workspace.revealLeaf(leaf);
  }
}

class ExplorerView extends ItemView {
  constructor(leaf, plugin) { super(leaf); this.plugin = plugin; }
  getViewType() { return VIEW; }
  getDisplayText() { return 'Ice Drawing glyphs'; }
  getIcon() { return 'shapes'; }
  async onOpen() { this.remount(); this.plugin.explorers.add(this); }
  async onClose() { this.plugin.explorers.delete(this); this.ui?.destroy(); }
  remount() { this.ui?.destroy(); this.ui = mountExplorer(this.contentEl, this.plugin, () => this.plugin.targetEditor()); }
  refresh() { this.ui?.refresh(); }
}

// Phones. The editor and its cursor are captured before opening.
class ExplorerModal extends Modal {
  constructor(plugin, editor) {
    super(plugin.app);
    this.plugin = plugin;
    this.editor = editor;
    this.shouldRestoreSelection = false;  // undocumented: else closing can put the old cursor back
  }
  onOpen() {
    this.modalEl.addClass('ice-drawing-modal');
    this.titleEl.setText('Glyphs');
    this.remount();
    this.plugin.explorers.add(this);
    document.activeElement?.blur();  // no keyboard until the search box is tapped
  }
  onClose() {
    this.plugin.explorers.delete(this);
    this.ui?.destroy();
    this.plugin.modal = null;
    this.editor.focus();
  }
  remount() { this.ui?.destroy(); this.contentEl.empty(); this.ui = mountExplorer(this.contentEl.createDiv({ cls: 'ice-host' }), this.plugin, () => this.editor); }
  refresh() { this.ui?.refresh(); }
}

class IceSettings extends PluginSettingTab {
  constructor(app, plugin) { super(app, plugin); this.plugin = plugin; }
  async display() {
    const { containerEl } = this;
    containerEl.empty();
    const info = await this.plugin.pack.installed();
    containerEl.empty();
    new Setting(containerEl).setName('Glyph pack')
      .setDesc(info ? `Downloaded on this device ${new Date(info.at).toLocaleString()} (${info.sets.join(', ')}).` : 'Not downloaded on this device.')
      .addButton(b => b.setButtonText(info ? 'Download again' : 'Download').onClick(async () => { await this.plugin.download(); this.display(); }));
    containerEl.createEl('p', { text: 'Artwork: OpenMoji (CC BY-SA 4.0, openmoji.org), Maki by Mapbox (CC0), Unicode emoji and symbols.' });
  }
}
