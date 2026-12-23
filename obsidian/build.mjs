// Bundles src/ (and the site's ../js modules) into dist/, the three files Obsidian installs.
import { build } from 'esbuild';
import { copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('.', import.meta.url)));
await build({
  entryPoints: ['src/main.js'], outfile: 'dist/main.js', bundle: true, format: 'cjs', target: ['es2020', 'safari15'],
  external: ['obsidian', '@codemirror/view'], charset: 'utf8', logLevel: 'info',
});
for (const f of ['manifest.json', 'styles.css']) copyFileSync(f, `dist/${f}`);
