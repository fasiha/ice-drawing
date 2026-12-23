// The glyph pack: the site's own data files, downloaded per device into <plugin folder>/pack/.
//
// pack/installed.json is the pack: the source list, the shard index, and for each of the site's paths the local
// file holding it, with that file's hash. Downloaded files are named by their hash and never overwritten, so an
// update leaves the installed pack whole until installed.json is rewritten at the end. pack/pending.json lists
// what an unfinished download already has. Packs from format 1 (files at the site's own paths) still load.
import { requestUrl } from 'obsidian';
import { Registry } from '../../js/glyphs.js';
import { prepareSvg } from '../../js/inline-svg.js';

const SITE = 'https://ice-drawing.github.io/';
const EXCLUDED = ['nounproject'];  // licensed for local use only: it must never be downloaded
const FORMAT = 2;
const WORKERS = 4;
const TIMEOUT = 90000;
const CACHE_BYTES = 8e6;  // parsed shards kept in memory, by file size (all of them would be ~90 MB)
const VIRTUAL = 'https://pack.invalid/';  // stands for the pack folder in the registry's URLs; never fetched

export class Cancelled extends Error { constructor() { super('cancelled'); this.name = 'Cancelled'; } }

const excluded = (id, path) => EXCLUDED.includes(id) || EXCLUDED.some(x => path.includes(`${x}/`));
const sitePath = url => decodeURIComponent(new URL(url, `${VIRTUAL}data/`).pathname.slice(1));
const decode = bytes => new TextDecoder().decode(bytes);  // drops a BOM, as fetch().text() does
const hash = async bytes => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].slice(0, 8)
  .map(b => b.toString(16).padStart(2, '0')).join('');

export class Pack {
  constructor(adapter, dir) {
    this.adapter = adapter; this.dir = `${dir}/pack`; this.cacheLimit = CACHE_BYTES;
    this.files = {};  // of the loaded registry: site path -> {f, n}
    this.shards = new Map(); this.cached = 0;  // least recently used first
    this.waiting = new Map();  // element -> glyph, not yet scrolled into view
    this.dirs = new Set();
  }

  async json(name) {
    try { return JSON.parse(await this.adapter.read(`${this.dir}/${name}`)); } catch { return null; }
  }

  // What's installed, in either format: {format, at, sources, bundles, files: {path: {f, n?, h?, stamp?}}}.
  async current() {
    const info = await this.json('installed.json');
    if (info?.format === FORMAT) return info;
    if (info?.format !== 1) return null;
    const sources = await this.json('data/sources.json'), bundles = await this.json('data/bundles.json');
    if (!sources || !bundles) return null;
    const paths = [...sources.map(s => sitePath(s.url)), ...Object.values(bundles).flatMap(b => b.urls)];
    return { format: 1, at: info.at, sources, bundles, files: Object.fromEntries(paths.map(p => [p, { f: p }])) };
  }

  // For the UI: {info: {format, at, sets, sources, bytes} | null, partial: a download was interrupted}.
  async status() {
    const cur = await this.current();
    const partial = await this.adapter.exists(`${this.dir}/pending.json`);
    if (!cur) return { info: null, partial };
    let bytes = 0;
    for (const x of Object.values(cur.files)) bytes += x.n ?? (await this.adapter.stat(`${this.dir}/${x.f}`))?.size ?? 0;
    return { info: { format: cur.format, at: cur.at, sources: cur.sources, sets: cur.sources.map(s => s.id), bytes }, partial };
  }

  async ensureDir(path) {
    const parts = `${this.dir}/${path}`.split('/');
    for (let i = 1; i < parts.length; i++) {
      const d = parts.slice(0, i).join('/');
      if (this.dirs.has(d)) continue;
      if (!(await this.adapter.exists(d))) await this.adapter.mkdir(d).catch(async e => { if (!(await this.adapter.exists(d))) throw e; });
      this.dirs.add(d);
    }
  }

  async write(path, text) { await this.ensureDir(path); await this.adapter.write(`${this.dir}/${path}`, text); }
  async remove(path) { if (await this.adapter.exists(`${this.dir}/${path}`)) await this.adapter.remove(`${this.dir}/${path}`); }
  async has(rec) { return !!rec && (await this.adapter.stat(`${this.dir}/${rec.f}`))?.size === rec.n; }

