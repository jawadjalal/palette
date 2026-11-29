import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

// A /api/palette run with its arrival times (also what the film replays).
const run = JSON.parse(readFileSync(new URL('../film/run.json', import.meta.url), 'utf8')) as {
  prompt: string;
  lines: { at: number; line: string }[];
};
const events = run.lines.map((l) => JSON.parse(l.line) as { t: string; hex?: string; name?: string });
const HEXES = events.filter((e) => e.t === 'color').map((e) => e.hex!);
const NAME = events.find((e) => e.t === 'meta' && e.name)!.name!;

async function mockApi(page: Page): Promise<{ calls: number; last: string }> {
  const seen = { calls: 0, last: '' };
  await page.route('**/api/palette?**', async (route) => {
    const url = new URL(route.request().url());
    if (url.searchParams.has('warm')) return route.fulfill({ status: 204 });
    seen.calls++;
    seen.last = url.search;
    await route.fulfill({ status: 200, contentType: 'application/x-ndjson', body: run.lines.map((l) => l.line).join('\n') + '\n' });
  });
  return seen;
}

// @axe-core/playwright types Page against its own playwright-core copy; the runtime object is the same.
const axe = (page: Page) => new AxeBuilder({ page: page as unknown as ConstructorParameters<typeof AxeBuilder>[0]['page'] }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']);
const input = (page: Page) => page.getByLabel('A brand, a URL, or what you are making');

test.use({ contextOptions: { reducedMotion: 'reduce' } });

test('opens on a finished staircase that climbs from light to dark', async ({ page }) => {
  await mockApi(page);
  await page.goto('/');
  const cols = page.locator('.stair-wrap .sc-col');
  await expect(cols).toHaveCount(9);
  await expect(cols.first()).toHaveAttribute('data-unfolded', 'true');
  const tops = await page.locator('.stair-wrap .sc-block').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().top));
  for (let i = 1; i < tops.length; i++) expect(tops[i]!).toBeGreaterThanOrEqual(tops[i - 1]! - 0.5);
  await expect(page.locator('.meta h1')).toHaveText('Night Crossing');
});

test('a prompt streams into ramps, a share link and an agent prompt', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const api = await mockApi(page);
  await page.goto('/');
  await input(page).fill(run.prompt);
  await page.getByRole('button', { name: /^make/ }).click();
  await expect(page.locator('.meta h1')).toHaveText(NAME);
  expect(api.calls).toBe(1);
  await expect(page.locator('.stair-wrap .sc-col')).toHaveCount(HEXES.length);
  await expect(page).toHaveURL(/#b=[A-Za-z0-9_-]+$/);

  await page.getByRole('button', { name: /send to your agent/ }).click();
  await expect(page.getByRole('button', { name: /copied/ })).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  for (const hex of HEXES) expect(copied).toContain(hex.toUpperCase());
  expect(copied).toContain('## Ramps');
  expect(copied).toMatch(/\d+ of \d+ checked pairs pass/);
});

test('a share link renders without calling the model', async ({ page }) => {
  const api = await mockApi(page);
  await page.goto('/');
  await expect(page).toHaveURL(/#b=/);
  const before = page.url();
  await input(page).fill(run.prompt);
  await page.getByRole('button', { name: /^make/ }).click();
  await expect(page.locator('.meta h1')).toHaveText(NAME);
  await expect.poll(() => page.url()).not.toBe(before);
  const link = page.url();
  const fresh = await page.context().newPage();
  const api2 = await mockApi(fresh);
  await fresh.goto(link);
  await expect(fresh.locator('.meta h1')).toHaveText(NAME);
  expect(api2.calls).toBe(0);
  expect(api.calls).toBe(1);
});

test('the X preview tiles at the measured size and switches formats', async ({ page }) => {
  await mockApi(page);
  await page.goto('/');
  const cards = page.locator('.xp-card');
  await expect(cards).toHaveCount(9);
  const box = await cards.first().boundingBox();
  expect(Math.round(box!.height)).toBe(702);
  expect(Math.round(box!.width)).toBe(117);
  await page.getByRole('radio', { name: /type pairings/ }).click();
  await expect(cards).toHaveCount(8);
  await page.getByRole('radio', { name: /applied/ }).click();
  await expect(cards).toHaveCount(4);
  await expect(page.getByRole('button', { name: 'download 4 images' })).toBeEnabled();
});

test('the zip holds every image at full size and the caption', async ({ page }) => {
  await mockApi(page);
  await page.goto('/');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /download 9 images/ }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('night-crossing-strips.zip');
  const path = await file.path();
  const bytes = readFileSync(path);
  const names = [...bytes.toString('latin1').matchAll(/night-crossing-strips-\d\d\.png|caption\.txt/g)].map((m) => m[0]);
  expect(new Set(names).size).toBe(10);
});

for (const mode of ['light', 'dark'] as const) {
  test(`zero axe violations, ${mode}`, async ({ page }) => {
    await mockApi(page);
    await page.goto('/');
    if (mode === 'dark') await page.getByRole('radio', { name: 'dark', exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', mode);
    for (const tab of ['agent prompt', /contrast/]) {
      await page.getByRole('tab', { name: tab }).click();
      const { violations } = await axe(page).analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
    }
  });
}

test('phone width: no sideways page scroll, axe clean', async ({ page }) => {
  await mockApi(page);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/');
  const { sw, cw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  expect(sw).toBe(cw);
  const { violations } = await axe(page).analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
});
