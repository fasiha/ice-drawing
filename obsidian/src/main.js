import { Plugin, ItemView, Modal, Notice, Platform, MarkdownView, MarkdownRenderChild, PluginSettingTab, Setting, debounce } from 'obsidian';
import { EditorView } from '@codemirror/view';
import { tokenize } from '../../js/parse.js';
import { renderTokens, setArtLoader } from '../../js/render.js';
import { Registry } from '../../js/glyphs.js';
import { Pack, Cancelled } from './pack.js';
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
    this.job = null;  // the download in progress: {text, controller}
    this.jobListeners = new Set();
    this.stats = {};
    setArtLoader((el, g, inline) => this.pack.art(el, g, inline));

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
    this.addCommand({ id: 'check-updates', name: 'Check for glyph updates', icon: 'refresh-cw', callback: () => this.download() });
    this.addCommand({
      id: 'cancel-download', name: 'Cancel glyph download', icon: 'x',
      checkCallback: checking => { if (!this.job) return false; if (!checking) this.cancel(); return true; },
    });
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

  onunload() { this.cancel(); setArtLoader(null); this.pack.dispose(); this.modal?.close(); }

  // The glyph registry, loading it on first use; null when the pack isn't downloaded (or is unreadable).
  registry() {
    this.loadingPromise ??= (async () => {
      if (!(await this.pack.current())) return null;
      try {
        const start = performance.now();
        const registry = await this.pack.loadRegistry();
        this.stats = { loadMs: performance.now() - start, count: registry.all.length };
        const search = registry.search.bind(registry);
        registry.search = (query, limit) => {
          const t = performance.now(), found = search(query, limit);
          this.stats.searchMs = performance.now() - t; this.stats.query = query;
          return found;
        };
        return (this.loaded = registry);
      } catch (e) {
        console.error('ice-drawing: pack', e);
        this.notice(`Ice Drawing: couldn't read the glyph pack (${e.message}). Try "Download again" in settings.`);
        return null;
      }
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
    button.title = 'About 115 MB. Interrupted downloads continue where they stopped.';
    button.onclick = e => { e.preventDefault(); e.stopPropagation(); this.download(); };
  }

  // Downloads, resumes or updates the pack; only what's missing or changed is fetched. `force`: everything.
  async download({ force = false } = {}) {
    if (this.job) return;
    const controller = new AbortController();
    const job = this.job = { controller, text: 'Starting…' };
    // Tapping a notice dismisses it; the settings tab and the explorer also show progress and Cancel.
    const content = document.createDocumentFragment();
    const label = content.appendChild(document.createElement('span'));
    const cancel = content.appendChild(document.createElement('button'));
    cancel.textContent = 'Cancel'; cancel.className = 'ice-cancel';
    cancel.onclick = () => this.cancel();
    const notice = new Notice(content, 0);
    const say = text => { job.text = text; label.textContent = `Ice Drawing: ${text} `; this.jobChanged(); };
    say(job.text);
    const mb = n => (n / 1e6).toFixed(n < 1e7 ? 1 : 0);
    let end;
    try {
      const had = await this.pack.current();
      const result = await this.pack.sync({
        force, signal: controller.signal,
        onProgress: p => say(p.step ? `${p.step}…`
          : `${p.done}/${p.total} files, ${p.totalBytes ? `${mb(p.bytesDone)} of ${mb(p.totalBytes)} MB` : `${mb(p.fetchedBytes)} MB downloaded`}. Keep Obsidian open.`),
      });
      if (result.changed) {
        await this.loadingPromise;  // a load of the previous pack mustn't finish after the new one's
        this.loaded = null; this.loadingPromise = null;
        if (!(await this.registry())) throw new Error('the downloaded pack could not be read');
        for (const b of this.blocks) b.draw();
        for (const x of this.explorers) x.remount();
      }
      await this.pack.collect();
      end = !result.changed ? 'glyphs are up to date.' : had?.format === 2 ? `glyphs updated (${mb(result.fetchedBytes)} MB).` : 'glyphs ready.';
    } catch (e) {
      if (e instanceof Cancelled) end = 'download cancelled. Finished files are kept.';
      else { console.error('ice-drawing: download', e); end = `download failed. ${e.message}. Finished files are kept.`; }
    }
    this.job = null;
    cancel.remove();
    label.textContent = `Ice Drawing: ${end}`;
    this.jobChanged();
    setTimeout(() => notice.hide(), 6000);
  }

  cancel() { this.job?.controller.abort(); }
  onJob(f) { this.jobListeners.add(f); return () => this.jobListeners.delete(f); }
  jobChanged() { for (const f of this.jobListeners) f(); }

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

  hide() { this.unsubscribe?.(); this.unsubscribe = null; }

  async display() {
    const { containerEl, plugin } = this;
    this.hide();
    const turn = this.turn = (this.turn ?? 0) + 1;
    const { info, partial } = await plugin.pack.status();
    if (turn !== this.turn) return;
    containerEl.empty();
    let running = !!plugin.job;
    const old = info?.format === 1;
    const state = !info ? 'Not downloaded on this device (about 115 MB).'
      : `${info.sets.length} sets, ${(info.bytes / 1e6).toFixed(0)} MB, downloaded on this device ${new Date(info.at).toLocaleString()}.`;
    const extra = partial ? ' A download was interrupted; it continues where it stopped.'
      : old ? ' More glyph sets are available.' : '';
    const pack = new Setting(containerEl).setName('Glyph pack').setDesc(plugin.job?.text ?? state + extra);
    if (running) pack.addButton(b => b.setButtonText('Cancel').onClick(() => plugin.cancel()));
    else {
      const run = options => { plugin.download(options); };
      const label = partial ? 'Resume download' : !info ? 'Download' : old ? 'Download all sets' : 'Check for updates';
      pack.addButton(b => b.setButtonText(label).onClick(() => run()));
      if (info) new Setting(containerEl).setName('Download everything again')
        .setDesc('If glyphs look wrong. The current pack stays usable meanwhile.')
        .addButton(b => b.setButtonText('Download again').onClick(() => run({ force: true })));
    }
    this.unsubscribe = plugin.onJob(() => {
      if (!!plugin.job !== running) { running = !!plugin.job; this.display(); }
      else pack.setDesc(plugin.job?.text ?? state);
    });

    if (info) {
      const { loadMs, count, searchMs, query } = plugin.stats;
      const timing = new Setting(containerEl).setName('Speed on this device').setDesc(
        !plugin.loaded ? 'Glyphs not loaded yet.'
          : `${count.toLocaleString()} glyphs, loaded in ${Math.round(loadMs)} ms.`
            + (searchMs === undefined ? '' : ` Last search (“${query}”): ${Math.round(searchMs)} ms.`));
      if (!plugin.loaded) timing.addButton(b => b.setButtonText('Load now').onClick(async () => { await plugin.registry(); this.display(); }));
      // Several of the sets' licences ask for attribution.
      containerEl.createEl('p', { text: 'Artwork in the pack:' });
      const list = containerEl.createEl('ul', { cls: 'ice-sets' });
      for (const s of info.sources) list.createEl('li', { text: [s.credit || s.label, s.by?.replace('{os}', 'your device'), s.license, s.link].filter(Boolean).join(' · ') });
    }
  }
}