  // Downloads, resumes, upgrades or updates, fetching only what isn't already here. The installed pack is
  // replaced only once everything is in; `force` ignores what's here. Returns {changed, fetched}; throws
  // Cancelled when `signal` aborts, keeping finished files for next time.
  async sync({ force = false, onProgress = () => {}, signal } = {}) {
    this.dirs.clear();
    const stop = () => { if (signal?.aborted) throw new Cancelled(); };
    // Abandons a request on cancel or timeout (requestUrl can't abort one; its result is just dropped).
    const request = async path => {
      stop();
      let timer, onAbort;
      try {
        return await Promise.race([
          requestUrl({ url: SITE + path }).then(r => r.arrayBuffer),
          new Promise((_, no) => {
            timer = setTimeout(() => no(new Error('timed out')), TIMEOUT);
            signal?.addEventListener('abort', onAbort = () => no(new Cancelled()), { once: true });
          }),
        ]);
      } finally { clearTimeout(timer); signal?.removeEventListener('abort', onAbort); }
    };
    const get = async (path, want) => {
      for (let attempt = 1; ; attempt++) {
        try {
          const bytes = await request(path), h = await hash(bytes);
          if (want && h !== want) throw new Error("doesn't match the site's file list (site mid-update?); try again later");
          return { bytes, h };
        } catch (e) {
          if (e instanceof Cancelled) throw e;
          if (attempt >= 3) throw new Error(`${path}: ${e.message || e}`);
        }
        await new Promise(r => setTimeout(r, 800 * attempt));
      }
    };

    onProgress({ step: 'Reading the glyph list' });
    const manifest = [await get('data/sources.json'), await get('data/bundles.json')];
    const sources = JSON.parse(decode(manifest[0].bytes))
      .filter(s => !excluded(s.id, s.url))
      .map(({ crops, ...s }) => s);  // crop images aren't part of the pack
    const all = JSON.parse(decode(manifest[1].bytes));
    const hashes = all.files ?? null;  // older deployments have no per-file hashes
    const bundles = Object.fromEntries(sources.filter(s => all[s.id]).map(s => [s.id, all[s.id]]));
    const stamps = {};
    for (const s of sources) stamps[s.id] = await hash(new TextEncoder().encode(JSON.stringify(bundles[s.id] ?? null)));
    const indexes = sources.map(s => ({ path: sitePath(s.url), id: s.id }));
    const shards = sources.flatMap(s => (bundles[s.id]?.urls ?? []).map(path => ({ path, id: s.id, shard: true })))
      .filter(x => !excluded(x.id, x.path));

    const old = force ? null : await this.current();
    if (old?.format === 1) {  // hash the old files, to see which are still good
      onProgress({ step: 'Checking the glyphs already here' });
      const owner = Object.fromEntries([...old.sources.map(s => [sitePath(s.url), s.id]),
        ...Object.entries(old.bundles).flatMap(([id, b]) => b.urls.map(u => [u, id]))]);
      for (const [path, rec] of Object.entries(old.files)) {
        stop();
        try {
          const bytes = await this.adapter.readBinary(`${this.dir}/${rec.f}`);
          Object.assign(rec, { h: await hash(bytes), n: bytes.byteLength, id: owner[path] });
        } catch { delete old.files[path]; }
      }
      for (const [path, rec] of Object.entries(old.files)) {
        const id = rec.id, b = old.bundles[id];
        const entry = await hash(new TextEncoder().encode(JSON.stringify(b ?? null)));
        const index = old.files[sitePath(old.sources.find(s => s.id === id).url)];
        rec.stamp = b?.urls.includes(path) ? `${entry}.${index?.h}` : entry;
      }
    }
    const pending = (!force && (await this.json('pending.json'))?.files) || {};
    let saving = Promise.resolve();
    const savePending = () => saving = saving.then(() => this.write('pending.json', JSON.stringify({ files: pending })));
    if (force) await this.remove('pending.json');
    await savePending();

    const files = {};
    const total = indexes.length + shards.length;
    const totalBytes = hashes ? [...indexes, ...shards].reduce((n, x) => n + (hashes[x.path]?.[1] ?? 0), 0) : 0;
    let done = 0, bytesDone = 0, fetched = 0, fetchedBytes = 0;
    const report = () => onProgress({ done, total, bytesDone, totalBytes, fetchedBytes });
    report();

    const take = async ({ path, id, shard }) => {
      // Without hashes, a file is still good if its source's entry in the shard index is unchanged, and for a
      // shard the source's index file too. An index itself is then always fetched again, except to resume.
      const stamp = shard ? `${stamps[id]}.${files[sitePath(sources.find(s => s.id === id).url)].h}` : stamps[id];
      const want = hashes?.[path]?.[0];
      let rec = null;
      for (const [c, isPending] of [[pending[path], true], [old?.files[path], false]]) {
        const good = want ? c?.h === want : c?.stamp === stamp && (isPending || shard);
        if (good && await this.has(c)) { rec = { f: c.f, h: c.h, n: c.n, stamp }; break; }
      }
      if (!rec) {
        const { bytes, h } = await get(path, want);
        if (!shard && bundles[id] && bundles[id].len !== decode(bytes).length)
          throw new Error(`${path} doesn't match its shard index (site mid-update?); try again later`);
        stop();
        const same = old?.files[path];
        rec = { f: same?.h === h && await this.has(same) ? same.f : `files/${h}${path.slice(path.lastIndexOf('.'))}`, h, n: bytes.byteLength, stamp };
        // Downloading again also repairs a file that has the right size but the wrong contents.
        const intact = await this.has(rec) && (!force || await hash(await this.adapter.readBinary(`${this.dir}/${rec.f}`)) === h);
        if (!intact) { await this.ensureDir(rec.f); await this.adapter.writeBinary(`${this.dir}/${rec.f}`, bytes); }
        pending[path] = rec;
        await savePending();
        fetched++; fetchedBytes += rec.n;
      }
      files[path] = rec;
      done++; bytesDone += rec.n;
      report();
    };

    // Indexes first: judging a shard needs its source's index.
    for (const list of [indexes, shards]) {
      let next = 0, failed = null;
      await Promise.all(Array.from({ length: WORKERS }, async () => {
        while (next < list.length && !failed) {
          try { stop(); await take(list[next++]); } catch (e) { failed ??= e; }
        }
      }));
      if (failed) { await saving; throw failed; }  // every worker has stopped writing by now
    }

    // Without hashes, a deployment during the download would go unnoticed: make sure the site hasn't changed.
    if (!hashes && fetched) {
      for (const [i, path] of ['data/sources.json', 'data/bundles.json'].entries())
        if ((await get(path)).h !== manifest[i].h) throw new Error('the site changed during the download; try again');
    }
    stop();

    const installed = { format: FORMAT, at: new Date().toISOString(), sources, bundles, files };
    const signature = p => JSON.stringify([p.sources, p.bundles, Object.keys(p.files).sort().map(k => [k, p.files[k].h])]);
    const changed = old?.format !== FORMAT || signature(old) !== signature(installed);
    if (changed) {
      Object.assign(pending, files);
      await savePending();  // so a torn write of installed.json costs nothing
      await this.write('installed.json', JSON.stringify(installed));
    }
    await this.remove('pending.json');
    return { changed, fetched, fetchedBytes };
  }

