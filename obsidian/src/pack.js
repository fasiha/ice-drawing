// The glyph pack: the site's own data files, downloaded once per device into <plugin folder>/pack/.
// pack/installed.json is written last, so its presence means the download finished.
import { requestUrl } from 'obsidian';
import { Registry } from '../../js/glyphs.js';
import { prepareSvg } from '../../js/inline-svg.js';

const SITE = 'https://ice-drawing.github.io/';
const SETS = ['emoji', 'symbols', 'openmoji', 'maki'];
const FORMAT = 1;
const VIRTUAL = 'https://pack.invalid/';  // stands for the pack folder in the registry's URLs; never fetched

export class Pack {
  constructor(adapter, dir) { this.adapter = adapter; this.dir = `${dir}/pack`; this.shards = new Map(); }

  async installed() {
    try {
      const info = JSON.parse(await this.adapter.read(`${this.dir}/installed.json`));
      return info.format === FORMAT ? info : null;
    } catch { return null; }
  }

  async write(path, text) {
    const parts = `${this.dir}/${path}`.split('/');
    for (let i = 1; i < parts.length; i++) {
      const d = parts.slice(0, i).join('/');
      if (!(await this.adapter.exists(d))) await this.adapter.mkdir(d).catch(async e => { if (!(await this.adapter.exists(d))) throw e; });
    }
    await this.adapter.write(`${this.dir}/${path}`, text);
  }

  async download(onProgress = () => {}) {
    const get = async path => {
      for (let attempt = 1; ; attempt++) {
        try { return (await requestUrl({ url: SITE + path })).text; }
        catch (e) { if (attempt >= 3) throw new Error(`${path}: ${e.message || e}`); }
        await new Promise(r => setTimeout(r, 800 * attempt));
      }
    };
    const sources = JSON.parse(await get('data/sources.json')).filter(s => SETS.includes(s.id));
    const all = JSON.parse(await get('data/bundles.json'));
    const bundles = Object.fromEntries(SETS.filter(id => all[id]).map(id => [id, all[id]]));
    const indexes = sources.map(s => new URL(s.url, `${VIRTUAL}data/`).pathname.slice(1));
    const files = [...indexes, ...Object.values(bundles).flatMap(b => b.urls)];

    if (await this.adapter.exists(`${this.dir}/installed.json`)) await this.adapter.remove(`${this.dir}/installed.json`);
    let done = 0, next = 0, failed = null;
    onProgress(0, files.length);
    const worker = async () => {
      while (next < files.length && !failed) {
        const i = next++, path = files[i];
        try {
          const text = await get(path);
          const s = indexes.indexOf(path);
          if (s >= 0 && bundles[sources[s].id] && bundles[sources[s].id].len !== text.length)
            throw new Error(`${path} doesn't match its bundles (site mid-update?); try again later`);
          await this.write(path, text);
          onProgress(++done, files.length);
        } catch (e) { failed = e; }
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    if (failed) throw failed;
    await this.write('data/sources.json', JSON.stringify(sources));
    await this.write('data/bundles.json', JSON.stringify(bundles));
    await this.write('installed.json', JSON.stringify({ format: FORMAT, sets: SETS, files: files.length, at: new Date().toISOString() }));
    this.shards.clear();
  }

  async loadRegistry() {
    const get = async url => {
      const path = `${this.dir}/${decodeURIComponent(new URL(url).pathname.slice(1))}`;
      const text = await this.adapter.read(path);
      return { ok: true, text: async () => text, json: async () => JSON.parse(text) };
    };
    const registry = await new Registry().load('data/sources.json', { get, page: VIRTUAL });
    await registry.ready;
    if (!registry.all.length) throw new Error('the glyph pack is empty or unreadable');
    return registry;
  }

  shard({ url, root }) {
    if (!this.shards.has(url)) {
      const p = this.adapter.read(`${this.dir}/${new URL(url).pathname.slice(1)}`)
        .then(t => new Map(Object.entries(JSON.parse(t)).map(([k, svg]) => [new URL(k, root).href, svg])));
      p.catch(() => this.shards.delete(url));
      this.shards.set(url, p);
    }
    return this.shards.get(url);
  }

  // render.js art loader. SVG text goes into data: URLs or inline, so there are no blob URLs to free.
  async art(el, g, inline) {
    if (!g.shard) return;
    const text = (await this.shard(g.shard)).get(g.svg);
    if (!text) return;
    const dataUrl = () => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`;
    if (g.multicolor) {
      const im = new Image(); im.src = dataUrl(); im.alt = g.name; el.replaceChildren(im);
    } else if (inline) {
      const html = prepareSvg(text);
      if (!html) return;
      const t = document.createElement('template'); t.innerHTML = html;
      el.replaceChildren(t.content); el.classList.add('inline');
    } else el.style.setProperty('--src', `url("${dataUrl().replace(/'/g, '%27')}")`);
  }
}
