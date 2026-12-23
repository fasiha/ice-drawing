// Just enough of the Obsidian API to run the plugin in a plain browser (test/run.mjs).
const make = (parent, tag, o = {}) => {
  const e = document.createElement(tag);
  if (o.cls) e.className = o.cls;
  if (o.text) e.textContent = o.text;
  for (const [k, v] of Object.entries(o.attr || {})) e.setAttribute(k, v);
  if (o.type) e.type = o.type;
  if (o.placeholder) e.placeholder = o.placeholder;
  parent.append(e); return e;
};
Object.assign(HTMLElement.prototype, {
  createEl(tag, o) { return make(this, tag, o); }, createDiv(o) { return make(this, 'div', o); }, createSpan(o) { return make(this, 'span', o); },
  empty() { this.replaceChildren(); }, addClass(...c) { this.classList.add(...c); }, setText(t) { this.textContent = t; }, hide() { this.style.display = 'none'; },
});
export const notices = [];
export class Notice { constructor(t) { this.setMessage(t); } setMessage(t) { notices.push(t); } hide() {} }
export const Platform = { isPhone: true };
export const debounce = f => { let t; return () => { clearTimeout(t); t = setTimeout(f, 10); }; };
export async function requestUrl({ url }) {
  const r = await fetch(url.replace('https://ice-drawing.github.io/', '/'));
  if (!r.ok) throw new Error(r.status);
  return { text: await r.text() };
}
export class Plugin {
  constructor(app, manifest) { this.app = app; this.manifest = manifest; this.commands = {}; }
  async loadData() { return this.data; } async saveData(d) { this.data = structuredClone(d); }
  registerMarkdownCodeBlockProcessor(_, f) { this.processor = f; } registerEditorSuggest(s) { this.suggest = s; }
  registerView() {} addSettingTab() {} addCommand(c) { this.commands[c.id] = c; } addRibbonIcon() {} registerEditorExtension() {} registerEvent() {}
}
export class ItemView {}
export class Modal {
  constructor(app) { this.app = app; this.modalEl = document.createElement('div'); this.titleEl = make(this.modalEl, 'div'); this.contentEl = make(this.modalEl, 'div', { cls: 'modal-content' }); }
  open() { this.modalEl.className = 'modal'; document.body.append(this.modalEl); this.onOpen(); }
  close() { this.onClose(); this.modalEl.remove(); }
}
export class MarkdownView {}
export class MarkdownRenderChild { constructor(el) { this.containerEl = el; } }
export class PluginSettingTab {}
export class Setting {}
export class EditorSuggest { constructor() { this.scope = { register() {} }; this.context = null; } close() {} }
