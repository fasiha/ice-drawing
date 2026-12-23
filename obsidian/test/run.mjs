// Headless check: bundles the plugin against a shim, serves the repository, drives it with the agent-browser CLI.
import { build } from 'esbuild';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url)), root = `${here}../..`;
const shim = `${here}obsidian-shim.js`;
const out = await build({ entryPoints: [`${here}harness.js`], bundle: true, write: false, format: 'iife', charset: 'utf8',
  plugins: [{ name: 'shim', setup(b) {
    b.onResolve({ filter: /^obsidian$|obsidian-shim\.js$/ }, () => ({ path: shim }));
    b.onResolve({ filter: /^@codemirror\/view$/ }, () => ({ path: 'cm', namespace: 'cm' }));
    b.onLoad({ filter: /.*/, namespace: 'cm' }, () => ({ contents: 'export const EditorView = { updateListener: { of: x => x } };' }));
  } }] });
const page = `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/obsidian/styles.css">
<style>:root{--text-normal:#222;--text-muted:#777;--background-modifier-border:#ddd;--interactive-accent:#75c;--text-accent:#75c;--text-warning:#c40;--font-ui-small:13px;--font-ui-smaller:12px}
body{font:14px system-ui;margin:0}.modal{position:fixed;inset:0;background:#fff}.ice-host{height:100%}</style><script src="/harness.js"></script>`;
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(req.url.split('?')[0]);
  if (path === '/') return res.writeHead(200, { 'content-type': 'text/html' }).end(page);
  if (path === '/harness.js') return res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8' }).end(out.outputFiles[0].text);
  try {
    const data = await readFile(root + path);
    res.writeHead(200, { 'content-type': path.endsWith('.css') ? 'text/css' : path.endsWith('.js') ? 'text/javascript' : path.endsWith('.html') ? 'text/html' : 'text/plain; charset=utf-8' }).end(data);
  } catch { res.writeHead(404).end(); }
});
await new Promise(r => server.listen(8765, r));
const ab = async (...args) => (await promisify(execFile)('agent-browser', ['--session', 'ice-test', ...args], { maxBuffer: 1e7 })).stdout;
try {
  await ab('set', 'viewport', '390', '750');
  if (process.env.MEASURE) for (const which of ['step1', 'all']) {
    await ab('close');  // a fresh browser, with exact heap figures
    await ab('set', 'viewport', '390', '750', '--args', '--enable-precise-memory-info,--js-flags=--expose-gc');
    await ab('open', 'http://localhost:8765/');
    await ab('eval', `window.startMeasure('${which}')`);
    let result = 'null';
    while (result.trim() === 'null') { await new Promise(r => setTimeout(r, 2000)); result = await ab('eval', 'window.measured'); }
    console.log(result);
  }
  await ab('open', 'http://localhost:8765/');
  const result = await ab('eval', 'window.run()');
  console.log(JSON.parse(result));
  if (process.env.SHOT) { await ab('eval', 'window.shot()'); await new Promise(r => setTimeout(r, 1000)); await ab('screenshot', process.env.SHOT); }
  console.log(await ab('errors'));
  if (result.includes('FAIL')) process.exitCode = 1;
  if (process.env.SITE) {  // the website still works with the shared modules
    await ab('open', 'http://localhost:8765/index.html#t=');
    await new Promise(r => setTimeout(r, 3000));
    console.log(await ab('eval', `(async () => { const e = document.getElementById('editor'); e.value = 'x {cafe'; e.setSelectionRange(7, 7); e.dispatchEvent(new Event('input'));
      const l = document.getElementById('complete'); const n = l.children.length; l.children[0].dispatchEvent(new MouseEvent('mousedown'));
      await new Promise(r => setTimeout(r, 500));
      return JSON.stringify({ suggestions: n, value: e.value, glyphs: document.querySelectorAll('#preview .g').length, cells: document.querySelectorAll('.cell').length, status: document.querySelector('.status')?.textContent }); })()`));
    console.log(await ab('errors'));
  }
} finally { await ab('close'); server.close(); }
