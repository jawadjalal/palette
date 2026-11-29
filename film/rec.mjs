// Renders the film frame by frame: virtual clock, one screenshot per frame, piped into ffmpeg.
// Usage (on the render box, with dist/ and film/ served at BASE):
//   CHROMIUM=/usr/bin/chromium node film/rec.mjs <out.mp4> [--from=s] [--to=s] [--stills=s1,s2]
// film.html must be served next to the app (copy it into dist/ before `vite preview`).
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const ffmpegPath = process.env.FFMPEG ?? 'ffmpeg';

const out = process.argv[2] ?? 'palette-film.mp4';
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `=${d}`).split('=')[1];
const BASE = process.env.BASE ?? 'http://127.0.0.1:4173';
const run = JSON.parse(readFileSync(new URL('./run.json', import.meta.url), 'utf8'));
const clock = readFileSync(new URL('./clock.js', import.meta.url), 'utf8').trim().replace(/;\s*$/, '');

const browser = await chromium.launch({ ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}), args: ['--force-color-profile=srgb', '--font-render-hinting=none', '--hide-scrollbars'] });
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, colorScheme: 'light', reducedMotion: 'no-preference' });
await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
await ctx.addInitScript(`(${clock})(${JSON.stringify(run)})`);
const page = await ctx.newPage();
page.on('console', (m) => m.type() === 'error' && console.error('page:', m.text()));
page.on('pageerror', (e) => console.error('pageerror:', e.message));
await page.goto(`${BASE}/film.html?q=${encodeURIComponent(run.prompt)}`);
await page.waitForFunction(() => document.getElementById('app').contentDocument?.querySelector('.sc-col'), null, { timeout: 30000, polling: 100 });
const docH = await page.evaluate(() => window.__film.ready());
console.log('app height', docH);

const fps = 30;
const total = await page.evaluate(() => window.__film.total);
const from = Number(arg('from', await page.evaluate(() => window.__film.from ?? 0)));
const to = Math.min(total, Number(arg('to', total)));
const stills = new Set(String(arg('stills', '')).split(',').filter(Boolean).map((s) => Math.round(Number(s) * fps)));

const ff = spawn(ffmpegPath, ['-y', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });

const n0 = Math.round(from * fps);
const n1 = Math.round(to * fps);
const t0 = Date.now();
// Run from 0 so every cue fires in order, but only encode frames from `from`.
for (let f = 0; f < n1; f++) {
  const vt = (f * 1000) / fps;
  await page.evaluate((vt) => window.__film.tick(vt), vt);
  // Let React commit (it schedules on a real MessageChannel).
  await page.evaluate(() => new Promise((r) => window.__realSetTimeout(r, 4)));
  await page.evaluate(() => new Promise((r) => window.__realSetTimeout(r, 4)));
  await page.evaluate((vt) => window.__film.paint(vt), vt);
  if (f < n0) continue;
  const jpg = await page.screenshot({ type: 'jpeg', quality: 95 });
  if (!ff.stdin.write(jpg)) await new Promise((r) => ff.stdin.once('drain', r));
  if (stills.has(f)) await page.screenshot({ path: `still-${(f / fps).toFixed(1)}.png` });
  if (f % 60 === 0) console.log(`frame ${f}/${n1} ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}
ff.stdin.end();
await new Promise((r) => ff.on('close', r));
await browser.close();
console.log('wrote', out);
