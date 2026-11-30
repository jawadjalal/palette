import { describe, expect, it } from 'vitest';
import { buildBrand, buildRamp, cmyk, normalizeBrand, rolesFrom, STEPS } from '../src/color/ramp';
import { contrast, hexToOklch } from '../src/color/space';

const ARKLINK = [
  ['Paper', '#F2F0EB'], ['Glass', '#CDD8D6'], ['Stone', '#9A958A'], ['Sodium', '#F28C28'], ['Lichen', '#7B968D'],
  ['Patina', '#345E50'], ['Moss', '#2A423B'], ['Graphite', '#1E2022'], ['Carbon', '#121314'],
].map(([name, hex]) => ({ name: name!, hex: hex! }));

function randomHex(seed: number): string {
  let s = seed;
  const r = (): number => ((s = (s * 16807) % 2147483647) / 2147483647);
  return `#${[r(), r(), r()].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

describe('ramps', () => {
  it('CMYK uses the print-shop formula', () => {
    expect(cmyk('#F28C28')).toEqual([0, 42, 83, 5]);
    expect(cmyk('#F2F0EB')).toEqual([0, 1, 3, 5]);
    expect(cmyk('#000000')).toEqual([0, 0, 0, 100]);
  });

  it('every ramp falls in lightness from 50 to 900, keeps the named colour exact, and its text reads', () => {
    for (let i = 1; i < 600; i++) {
      const hex = randomHex(i * 7919);
      const r = buildRamp('Test', hex);
      expect(r.steps.map((s) => s.step)).toEqual([...STEPS]);
      expect(r.steps[r.baseIndex]!.hex).toBe(r.hex);
      const ls = r.steps.map((s) => s.oklch.l);
      for (let k = 1; k < ls.length; k++) expect(ls[k]!).toBeLessThan(ls[k - 1]!);
      for (const s of r.steps) {
        expect(contrast(s.on, s.hex)).toBeCloseTo(s.ratio, 5);
        expect(s.ratio).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('Sodium lands on its 400 step and gets dark text', () => {
    const r = buildRamp('Sodium', '#F28C28');
    expect(r.base).toBe(400);
    expect(hexToOklch(r.aa.dark.hex).l).toBeLessThan(0.3);
    expect(r.aa.dark.ratio).toBeGreaterThan(r.aa.light.ratio);
  });

  it('a brand sorts light to dark, so the base steps climb like a staircase', () => {
    const b = buildBrand({ name: 'Arklink', mood: '', colors: [...ARKLINK].reverse() });
    // Sodium (L 0.72) is lighter than Stone (L 0.68) in OKLCH, so it climbs first.
    expect(b.ramps.map((r) => r.name)).toEqual(['Paper', 'Glass', 'Sodium', 'Stone', 'Lichen', 'Patina', 'Moss', 'Graphite', 'Carbon']);
    const ls = b.ramps.map((r) => r.oklch.l);
    for (let k = 1; k < ls.length; k++) expect(ls[k]!).toBeLessThanOrEqual(ls[k - 1]!);
    const bases = b.ramps.map((r) => r.baseIndex);
    for (let k = 1; k < bases.length; k++) expect(bases[k]!).toBeGreaterThanOrEqual(bases[k - 1]!);
    expect(b.ramps.map((r) => r.index)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it('roles: the lightest calm colour is the ground, the darkest the ink, the most vivid the accent', () => {
    const roles = rolesFrom(ARKLINK);
    expect(roles.find((r) => r.role === 'ground')?.name).toBe('Paper');
    expect(roles.find((r) => r.role === 'ink')?.name).toBe('Carbon');
    expect(roles.find((r) => r.role === 'accent')?.name).toBe('Sodium');
  });

  it('a system without a true light or dark colour takes its ground and ink from the ramps', () => {
    const b = buildBrand({ name: 'Reef', colors: [{ name: 'Lagoon', hex: '#A9E8DE' }, { name: 'Turquoise', hex: '#2EC4B6' }, { name: 'Coral', hex: '#F0604E' }, { name: 'Reef', hex: '#0E8C8C' }] });
    const ground = b.seed.colors.find((c) => c.role === 'ground')!;
    const ink = b.seed.colors.find((c) => c.role === 'ink')!;
    expect(ground.name).toBe('Lagoon 50');
    expect(hexToOklch(ground.hex).l).toBeGreaterThan(0.95);
    expect(ink.name).toBe('Reef 900');
    expect(hexToOklch(ink.hex).l).toBeLessThan(0.3);
    expect(b.palette.pairs.every((p) => p.ratio >= p.min)).toBe(true);
  });

  it('normalises what the model sends: dedupes, caps at 12, trims names', () => {
    const many = Array.from({ length: 20 }, (_, i) => ({ name: `Colour number ${i} with a long name`, hex: randomHex(i + 3) }));
    const s = normalizeBrand({ name: 'X', colors: [...many, many[0]!, { name: 'Bad', hex: 'nope' }] });
    expect(s.colors).toHaveLength(12);
    expect(s.colors.every((c) => c.name.length <= 16)).toBe(true);
  });
});
