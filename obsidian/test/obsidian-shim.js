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
export const notices = [];  // elements, so their current text can be read
export class Notice { constructor(content) { this.el = document.createElement('div'); this.el.append(content); notices.push(this.el); } hide() {} }
export const Platform = { isPhone: true };
export const debounce = f => { let t; return () => { clearTimeout(t); t = setTimeout(f, 10); }; };
// Tests can watch or interfere: net.handle(path, fetchIt) returns the response bytes, or throws.
export const net = { log: [], handle: null };
export async function requestUrl({ url }) {
  const path = url.replace('https://ice-drawing.github.io/', '');
  net.log.push(path);
  const fetchIt = async () => {
    const r = await fetch('/' + path);
    if (!r.ok) throw new Error(r.status);
    return r.arrayBuffer();
  };
  return { arrayBuffer: await (net.handle ? net.handle(path, fetchIt) : fetchIt()) };
}
export class Plugin {
  constructor(app, manifest) { this.app = app; this.manifest = manifest; this.commands = {}; }
  async loadData() { return this.data; } async saveData(d) { this.data = structuredClone(d); }
  registerMarkdownCodeBlockProcessor(_, f) { this.processor = f; } registerEditorSuggest(s) { this.suggest = s; }
  registerView() {} addSettingTab(t) { this.tab = t; } addCommand(c) { this.commands[c.id] = c; } addRibbonIcon() {} registerEditorExtension() {} registerEvent() {}
}
export class ItemView {}
export class Modal {
  constructor(app) { this.app = app; this.modalEl = document.createElement('div'); this.titleEl = make(this.modalEl, 'div'); this.contentEl = make(this.modalEl, 'div', { cls: 'modal-content' }); }
  open() { this.modalEl.className = 'modal'; document.body.append(this.modalEl); this.onOpen(); }
  close() { this.onClose(); this.modalEl.remove(); }
}
export class MarkdownView {}
export class MarkdownRenderChild { constructor(el) { this.containerEl = el; } }
export class PluginSettingTab { constructor(app) { this.app = app; this.containerEl = document.createElement('div'); } }
export class Setting {
  constructor(parent) { this.el = make(parent, 'div', { cls: 'setting' }); this.name = make(this.el, 'b'); this.desc = make(this.el, 'span'); }
  setName(t) { this.name.textContent = t; return this; }
  setDesc(t) { this.desc.textContent = t; return this; }
  addButton(f) {
    const el = make(this.el, 'button');
    const b = { setButtonText(t) { el.textContent = t; return b; }, onClick(g) { el.onclick = g; return b; } };
    f(b); return this;
  }
}
export class EditorSuggest { constructor() { this.scope = { register() {} }; this.context = null; } close() {} }