  // Deletes files the installed pack doesn't use. Call once nothing still reads the previous one.
  async collect() {
    const info = await this.json('installed.json');
    if (info?.format !== FORMAT || await this.adapter.exists(`${this.dir}/pending.json`)) return;
    const keep = new Set(['installed.json', ...Object.values(info.files).map(x => x.f)].map(f => `${this.dir}/${f}`));
    const walk = async folder => {
      if (!(await this.adapter.exists(folder))) return;
      const { files, folders } = await this.adapter.list(folder);
      for (const f of files) if (!keep.has(f)) await this.adapter.remove(f);
      for (const f of folders) await walk(f);
    };
    for (const sub of ['files', 'bundles', 'sources', 'data']) await walk(`${this.dir}/${sub}`);
  }

  async loadRegistry() {
    const cur = await this.current();
    if (!cur) throw new Error('no glyph pack');
    const made = { 'data/sources.json': cur.sources, 'data/bundles.json': cur.bundles };
    const get = async url => {
      const path = sitePath(url);
      const text = made[path] ? JSON.stringify(made[path]) : await this.adapter.read(`${this.dir}/${cur.files[path].f}`);
      return { ok: true, text: async () => text, json: async () => JSON.parse(text) };
    };
    const registry = await new Registry().load('data/sources.json',
      { get, page: VIRTUAL, pause: () => new Promise(r => setTimeout(r)) });
    await registry.ready;
    // All or nothing: with a source missing, bare ids would silently resolve differently.
    const missing = cur.sources.filter(s => !registry.sources.some(x => x.id === s.id));
    if (missing.length || !registry.all.length) throw new Error(`can't read ${missing.map(s => s.id).join(', ') || 'any glyphs'}`);
    this.files = cur.files;
    this.clearCache();
    return registry;
  }

