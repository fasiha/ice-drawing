// MEASURE=1 node test/run.mjs: load time, heap, longest stall and search latency in Chromium, on the real data.
import { Registry } from '../../js/glyphs.js';
import { Pack } from '../src/pack.js';
import { attachBrowser } from '../../js/browser.js';
import { setArtLoader } from '../../js/render.js';
import { memoryAdapter } from './packs.js';

const measure = async which => {
  const adapter = memoryAdapter(), pack = new Pack(adapter, 'p');
  const live = await (await fetch('/data/sources.json')).json(), bundles = await (await fetch('/data/bundles.json')).json();
  const sources = live.filter(s => s.id !== 'nounproject' && (which === 'all' || ['emoji', 'symbols', 'openmoji', 'maki'].includes(s.id)));
  const installed = { format: 2, sources, bundles: {}, files: {} };
  for (const s of sources) {
    const b = bundles[s.id], paths = [new URL(s.url, 'https://x/data/').pathname.slice(1), ...(b?.urls ?? [])];
    if (b) installed.bundles[s.id] = b;
    for (const path of paths) {
      const bytes = await (await fetch('/' + path)).arrayBuffer();
      await pack.ensureDir(path); await adapter.writeBinary(`p/pack/${path}`, bytes);
      installed.files[path] = { f: path, n: bytes.byteLength };
    }
  }
  setArtLoader((el, g, inline) => pack.art(el, g, inline));
  await pack.write('installed.json', JSON.stringify(installed));
  const heap = async () => { window.gc?.(); await new Promise(r => setTimeout(r, 300)); return performance.memory.usedJSHeapSize; };
  let longest = 0;
  new PerformanceObserver(l => { for (const e of l.getEntries()) longest = Math.max(longest, e.duration); }).observe({ entryTypes: ['longtask'] });
  const h0 = await heap(); longest = 0;
  const began = performance.now();
  let t = performance.now();
  const registry = await pack.loadRegistry();
  const out = { which, glyphs: registry.all.length, loadMs: Math.round(performance.now() - t) };
  out.heapMB = Math.round((await heap() - h0) / 1e6); out.loadStallMs = Math.round(longest);

  // The browse panel, with artwork loading as in the plugin.
  const root = document.body.appendChild(document.createElement('div'));
  root.className = 'ice-drawing ice-explorer'; root.style.cssText = 'position:fixed;inset:0;background:#fff';
  root.innerHTML = '<input class="ice-search"><div class="browse-body"><div><div class="tree"></div></div><div><div class="grid"></div><div class="detail"></div></div></div>';
  const q = s => root.querySelector(s);
  const frame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r)));
  t = performance.now();
  attachBrowser({ input: q('input'), tree: q('.tree'), grid: q('.grid'), detail: q('.detail') }, registry, () => {});
  await frame(); out.openGridMs = Math.round(performance.now() - t);
  const keys = [];
  for (const word of ['cafe', 'person', 'arrow-right']) for (let i = 1; i <= word.length; i++) {
    q('input').value = word.slice(0, i);
    t = performance.now(); q('input').dispatchEvent(new Event('input')); q('.grid').offsetHeight;
    keys.push(performance.now() - t);
    await frame();
  }
  keys.sort((a, b) => a - b);
  out.keystrokeMedianMs = Math.round(keys[keys.length >> 1]); out.keystrokeMaxMs = Math.round(keys.at(-1));
  await new Promise(r => setTimeout(r, 1500));
  // Scroll a long way through one large set.
  q('input').value = '';
  [...root.querySelectorAll('.tree button.src')].find(b => b.textContent.startsWith(which === 'all' ? 'UIX' : 'OpenMoji')).click();
  const steps = [];
  longest = 0;
  for (let i = 0; i < 60; i++) { t = performance.now(); q('.grid').scrollTop += 600; await frame(); steps.push(Math.round(performance.now() - t)); }
  out.scrollStepMs = [...steps].sort((a, b) => a - b)[30]; out.scrollStallMs = Math.round(longest);
  await new Promise(r => setTimeout(r, 1500));
  out.scrolledCells = q('.grid').childElementCount;
  out.cellsWithArt = q('.grid').querySelectorAll('[style*="--src"], img').length;
  out.shardCacheMB = +(pack.cached / 1e6).toFixed(1);
  out.heapAfterBrowsingMB = Math.round((await heap() - h0) / 1e6);
  out.browsingSeconds = Math.round((performance.now() - began) / 1000);
  return out;
};
// Started and polled, as it can outlast the CLI's command timeout.
window.startMeasure = which => { window.measured = null; measure(which).then(r => { window.measured = r; }, e => { window.measured = { error: String(e.stack) }; }); };
