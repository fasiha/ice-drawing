// Downloading: everything once, then resume, cancel, updates and the format 1 upgrade on a few small sets.
import { net } from './obsidian-shim.js';
import { Pack, Cancelled } from '../src/pack.js';

export function memoryAdapter() {
  const files = new Map(), dirs = new Set(['p']), text = new TextDecoder(), bytes = new TextEncoder();
  const parent = p => p.slice(0, p.lastIndexOf('/'));
  const need = p => { if (!files.has(p)) throw new Error('missing ' + p); return files.get(p); };
  const put = (p, b) => { if (!dirs.has(parent(p))) throw new Error('no dir ' + p); files.set(p, b); };
  return {
    files,
    async read(p) { return text.decode(need(p)); },
    async readBinary(p) { return need(p).slice().buffer; },
    async write(p, t) { put(p, bytes.encode(t)); },
    async writeBinary(p, b) { put(p, new Uint8Array(b.slice(0))); },
    async exists(p) { return files.has(p) || dirs.has(p); },
    async stat(p) { return files.has(p) ? { size: files.get(p).length } : null; },
    async mkdir(p) { dirs.add(p); },
    async remove(p) { files.delete(p); },
    async list(d) { return { files: [...files.keys()].filter(p => parent(p) === d), folders: [...dirs].filter(p => parent(p) === d) }; },
  };
}

const utf8 = new TextEncoder(), str = b => new TextDecoder().decode(b);
const hash = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].slice(0, 8).map(x => x.toString(16).padStart(2, '0')).join('');
const raw = async path => (await fetch('/' + path)).arrayBuffer();
const data = () => net.log.filter(p => !/^data\/(sources|bundles)\.json$/.test(p));  // glyph files requested

