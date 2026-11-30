/**
 * Named-colour ramps, the way a brand system presents them: each colour gets a 50–900 OKLCH ramp,
 * monotonic in lightness, with chroma and hue tuned per hue, and the named colour sitting exactly
 * on its base step. Sorting by base step gives the light-to-dark staircase.
 */
import { type Oklch, contrast, cssOklch, gamutMap, hexToOklch, oklchToHex, oklchToRgb } from './space.js';
import { buildPalette, type Palette, type Seed } from './palette.js';

export const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900] as const;
export type Step = (typeof STEPS)[number];

/** Target OKLCH lightness per step: even in perception, a little tighter at the light end. */
export const L_TARGET = [0.975, 0.935, 0.87, 0.79, 0.705, 0.615, 0.525, 0.435, 0.345, 0.255] as const;

export interface RampStep {
  step: Step;
  hex: string;
  oklch: Oklch;
  /** The better text colour on this step, and its contrast ratio. */
  on: string;
  ratio: number;
}

export interface Ramp {
  index: number;
  name: string;
  hex: string;
  oklch: Oklch;
  rgb: [number, number, number];
  cmyk: [number, number, number, number];
  base: Step;
  baseIndex: number;
  steps: RampStep[];
  /** Text on the base: the ramp's own 900 and 50, with their ratios. */
  aa: { dark: { hex: string; ratio: number }; light: { hex: string; ratio: number } };
}

export interface BrandSeed {
  name: string;
  mood: string;
  colors: { name: string; hex: string }[];
}

export interface Brand {
  name: string;
  mood: string;
  ramps: Ramp[];
  /** The five-role palette (ground, ink, accent, supports) derived from the named set. */
  palette: Palette;
  seed: Seed;
}

export function cmyk(hex: string): [number, number, number, number] {
  const { r, g, b } = oklchToRgb(hexToOklch(hex));
  const k = 1 - Math.max(r, g, b);
  if (k >= 1) return [0, 0, 0, 100];
  const f = (v: number): number => Math.round(((1 - v - k) / (1 - k)) * 100);
  return [f(r), f(g), f(b), Math.round(k * 100)];
}

const nearestStep = (l: number): number => {
  let best = 0;
  for (let i = 1; i < L_TARGET.length; i++) if (Math.abs(L_TARGET[i]! - l) < Math.abs(L_TARGET[best]! - l)) best = i;
  return best;
};

/** Hue drift with lightness, per hue family: what a colourist does by eye. */
function hueAt(h: number, c: number, dl: number): number {
  if (c < 0.03) return h; // neutrals keep their temperature
  let k = 0;
  if (h >= 55 && h < 115) k = 55; // yellows deepen towards amber and brown
  else if (h >= 115 && h < 170) k = 18; // greens: lighter steps lean yellow-green
  else if (h >= 170 && h < 250) k = -20; // cyans and blues: lighter steps lean cyan
  else if (h >= 250 && h < 320) k = -14; // violets: darker steps lean blue
  else k = 12; // reds and oranges: darker steps lean red
  const out = h + k * dl;
  return (out + 360) % 360;
}

/** Chroma along the ramp: full near the base, tapering towards white and black. */
function chromaAt(c: number, l: number, baseL: number): number {
  const up = l > baseL ? (l - baseL) / Math.max(0.001, 0.99 - baseL) : 0;
  const down = l < baseL ? (baseL - l) / Math.max(0.001, baseL - 0.2) : 0;
  return c * (1 - 0.82 * up ** 1.6) * (1 - 0.45 * down ** 1.3);
}

function textOn(hex: string, dark: string, light: string): { on: string; ratio: number } {
  const cd = contrast(dark, hex);
  const cl = contrast(light, hex);
  if (Math.max(cd, cl) >= 4.5) return cd >= cl ? { on: dark, ratio: cd } : { on: light, ratio: cl };
  const b = contrast('#000000', hex);
  const w = contrast('#FFFFFF', hex);
  return b >= w ? { on: '#000000', ratio: b } : { on: '#FFFFFF', ratio: w };
}

