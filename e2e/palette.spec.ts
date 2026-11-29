import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

// A real /api/palette run, recorded with its arrival times (also what the film replays).
const run = JSON.parse(readFileSync(new URL('../film/run.json', import.meta.url), 'utf8')) as {
  prompt: string;
  lines: { at: number; line: string }[];
};
const HEXES = run.lines.map((l) => JSON.parse(l.line) as { t: string; hex?: string }).filter((e) => e.t === 'color').map((e) => e.hex!);

async function mockApi(page: Page): Promise<{ calls: number }> {
  const seen = { calls: 0 };
  await page.route('**/api/palette?**', async (route) => {
    const url = new URL(route.request().url());
    if (url.searchParams.has('warm')) return route.fulfill({ status: 204 });
    seen.calls++;
    await route.fulfill({ status: 200, contentType: 'application/x-ndjson', body: run.lines.map((l) => l.line).join('\n') + '\n' });
  });
  return seen;
}

// @axe-core/playwright types Page against its own playwright-core copy; the runtime object is the same.
const axe = (page: Page) => new AxeBuilder({ page: page as unknown as ConstructorParameters<typeof AxeBuilder>[0]['page'] }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']);

test.use({ contextOptions: { reducedMotion: 'reduce' } });

test('opens on a finished palette with proportional strips', async ({ page }) => {
  await mockApi(page);
  await page.goto('/');
  const cols = page.locator('.strip .col');
  await expect(cols).toHaveCount(5);
  const widths = await cols.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().width));
  expect(widths[0]).toBeGreaterThan(widths[3]! * 5); // ground 56% vs accent 6%
  await expect(page.locator('.meta h1')).toHaveText('Brasa Campo');
});

test('a prompt streams into a palette, a share link and an agent prompt', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const api = await mockApi(page);
  await page.goto('/');
  await page.getByLabel('What are you making?').fill(run.prompt);
  await page.getByRole('button', { name: /make/ }).click();
  await expect(page.locator('.meta h1')).toHaveText('Quiet Watch');
  expect(api.calls).toBe(1);
  for (let i = 0; i < 5; i++) await expect(page.locator('.strip .col').nth(i)).toHaveAttribute('data-on', 'true');
  await expect(page).toHaveURL(/#p=[A-Za-z0-9_-]+$/);

  await page.getByRole('button', { name: /send to your agent/ }).click();
  await expect(page.getByRole('button', { name: /copied/ })).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  for (const hex of HEXES) expect(copied).toContain(hex.toUpperCase());
  expect(copied).toContain('@theme inline');
  expect(copied).toMatch(/23 of 23 checked pairs pass/);
});

test('a share link renders without calling the model', async ({ page }) => {
  const api = await mockApi(page);
  await page.goto('/');
  await expect(page).toHaveURL(/#p=/);
  const before = page.url();
  await page.getByLabel('What are you making?').fill(run.prompt);
  await page.getByRole('button', { name: /make/ }).click();
  await expect(page.locator('.meta h1')).toHaveText('Quiet Watch');
  await expect.poll(() => page.url()).not.toBe(before);
  const link = page.url();
  const fresh = await page.context().newPage();
  const api2 = await mockApi(fresh);
  await fresh.goto(link);
  await expect(fresh.locator('.meta h1')).toHaveText('Quiet Watch');
  expect(api2.calls).toBe(0);
  expect(api.calls).toBe(1);
});

for (const mode of ['light', 'dark'] as const) {
  test(`zero axe violations, ${mode}`, async ({ page }) => {
    await mockApi(page);
    await page.goto('/');
    if (mode === 'dark') await page.getByRole('radio', { name: 'dark' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', mode);
    for (const tab of ['agent prompt', /contrast/]) {
      await page.getByRole('tab', { name: tab }).click();
      const { violations } = await axe(page).analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
    }
  });
}

test('phone width: no sideways scroll, axe clean', async ({ page }) => {
  await mockApi(page);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/');
  const { sw, cw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  expect(sw).toBe(cw);
  const { violations } = await axe(page).analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
});
