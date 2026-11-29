import { describe, expect, it } from 'vitest';
import { buildPalette, TOKEN_NAMES, type Seed } from '../src/color/palette';
import { decodeShare, encodeShare, toAgentPrompt, toCss, toTailwind, toTokens } from '../src/color/export';

const SEED: Seed = {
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
const p = buildPalette(SEED);

describe('exports', () => {
  it('CSS declares every token in light and dark', () => {
    const css = toCss(p);
    for (const t of TOKEN_NAMES) expect(css.match(new RegExp(`--${t}: #`, 'g'))).toHaveLength(3);
    expect(css).toContain('.dark, [data-theme="dark"]');
  });

  it('Tailwind v4 maps every token into @theme inline', () => {
    const tw = toTailwind(p);
    expect(tw).toContain('@import "tailwindcss";');
    for (const t of TOKEN_NAMES) expect(tw).toContain(`--color-${t}: var(--${t});`);
  });

  it('JSON tokens follow the design-tokens format', () => {
    const j = toTokens(p) as { light: Record<string, { $type: string; $value: string }> };
    expect(j.light.ink!.$type).toBe('color');
    expect(j.light.ink!.$value).toBe(p.themes.light.ink);
  });

  it('agent prompt carries roles, hex and OKLCH, CSS, Tailwind, rules and checked pairs', () => {
    const md = toAgentPrompt(p, 'https://example.com/#p=x');
    for (const s of p.swatches) {
      expect(md).toContain(s.hex);
      expect(md).toContain(s.name);
    }
    expect(md).toContain('oklch(');
    expect(md).toContain('```css');
    expect(md).toContain('@theme inline');
    expect(md).toContain('## Usage rules');
    expect(md).toMatch(/23 of 23 checked pairs pass/);
    expect(md).toContain('https://example.com/#p=x');
  });

  it('share links round-trip the seed and prompt', () => {
    const token = encodeShare(p.swatches.length ? SEED : SEED, 'a calm app for night nurses');
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
    const back = decodeShare(token)!;
    expect(back.prompt).toBe('a calm app for night nurses');
    expect(back.seed.colors.map((c) => c.hex)).toEqual(SEED.colors.map((c) => c.hex));
    expect(buildPalette(back.seed).themes).toEqual(p.themes);
    expect(decodeShare('%%%')).toBeNull();
  });
});
