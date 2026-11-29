import { describe, expect, it } from 'vitest';
import { buildBrand } from '../src/color/ramp';
import { caption, decodeBrand, encodeBrand, rampCss, slugs, toBrandAgentPrompt, toBrandTailwind, toBrandTokens } from '../src/color/brand-export';
import { pairings } from '../src/ui/tiles';

const SEED = {
  name: 'Night Crossing',
  mood: 'Cold sea air, diesel warmth, and sodium lamps smeared across wet steel at 3am.',
  colors: [
    { name: 'Salt', hex: '#F1EFE8' }, { name: 'Fog', hex: '#D3D8D6' }, { name: 'Hull', hex: '#8C9A9C' }, { name: 'Brine', hex: '#3E6B72' },
    { name: 'Beacon', hex: '#E8A33D' }, { name: 'Amber', hex: '#B96A2E' }, { name: 'Pine', hex: '#4F6B57' }, { name: 'Deep', hex: '#22333A' }, { name: 'Night', hex: '#121A1F' },
  ],
};
const b = buildBrand(SEED);

describe('brand exports', () => {
  it('ramp variables cover every colour and step', () => {
    const css = rampCss(b);
    expect(css.match(/--[a-z-]+-\d+: #/g)).toHaveLength(90);
    expect(css).toContain('--beacon-');
  });

  it('Tailwind gets a utility per ramp step', () => {
    const tw = toBrandTailwind(b);
    expect(tw).toContain('--color-night-900:');
    expect(tw).toContain('@theme inline');
  });

  it('the agent prompt carries the roles, the ramps and the checks', () => {
    const p = toBrandAgentPrompt(b, 'https://example.com');
    expect(p).toContain('## Ramps');
    for (const c of SEED.colors) expect(p).toContain(c.hex);
    expect(p).toMatch(/\d+ of \d+ checked pairs pass/);
  });

  it('JSON tokens list ramps with their text colour and contrast', () => {
    const t = toBrandTokens(b) as { ramps: Record<string, Record<string, { $value: string; $extensions: { contrast: number } }>> };
    expect(Object.keys(t.ramps)).toHaveLength(9);
    expect(t.ramps.beacon?.['50']?.$extensions.contrast).toBeGreaterThanOrEqual(4.5);
  });

  it('slugs stay unique', () => {
    const twin = buildBrand({ name: 'T', colors: [{ name: 'Moss', hex: '#2A423B' }, { name: 'Moss', hex: '#7B968D' }] });
    expect(slugs(twin.ramps)).toEqual(['moss', 'moss-2']);
  });

  it('share links round-trip', () => {
    const back = decodeBrand(encodeBrand(SEED, 'a night ferry'));
    expect(back?.seed.colors).toEqual(SEED.colors);
    expect(back?.prompt).toBe('a night ferry');
    expect(decodeBrand('garbage')).toBeNull();
  });

  it('captions are lowercase and end on the link', () => {
    for (const f of ['strips', 'pairings', 'applied'] as const) {
      const c = caption(b, f, 'palette-for-agents.vercel.app');
      const words = c.replace(/\bAA+\b/g, '');
      expect(words).toBe(words.toLowerCase());
      expect(c.trim().endsWith('palette-for-agents.vercel.app')).toBe(true);
    }
  });

  it('every type pairing passes AA', () => {
    const ps = pairings(b);
    expect(ps).toHaveLength(8);
    for (const p of ps) expect(p.ratio).toBeGreaterThanOrEqual(4.5);
  });
});