export function buildRamp(name: string, hex: string, index = 1): Ramp {
  const c = gamutMap(hexToOklch(hex));
  const baseHex = oklchToHex(c);
  const baseIndex = nearestStep(c.l);
  const offset = c.l - L_TARGET[baseIndex]!;
  const ls = L_TARGET.map((t, i) => {
    // Shift the targets so the base lands exactly on the named colour, fading to zero at the ends.
    const span = i < baseIndex ? baseIndex : L_TARGET.length - 1 - baseIndex;
    const w = span === 0 ? 1 : 1 - Math.abs(i - baseIndex) / (span + 1);
    return t + offset * w;
  });
  const raw = ls.map((l, i) => {
    if (i === baseIndex) return { ...c };
    return gamutMap({ l, c: chromaAt(c.c, l, c.l), h: hueAt(c.h, c.c, l - c.l) });
  });
  const hexes = raw.map((o, i) => (i === baseIndex ? baseHex : oklchToHex(o)));
  const dark = hexes[9]!;
  const light = hexes[0]!;
  // Text on the ramp's own ends unless they're too close to the base (then fall back to near-black/white).
  const darkInk = contrast(dark, baseHex) >= 4.5 || c.l > 0.6 ? oklchToHex({ l: 0.2, c: Math.min(0.03, c.c), h: c.h }) : dark;
  const lightInk = oklchToHex({ l: 0.985, c: Math.min(0.01, c.c), h: c.h });
  const steps: RampStep[] = hexes.map((h, i) => {
    const t = textOn(h, darkInk, lightInk);
    return { step: STEPS[i]!, hex: h, oklch: hexToOklch(h), on: t.on, ratio: t.ratio };
  });
  const rgb = oklchToRgb(c);
  return {
    index,
    name,
    hex: baseHex,
    oklch: c,
    rgb: [Math.round(rgb.r * 255), Math.round(rgb.g * 255), Math.round(rgb.b * 255)],
    cmyk: cmyk(baseHex),
    base: STEPS[baseIndex]!,
    baseIndex,
    steps,
    aa: { dark: { hex: darkInk, ratio: contrast(darkInk, baseHex) }, light: { hex: lightInk, ratio: contrast(lightInk, baseHex) } },
  };
}

/** Five roles from a named set: lightest calm colour, darkest, the most vivid, then the next two. */
export function rolesFrom(colors: { name: string; hex: string }[]): Seed['colors'] {
  const items = colors.map((x) => ({ ...x, o: hexToOklch(x.hex) }));
  if (!items.length) return [];
  const byL = [...items].sort((a, b) => b.o.l - a.o.l);
  const calmLight = byL.filter((x) => x.o.c < 0.06);
  const ground = (calmLight[0] && calmLight[0].o.l > 0.75 ? calmLight[0] : byL[0])!;
  const ink = byL[byL.length - 1]!;
  const rest = items.filter((x) => x !== ground && x !== ink).sort((a, b) => b.o.c - a.o.c);
  const accent = rest[0] ?? ink;
  const s1 = rest[1] ?? accent;
  const s2 = rest[2] ?? s1;
  return [
    { role: 'ground', name: ground.name, hex: ground.hex },
    { role: 'ink', name: ink.name, hex: ink.hex },
    { role: 'accent', name: accent.name, hex: accent.hex },
    { role: 'support', name: s1.name, hex: s1.hex },
    { role: 'support', name: s2.name, hex: s2.hex },
  ];
}

const clean = (s: string, max: number): string => s.replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);

export function normalizeBrand(seed: Partial<BrandSeed>): BrandSeed {
  const seen = new Set<string>();
  const colors = (Array.isArray(seed.colors) ? seed.colors : [])
    .filter((c) => c && /^#?[0-9a-f]{6}$/i.test(String(c.hex).trim()))
    .map((c) => ({ name: clean(String(c.name || ''), 16) || 'Untitled', hex: `#${String(c.hex).replace('#', '').toUpperCase()}` }))
    .filter((c) => (seen.has(c.hex) ? false : (seen.add(c.hex), true)))
    .slice(0, 12);
  return { name: clean(seed.name || 'Untitled', 32) || 'Untitled', mood: clean(seed.mood || '', 160), colors };
}

export function buildBrand(input: Partial<BrandSeed>): Brand {
  const seed = normalizeBrand(input);
  const sorted = seed.colors
    .map((c) => ({ ...c, o: hexToOklch(c.hex) }))
    .sort((a, b) => b.o.l - a.o.l);
  const ramps = sorted.map((c, i) => buildRamp(c.name, c.hex, i + 1));
  // A system needn't name a white or a black: when its lightest calm colour isn't light enough for a
  // page, the ground comes from that colour's 50 step, and the ink from the darkest colour's 900.
  const roleColors = rolesFrom(seed.colors).map((c) => {
    const ramp = ramps.find((r) => r.name === c.name && r.hex === c.hex.toUpperCase());
    if (!ramp) return c;
    if (c.role === 'ground' && ramp.oklch.l < 0.9) return { ...c, name: `${c.name} 50`, hex: ramp.steps[0]!.hex };
    if (c.role === 'ink' && ramp.oklch.l > 0.3) return { ...c, name: `${c.name} 900`, hex: ramp.steps[9]!.hex };
    return c;
  });
  const roles: Seed = { name: seed.name, mood: seed.mood, colors: roleColors };
  return { name: seed.name, mood: seed.mood, ramps, palette: buildPalette(roles), seed: roles };
}

export { cssOklch };