export async function packTests(plugin, check) {
  const { pack } = plugin, live = JSON.parse(str(await raw('data/sources.json')));
  const all = (await pack.status()).info;
  check('every set but Noun Project, in order', all.sets.join() === live.map(s => s.id).filter(x => x !== 'nounproject').join(), `${all.sets.length} sets, ${(all.bytes / 1e6).toFixed(1)} MB`);
  check('nounproject never requested or stored', ![...net.log, ...pack.adapter.files.keys()].some(p => p.includes('nounproject')));
  const reg = await plugin.registry();
  check('bare ids as on the site', reg.get('dash-paren').source === 'custom' && reg.get('cafe').source === live.find(s => reg.byKey.has(`${s.id}/cafe`)).id && reg.get('account').source === 'mdi');

  // Memory bound: draw art from every set's shards.
  pack.cacheLimit = 2e6;
  const bySh = [...new Map(reg.all.filter(g => g.shard).map(g => [g.shard.url, g])).values()];
  let most = 0;
  for (const g of bySh.slice(0, 40)) { await pack.draw(document.createElement('span'), g, false); most = Math.max(most, pack.cached); }
  check('shard cache bounded', most <= 2e6 && pack.shards.size < 20, `${pack.shards.size} shards, ${most} bytes`);
  pack.cacheLimit = 8e6;
  const el = document.createElement('span');
  await pack.draw(el, { ...bySh[0], shard: undefined }, false);
  check('artwork outside the shards shows a mark', el.textContent === '▯' && el.classList.contains('noart'));

  const tab = plugin.tab;
  await tab.display();
  const shown = tab.containerEl.textContent;
  check('settings: size, timing, credits', /16 sets, \d+ MB/.test(shown) && /glyphs, loaded in \d+ ms/.test(shown) && shown.includes('CC BY-SA'));
  tab.hide();

  // From here: a site with a few small sets (the Noun Project still listed, even with shards), with or without hashes.
  const SETS = ['emoji', 'custom', 'maki', 'temaki', 'aiga', 'countries', 'nounproject'];
  const site = { hashes: true, edits: new Map(), during: null };
  const manifest = async () => {
    const bundles = JSON.parse(str(await raw('data/bundles.json')));
    const files = bundles.files;
    for (const [path, body] of site.edits) if (files[path]) files[path] = [await hash(body), body.byteLength];
    bundles.nounproject = { len: 1, urls: ['bundles/nounproject-0.json'], of: 'Ā' };
    for (const [id, index] of [['maki', 'sources/maki/index.jsonl']])
      if (site.edits.has(index)) bundles[id].len = str(site.edits.get(index)).length;
    if (!site.hashes) delete bundles.files;
    return bundles;
  };
  let failOn = null, cancel = null, fetched = 0;
  net.handle = async (path, fetchIt) => {
    if (path === 'data/sources.json') return utf8.encode(JSON.stringify(live.filter(s => SETS.includes(s.id)))).buffer;
    if (path === 'data/bundles.json') return utf8.encode(JSON.stringify(await manifest())).buffer;
    if (failOn?.(path)) throw new Error('connection lost');
    if (cancel && ++fetched === cancel.after) cancel.controller.abort();
    return site.edits.has(path) ? site.edits.get(path).slice(0) : fetchIt();
  };
  const fresh = () => new Pack(memoryAdapter(), 'p');
  const run = async (p, options) => { net.log.length = 0; try { return await p.sync(options); } catch (e) { return { error: e }; } };
  const installed = p => p.json('installed.json');
  const noun = () => net.log.some(p => p.includes('nounproject'));
  const loads = async p => (await p.loadRegistry()).all.length;

  for (const hashes of [true, false]) {
    site.hashes = hashes; site.edits.clear();
    const tag = hashes ? 'hashes' : 'no hashes';
    const p = fresh(), stored = () => [...p.adapter.files.keys()].filter(x => x.includes('/files/')).length;

    let controller = new AbortController();
    cancel = { after: 7, controller }; fetched = 0;
    let r = await run(p, { signal: controller.signal });
    const kept = stored(), first = data();
    check(`${tag}: cancel`, r.error instanceof Cancelled && kept >= 3 && !(await installed(p)) && (await p.status()).partial, `${kept} kept`);
    cancel = null;

    failOn = path => path.startsWith('bundles/temaki');
    r = await run(p);
    check(`${tag}: failed download is resumable`, /connection lost/.test(r.error?.message) && !(await installed(p)));
    failOn = null;
    const have = new Set(Object.keys((await p.json('pending.json')).files));
    r = await run(p);
    check(`${tag}: resume skips finished files`, !r.error && data().every(x => !have.has(x)) && !noun() && first.length > 0, `${have.size} had, ${data().length} fetched; ${r.error?.message ?? ''}`);
    const count = await loads(p), before = await installed(p);

    r = await run(p);
    const indexes = data().filter(x => !x.startsWith('bundles/'));
    check(`${tag}: nothing changed`, !r.changed && data().every(x => !x.startsWith('bundles/')) && (hashes ? !data().length : indexes.length === 6), `${data().length} fetched`);

    // A keyword edit in Maki's index, and (with hashes) a redrawn icon in Temaki.
    const index = utf8.encode(str(await raw('sources/maki/index.jsonl')).replace('cafe', 'cafx'));
    const shard = utf8.encode(str(await raw('bundles/temaki-0.json')).replace('<svg', '<svg data-new="1"')).buffer;
    site.edits.set('sources/maki/index.jsonl', index.buffer);
    if (hashes) site.edits.set('bundles/temaki-0.json', shard);

    failOn = path => path === 'sources/maki/index.jsonl';
    r = await run(p);
    check(`${tag}: failed update keeps the old pack`, !!r.error && (await installed(p)).at === before.at && await loads(p) === count);
    failOn = null;
    r = await run(p);
    await p.collect();
    const got = data().filter(x => !hashes ? x.startsWith('bundles/') : true).sort();
    const want = hashes ? 'bundles/temaki-0.json,sources/maki/index.jsonl' : 'bundles/maki-0.json,bundles/maki-1.json,bundles/maki-2.json';
    const after = await installed(p);
    const used = new Set(Object.values(after.files).map(x => x.f));
    check(`${tag}: update fetches only what changed`, r.changed && got.join() === want && await loads(p) === count, got.join(' '));
    check(`${tag}: replaced files are deleted`, stored() === used.size && !(await p.status()).partial, `${stored()} stored, ${used.size} used`);

    r = await run(p, { force: true });
    check(`${tag}: download again fetches everything`, !r.error && data().length === Object.keys(after.files).length);
    site.edits.clear();
  }

  // Without hashes, a deployment in the middle of a download must not be installed.
  site.hashes = false;
  {
    const p = fresh();
    let seen = 0;
    const handle = net.handle;
    net.handle = async (path, fetchIt) => {
      if (path === 'data/bundles.json' && seen++) return utf8.encode(JSON.stringify({ ...await manifest(), extra: 1 })).buffer;
      return handle(path, fetchIt);
    };
    const r = await run(p);
    check('site changed during download: not installed', /changed during/.test(r.error?.message) && !(await installed(p)));
    net.handle = handle;
  }

  // A format 1 pack, as step 1 wrote it.
  for (const hashes of [true, false]) {
    site.hashes = hashes;
    const tag = `format 1, ${hashes ? 'hashes' : 'no hashes'}`;
    const p = fresh(), ids = ['emoji', 'maki'];
    const sources = live.filter(s => ids.includes(s.id)), bundles = { maki: (await manifest()).maki };
    await p.write('data/sources.json', JSON.stringify(sources));
    await p.write('data/bundles.json', JSON.stringify(bundles));
    const old = ['sources/unicode-emoji/index.jsonl', 'sources/maki/index.jsonl', ...bundles.maki.urls];
    for (const path of old) await p.write(path, str(await raw(path)));
    await p.write('installed.json', JSON.stringify({ format: 1, sets: ids, at: new Date().toISOString() }));
    const count = await loads(p);
    check(`${tag}: still loads`, count > 2000 && (await p.status()).info.format === 1, `${count}`);

    const controller = new AbortController();
    cancel = { after: 4, controller }; fetched = 0;
    await run(p, { signal: controller.signal });
    cancel = null;
    check(`${tag}: cancelled upgrade keeps it`, (await installed(p)).format === 1 && await loads(p) === count);
    const r = await run(p);
    await p.collect();
    const info = await installed(p);
    check(`${tag}: upgrade reuses its shards`, !r.error && info.format === 2 && info.files['bundles/maki-0.json'].f === 'bundles/maki-0.json'
      && !data().some(x => x.startsWith('bundles/maki')) && await loads(p) > count, r.error?.message ?? `${data().length} fetched`);
    check(`${tag}: old leftovers removed`, !p.adapter.files.has('p/pack/data/bundles.json') && p.adapter.files.has('p/pack/bundles/maki-0.json'));
  }
  net.handle = null;
}
