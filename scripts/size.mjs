// Bundle budget, checked in CI after `vite build`. The page's first load is budgeted on its own;
// code loaded on demand (the image export) has its own budget.
import { readdirSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const BUDGET = { js: 80_000, lazy: 20_000, css: 6_000 };
const dir = new URL('../dist/assets/', import.meta.url);
const total = { js: 0, lazy: 0, css: 0 };
for (const f of readdirSync(dir)) {
  const kind = f.endsWith('.css') ? 'css' : f.endsWith('.js') ? (f.startsWith('index-') ? 'js' : 'lazy') : null;
  if (kind) total[kind] += gzipSync(readFileSync(new URL(f, dir))).length;
}
let ok = true;
for (const k of Object.keys(BUDGET)) {
  const pass = total[k] <= BUDGET[k];
  ok &&= pass;
  console.log(`${k}: ${(total[k] / 1000).toFixed(1)} kB gzip (budget ${BUDGET[k] / 1000} kB) ${pass ? 'ok' : 'OVER'}`);
}
process.exit(ok ? 0 : 1);
