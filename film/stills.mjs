// Stills at 2x for review: the generator, the X preview per format, and the real exported zips.
// Usage (with `vite preview --port $PORT` running): CHROMIUM=/usr/bin/chromium PORT=4291 node film/stills.mjs out-dir
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';

const out = process.argv[2] ?? 'film/out/stills';
mkdirSync(out, { recursive: true });
const base = `http://127.0.0.1:${process.env.PORT ?? 4173}`;
const run = JSON.parse(readFileSync(new URL('./run.json', import.meta.url), 'utf8'));

const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});

async function page(mode) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, colorScheme: mode, reducedMotion: 'reduce', acceptDownloads: true });
  const p = await ctx.newPage();
  await p.route('**/api/palette?**', (route) => {
    const url = new URL(route.request().url());
    if (url.searchParams.has('warm')) return route.fulfill({ status: 204 });
    return route.fulfill({ status: 200, contentType: 'application/x-ndjson', body: run.lines.map((l) => l.line).join('\n') + '\n' });
  });
  await p.goto(base + '/');
  await p.locator('.stair-wrap .sc-col[data-unfolded="true"]').first().waitFor();
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(600);
  return p;
}

for (const mode of ['light', 'dark']) {
  const p = await page(mode);
  await p.screenshot({ path: `${out}/1-generator-${mode}.png` });
  if (mode === 'dark') {
    await p.context().close();
    continue;
  }
  const xp = p.locator('.xp');
  for (const [i, f] of [['2', 'strips'], ['3', 'type pairings'], ['4', 'applied']]) {
    await p.getByRole('radio', { name: new RegExp(f) }).click();
    await p.waitForTimeout(400);
    await xp.scrollIntoViewIfNeeded();
    await xp.screenshot({ path: `${out}/${i}-x-${f.replace(' ', '-')}.png` });
    // The same post, unrolled: every image in the row, as the zip holds them.
    await p.evaluate(() => {
      const x = document.querySelector('.xp');
      x.dataset.unroll = '1';
      x.style.width = 'max-content';
      x.style.maxWidth = 'none';
      document.querySelector('.post-preview').style.overflow = 'visible';
    });
    await xp.screenshot({ path: `${out}/${i}b-x-${f.replace(' ', '-')}-unrolled.png` });
    await p.evaluate(() => {
      const x = document.querySelector('.xp');
      x.style.width = '';
      x.style.maxWidth = '';
      document.querySelector('.post-preview').style.overflow = '';
    });
    const dl = p.waitForEvent('download');
    await p.getByRole('button', { name: /^download \d+ images/ }).click();
    const file = await dl;
    await file.saveAs(`${out}/${file.suggestedFilename()}`);
  }
  await p.context().close();
}
await browser.close();
console.log('stills in', out);