  clearCache() { this.shards.clear(); this.cached = 0; }

  // The shard's SVGs by URL. Least recently used shards are dropped beyond cacheLimit.
  shard({ url, root }) {
    let entry = this.shards.get(url);
    if (entry) { this.shards.delete(url); this.shards.set(url, entry); return entry.svgs; }
    const rec = this.files[sitePath(url)];
    if (!rec) return Promise.reject(new Error(`not in the pack: ${sitePath(url)}`));
    entry = { size: rec.n ?? 4e5 };
    entry.svgs = this.adapter.read(`${this.dir}/${rec.f}`)
      .then(t => new Map(Object.entries(JSON.parse(t)).map(([k, svg]) => [new URL(k, root).href, svg])));
    entry.svgs.catch(() => { if (this.shards.get(url) === entry) { this.shards.delete(url); this.cached -= entry.size; } });
    this.shards.set(url, entry);
    this.cached += entry.size;
    for (const [key, old] of this.shards) {
      if (this.cached <= this.cacheLimit || old === entry) break;
      this.shards.delete(key); this.cached -= old.size;
    }
    return entry.svgs;
  }

  // render.js art loader. Outside the story (the grid and suggestions), artwork is loaded only when its element
  // comes into view: a page of the grid is hundreds of cells, and search results are spread over many shards.
  art(el, g, inline) {
    const popout = globalThis.activeDocument && globalThis.activeDocument !== document;  // the observer can't see into it
    if (inline || popout || !globalThis.IntersectionObserver) return this.draw(el, g, inline);
    this.observer ??= new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) {
        const glyph = isIntersecting && this.waiting.get(target);
        if (!glyph) continue;
        this.observer.unobserve(target); this.waiting.delete(target);
        this.draw(target, glyph, false);
      }
    });
    this.waiting.set(el, g);
    this.observer.observe(el);
    // Forget cells that were replaced before being seen (later, as new cells aren't in the page yet).
    if (this.waiting.size > 1500) this.pruning ??= setTimeout(() => {
      this.pruning = null;
      for (const e of this.waiting.keys()) if (!e.isConnected) { this.observer.unobserve(e); this.waiting.delete(e); }
    }, 500);
  }

  // SVG text goes into data: URLs or inline, so there are no blob URLs to free.
  async draw(el, g, inline) {
    let text;
    try { text = g.shard && (await this.shard(g.shard)).get(g.svg); }
    catch (e) { console.warn('ice-drawing: art', g.id, e); }
    const html = text && inline && !g.multicolor && prepareSvg(text);
    if (!text || (inline && !g.multicolor && !html)) {  // artwork that isn't in the pack: say so, don't leave a gap
      el.className = 'layer noart'; el.textContent = '▯'; el.title = `${g.source}/${g.id}: no artwork`;
      return;
    }
    const dataUrl = () => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`;
    if (g.multicolor) {
      const im = new Image(); im.src = dataUrl(); im.alt = g.name; el.replaceChildren(im);
    } else if (inline) {
      const t = document.createElement('template'); t.innerHTML = html;
      el.replaceChildren(t.content); el.classList.add('inline');
    } else el.style.setProperty('--src', `url("${dataUrl().replace(/'/g, '%27')}")`);
  }

  dispose() { this.observer?.disconnect(); this.waiting.clear(); clearTimeout(this.pruning); this.clearCache(); }
}
