import { describe, expect, it } from 'vitest';
import { buildPalette, normalizeSeed, SHARES, TOKEN_NAMES, type Role, type Seed } from '../src/color/palette';
import { contrast, parseHex } from '../src/color/space';

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const hex = (r: () => number): string =>
  '#' + Array.from({ length: 3 }, () => Math.floor(r() * 256).toString(16).padStart(2, '0')).join('');

function randomSeed(r: () => number): Seed {
  const roles: Role[] = ['ground', 'ink', 'accent', 'support', 'support'];
  return { name: 'Random', mood: '', colors: roles.map((role) => ({ role, name: 'X', hex: hex(r) })) };
}

const NIGHT: Seed = {
  name: 'Night Ward',
  mood: 'Sodium corridor light and the blue hour before handover.',
  colors: [
    { role: 'ground', name: 'Midnight', hex: '#0E1420' },
    { role: 'ink', name: 'Linen', hex: '#E8E2D6' },
    { role: 'accent', name: 'Sodium', hex: '#F2A541' },
    { role: 'support', name: 'Dusk', hex: '#3B4A6B' },
    { role: 'support', name: 'Moss', hex: '#6F8A6B' },
  ],
};

describe('buildPalette', () => {
  it('builds five swatches whose shares sum to 100, ground first and ink last', () => {
    const p = buildPalette(NIGHT);
    expect(p.swatches.map((s) => s.index)).toEqual([1, 2, 3, 4, 5]);
    expect(p.swatches[0]!.id).toBe('ground');
    expect(p.swatches[4]!.id).toBe('ink');
    expect(p.swatches.reduce((a, s) => a + s.share, 0)).toBe(100);
    expect(Object.values(SHARES).reduce((a, b) => a + b, 0)).toBe(100);
    expect(p.native).toBe('dark');
  });

  it('keeps the brand ground in its native mode and derives the other', () => {
    const p = buildPalette(NIGHT);
    expect(p.themes.dark.ground).toBe('#0E1420');
    expect(parseHex(p.themes.light.ground)).not.toBeNull();
    expect(p.themes.light.ground).not.toBe('#0E1420');
  });

  it('fills every token in both themes with a valid hex', () => {
    const p = buildPalette(NIGHT);
    for (const mode of ['light', 'dark'] as const)
      for (const t of TOKEN_NAMES) expect(parseHex(p.themes[mode][t]), `${mode} ${t}`).not.toBeNull();
  });

  it('survives an empty or broken seed', () => {
    const p = buildPalette({ colors: [{ role: 'accent', name: '', hex: 'nope' }] });
    expect(p.swatches).toHaveLength(5);
    expect(p.name).toBe('Untitled');
    expect(normalizeSeed({}).colors).toHaveLength(5);
  });

  it('property: every text pair passes its minimum for 10,000 random seeds', () => {
    const r = rng(20261129);
    let pairs = 0;
    let worst = Infinity;
    for (let i = 0; i < 10_000; i++) {
      const p = buildPalette(randomSeed(r));
      for (const pr of p.pairs) {
        pairs++;
        const ratio = contrast(pr.fgHex, pr.bgHex);
        if (pr.min === 4.5) worst = Math.min(worst, ratio);
        if (ratio < pr.min) throw new Error(`seed ${i} ${pr.mode} ${pr.fg} on ${pr.bg}: ${ratio.toFixed(3)} < ${pr.min} (${pr.fgHex} on ${pr.bgHex})`);
      }
    }
    expect(pairs).toBe(10_000 * 23);
    expect(worst).toBeGreaterThanOrEqual(4.5);
  }, 120_000);

  it('property: ink reaches 7:1 for body text in both modes', () => {
    const r = rng(7);
    for (let i = 0; i < 2000; i++) {
      const p = buildPalette(randomSeed(r));
      for (const mode of ['light', 'dark'] as const) {
        expect(contrast(p.themes[mode].ink, p.themes[mode].ground)).toBeGreaterThanOrEqual(7);
        expect(contrast(p.themes[mode].ink, p.themes[mode].surface)).toBeGreaterThanOrEqual(7);
      }
    }
  }, 60_000);

  it('keeps light grounds light and dark grounds dark', () => {
    const r = rng(99);
    for (let i = 0; i < 500; i++) {
      const p = buildPalette(randomSeed(r));
      expect(contrast(p.themes.light.ground, '#000000')).toBeGreaterThan(contrast(p.themes.light.ground, '#FFFFFF'));
      expect(contrast(p.themes.dark.ground, '#FFFFFF')).toBeGreaterThan(contrast(p.themes.dark.ground, '#000000'));
    }
  });

  it('builds a palette in well under a frame', () => {
    const r = rng(1);
    const seeds = Array.from({ length: 200 }, () => randomSeed(r));
    const t0 = performance.now();
    for (const s of seeds) buildPalette(s);
    const per = (performance.now() - t0) / seeds.length;
    expect(per).toBeLessThan(16);
  });
});
