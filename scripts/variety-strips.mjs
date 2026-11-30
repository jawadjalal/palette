// Renders before/after staircases for a few briefs from two recorded variety files, side by side.
// Usage (with `vite preview` on $PORT): CHROMIUM=/usr/bin/chromium PORT=4291 node scripts/variety-strips.mjs before.json after.json out.png
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';

const [beforeFile, afterFile, out = 'variety-strips.png'] = process.argv.slice(2);
const PICK = ['a night ferry line across the Baltic', 'the london underground at 6am', 'a pachinko parlour in Tokyo', 'a coral reef research station at noon'];
const base = `http://127.0.0.1:${process.env.PORT ?? 4173}`;

const seedOf = (text) => {
  const colors = [];
  for (const line of text.split('\n')) {
    const m = /^\s*(?:\d+[.)]\s*)?[*_`]*([^#:*_`\n]+?)[*_`]*\s*[:\-–(]*\s*#([0-9a-f]{6})\b/i.exec(line);
    if (m && !/^(name|mood)$/i.test(m[1].trim())) colors.push([m[1].trim().split(/\s+/)[0], m[2].toUpperCase()]);
  }
  const name = /^\s*name\s*:\s*(.+)$/im.exec(text)?.[1]?.trim() ?? '';
  return { colors, name };
};
const token = (q, { name, colors }) => Buffer.from(JSON.stringify({ v: 2, q, n: name, m: '', c: colors })).toString('base64url');
const load = (f) => Object.fromEntries(JSON.parse(readFileSync(f, 'utf8')).answers.map((a) => [a.prompt, a.text]));
const before = load(beforeFile);
const after = load(afterFile);

const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
const page = await browser.newPage({ viewport: { width: 1440, height: 1100 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
await page.route('**/api/palette?**', (r) => r.fulfill({ status: 204 }));
const shots = [];
for (const q of PICK) {
  for (const [label, set] of [['before', before], ['after', after]]) {
    const seed = seedOf(set[q]);
    await page.goto(`${base}/#b=${token(q, seed)}`);
    await page.reload();
    await page.locator('.stair-wrap .sc-col[data-unfolded="true"]').first().waitFor();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(300);
    const png = await page.locator('.stair-wrap .sc').screenshot();
    shots.push({ q, label, name: seed.name, src: `data:image/png;base64,${png.toString('base64')}` });
  }
}
const rows = PICK.map((q) => {
  const [b, a] = shots.filter((s) => s.q === q);
  return `<div class="q">${q}</div><figure><img src="${b.src}"><figcaption>before · ${b.name}</figcaption></figure><figure><img src="${a.src}"><figcaption>after · ${a.name}</figcaption></figure>`;
}).join('');
await page.setViewportSize({ width: 2400, height: 1200 });
await page.setContent(`<style>body{margin:0;padding:48px;background:#fff;font:15px/1.3 'Geist Variable',system-ui,sans-serif;color:#0e0f10}
.g{display:grid;grid-template-columns:1fr 1fr;gap:14px 28px}.q{grid-column:1/-1;font-size:22px;letter-spacing:-.02em;margin-top:22px}
figure{margin:0}img{width:100%;display:block}figcaption{margin-top:8px;font:13px ui-monospace,monospace;color:#686d72}</style><div class="g">${rows}</div>`);
await page.screenshot({ path: out, fullPage: true });
await browser.close();
console.log('wrote', out);
