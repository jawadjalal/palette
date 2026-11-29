/**
 * The deterministic half of the palette. The model picks taste (a name, a mood, five named seed
 * colours with roles); everything here is code: gamut mapping, contrast fixes, light and dark
 * themes, proportions of use and the checked text pairs.
 */
import {
  type Oklch,
  contrast,
  cssOklch,
  gamutMap,
  hexToOklch,
  oklchToHex,
  oklchToRgb,
  parseHex,
} from './space.js';

export type Role = 'ground' | 'ink' | 'accent' | 'support';
export type SwatchId = 'ground' | 'ink' | 'accent' | 'support1' | 'support2';
export type Mode = 'light' | 'dark';

/** What the model returns (and what a share link stores). */
export interface Seed {
  name: string;
  mood: string;
  colors: { role: Role; name: string; hex: string }[];
}

export interface Swatch {
  id: SwatchId;
  role: Role;
  /** Position in the strip, 1-based. */
  index: number;
  name: string;
  hex: string;
  oklch: Oklch;
  rgb: [number, number, number];
  /** Share of the surface this colour should cover, in percent. Shares sum to 100. */
  share: number;
  /** Text colour to set on this swatch (≥ 4.5:1). */
  on: string;
  use: string;
}

export const TOKEN_NAMES = [
  'ground',
  'surface',
  'ink',
  'ink-muted',
  'line',
  'accent',
  'accent-ink',
  'accent-text',
  'support',
  'support-ink',
  'support-2',
  'support-2-ink',
] as const;
export type TokenName = (typeof TOKEN_NAMES)[number];
export type Theme = Record<TokenName, string>;

export interface Pair {
  mode: Mode | 'strip';
  fg: string;
  bg: string;
  fgHex: string;
  bgHex: string;
  ratio: number;
  min: number;
  use: string;
}

export interface Palette {
  name: string;
  mood: string;
  /** The mode the brand's own ground lives in. */
  native: Mode;
  swatches: Swatch[];
  themes: Record<Mode, Theme>;
  pairs: Pair[];
  rules: string[];
}

export const SHARES: Record<SwatchId, number> = {
  ground: 56,
  support1: 16,
  support2: 10,
  ink: 12,
  accent: 6,
};

const USE: Record<SwatchId, string> = {
  ground: 'page and app background',
  ink: 'body text, icons, borders at strength',
  accent: 'the one primary action per view, focus, selection',
  support1: 'secondary surfaces: tags, panels, illustration',
  support2: 'charts, highlights, the poster’s second voice',
};

/** Fallbacks when the model leaves a role out (or a share link was hand-edited). */
const DEFAULTS: Record<SwatchId, { name: string; hex: string }> = {
  ground: { name: 'Paper', hex: '#F4F1EA' },
  ink: { name: 'Carbon', hex: '#1B1A17' },
  accent: { name: 'Signal', hex: '#E5482B' },
  support1: { name: 'Stone', hex: '#C9C2B3' },
  support2: { name: 'Moss', hex: '#6F7F5A' },
};

const clean = (s: string, max: number): string =>
  s.replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);

/** Turn whatever the model (or a URL) gave us into exactly five usable seeds. */
export function normalizeSeed(seed: Partial<Seed>): Seed {
  const colors = Array.isArray(seed.colors) ? seed.colors : [];
  const pick = (role: Role, nth = 0): { name: string; hex: string } | undefined => {
    const c = colors.filter((x) => x && x.role === role && parseHex(x.hex))[nth];
    return c ? { name: clean(c.name || '', 18), hex: c.hex } : undefined;
  };
  const ids: [SwatchId, Role, number][] = [
    ['ground', 'ground', 0],
    ['ink', 'ink', 0],
    ['accent', 'accent', 0],
    ['support1', 'support', 0],
    ['support2', 'support', 1],
  ];
  return {
    name: clean(seed.name || 'Untitled', 32) || 'Untitled',
    mood: clean(seed.mood || '', 140),
    colors: ids.map(([id, role, nth]) => {
      const got = pick(role, nth) ?? DEFAULTS[id];
      const hex = oklchToHex(hexToOklch(got.hex));
      return { role, name: got.name || DEFAULTS[id].name, hex };
    }),
  };
}

// ---------------------------------------------------------------------------------------------
// Contrast fitting

const BLACK = '#000000';
const WHITE = '#FFFFFF';

const minContrast = (fg: string, bgs: string[]): number =>
  Math.min(...bgs.map((b) => contrast(fg, b)));

/**
 * Move a colour's lightness (keeping hue, and chroma where the gamut allows) until it reaches
 * `target` against every background. Tries the direction away from the backgrounds first, then
 * the other way, then falls back to the better of black and white, which always clears 4.5:1
 * against one colour. Returns a hex that is guaranteed to be at least `target` when it can be.
 */
export function fit(color: Oklch, bgs: string[], target: number): string {
  const start = oklchToHex(color);
  if (minContrast(start, bgs) >= target) return start;
  const bgL = bgs.map((b) => hexToOklch(b).l);
  const meanL = bgL.reduce((a, b) => a + b, 0) / bgL.length;
  const dirs: number[] = color.l >= meanL ? [1, -1] : [-1, 1];
  const at = (l: number): string => oklchToHex({ l, c: color.c, h: color.h });
  for (const dir of dirs) {
    // Coarse scan to the first passing lightness, then bisect back towards the original colour,
    // so the fix moves the colour as little as possible.
    let prev = color.l;
    for (let l = color.l + dir * 0.02; ; l += dir * 0.02) {
      const lc = Math.min(1, Math.max(0, l));
      if (minContrast(at(lc), bgs) >= target) {
        let pass = lc;
        let fail = prev;
        for (let i = 0; i < 10; i++) {
          const mid = (pass + fail) / 2;
          if (minContrast(at(mid), bgs) >= target) pass = mid;
          else fail = mid;
        }
        return at(pass);
      }
      prev = lc;
      if (lc === 0 || lc === 1) break;
    }
  }
  return minContrast(BLACK, bgs) >= minContrast(WHITE, bgs) ? BLACK : WHITE;
}

/** Best text colour for a fill: a tint of the palette's ink, or of the ground, never pure grey. */
function textOn(fill: string, darkText: Oklch, lightText: Oklch, target = 4.5): string {
  const dark = fit(darkText, [fill], target);
  const light = fit(lightText, [fill], target);
  const cd = contrast(dark, fill);
  const cl = contrast(light, fill);
  // Prefer the side that is naturally further away; ties go to dark text.
  const best = cd >= cl ? dark : light;
  return contrast(best, fill) >= target ? best : contrast(BLACK, fill) >= contrast(WHITE, fill) ? BLACK : WHITE;
}

/**
 * Make sure a fill leaves room for text on it: if neither near-black nor near-white text can reach
 * 4.5:1 with the palette's own tints, nudge the fill's lightness (mid-greys are the trap).
 */
function fillWithRoom(fill: Oklch, darkText: Oklch, lightText: Oklch, prefer: 'darker' | 'lighter'): Oklch {
  let f = gamutMap(fill);
  for (let i = 0; i < 40; i++) {
    const hex = oklchToHex(f);
    const room = Math.max(contrast(fit(darkText, [hex], 4.5), hex), contrast(fit(lightText, [hex], 4.5), hex));
    if (room >= 4.6) return f;
    f = gamutMap({ ...f, l: Math.min(1, Math.max(0, f.l + (prefer === 'darker' ? -0.01 : 0.01))) });
  }
  return f;
}

// ---------------------------------------------------------------------------------------------
// Themes

const withL = (c: Oklch, l: number, maxC = c.c): Oklch => gamutMap({ l, c: Math.min(c.c, maxC), h: c.h });

function buildTheme(mode: Mode, s: Record<SwatchId, Oklch>): Theme {
  const light = mode === 'light';
  // Ground: the brand's own ground when it already lives in this mode, else a quiet derivation.
  const g = s.ground;
  const groundNative = light ? g.l >= 0.8 : g.l <= 0.35;
  // The other mode swaps roles the way a designer would: a dark brand's light mode sits on its own
  // light ink colour, and a light brand's dark mode sits on its own dark ink colour.
  const swapFrom = light ? (s.ink.l >= 0.75 ? s.ink : g) : s.ink.l <= 0.45 ? s.ink : g;
  const ground = groundNative
    ? gamutMap(g)
    : light
      ? withL(swapFrom, Math.max(0.965, Math.min(0.985, swapFrom.l)), 0.025)
      : withL(swapFrom, 0.185, 0.035);
  const groundHex = oklchToHex(ground);
  const surface = light
    ? withL(ground, Math.min(0.995, ground.l + 0.022), ground.c * 0.6)
    : withL(ground, Math.min(0.5, ground.l + 0.045), ground.c * 1.1);
  const surfaceHex = oklchToHex(surface);
  const bgs = [groundHex, surfaceHex];

  // Ink: the brand's ink when it already sits on the right side, pushed to ≥ 7:1 for body text.
  const inkNative = light ? s.ink.l <= 0.45 : s.ink.l >= 0.75;
  const inkFrom = groundNative ? s.ink : g;
  const inkStart = inkNative ? s.ink : light ? withL(inkFrom, 0.24, 0.05) : withL(inkFrom, 0.95, 0.03);
  const ink = fit(inkStart, bgs, 7);
  const inkL = hexToOklch(ink);
  const inkMuted = fit(withL(inkL, light ? Math.min(0.62, ground.l - 0.32) : Math.max(0.62, ground.l + 0.4)), bgs, 4.6);
  const line = (() => {
    // A hairline: 1.25–1.6:1 against the ground; decorative, not text.
    for (let t = 0; t <= 1; t += 0.02) {
      const l = ground.l + (inkL.l - ground.l) * t;
      const hex = oklchToHex(withL(ground, l, 0.03));
      if (contrast(hex, groundHex) >= 1.3) return hex;
    }
    return ink;
  })();

  const darkText = withL(light ? inkL : s.ground.l < 0.5 ? s.ground : s.ink, 0.2, 0.06);
  const lightText = withL(light ? ground : inkL, 0.985, 0.02);

  // Accent: a fill for the primary action. In dark mode lift very dark accents so they read.
  let accent = gamutMap(s.accent);
  if (!light && accent.l < 0.55) accent = withL(accent, 0.62);
  if (light && accent.l > 0.85) accent = withL(accent, 0.7);
  accent = fillWithRoom(accent, darkText, lightText, light ? 'darker' : 'lighter');
  const accentHex = oklchToHex(accent);
  const accentInk = textOn(accentHex, darkText, lightText);
  const accentText = fit(accent, bgs, 4.6);

  const support = fillWithRoom(gamutMap(s.support1), darkText, lightText, light ? 'darker' : 'lighter');
  const support2 = fillWithRoom(gamutMap(s.support2), darkText, lightText, light ? 'darker' : 'lighter');
  const supportHex = oklchToHex(support);
  const support2Hex = oklchToHex(support2);

  return {
    ground: groundHex,
    surface: surfaceHex,
    ink,
    'ink-muted': inkMuted,
    line,
    accent: accentHex,
    'accent-ink': accentInk,
    'accent-text': accentText,
    support: supportHex,
    'support-ink': textOn(supportHex, darkText, lightText),
    'support-2': support2Hex,
    'support-2-ink': textOn(support2Hex, darkText, lightText),
  };
}

const PAIRS: [TokenName, TokenName, number, string][] = [
  ['ink', 'ground', 7, 'body text'],
  ['ink', 'surface', 7, 'text on cards'],
  ['ink-muted', 'ground', 4.5, 'secondary text'],
  ['ink-muted', 'surface', 4.5, 'secondary text on cards'],
  ['accent-ink', 'accent', 4.5, 'primary button label'],
  ['accent-text', 'ground', 4.5, 'links'],
  ['accent-text', 'surface', 4.5, 'links on cards'],
  ['support-ink', 'support', 4.5, 'text on support fills'],
  ['support-2-ink', 'support-2', 4.5, 'text on the second support'],
];

export function checkPairs(themes: Record<Mode, Theme>, swatches: Swatch[] = []): Pair[] {
  const out: Pair[] = [];
  for (const mode of ['light', 'dark'] as const) {
    const t = themes[mode];
    for (const [fg, bg, min, use] of PAIRS) {
      out.push({ mode, fg, bg, fgHex: t[fg], bgHex: t[bg], ratio: contrast(t[fg], t[bg]), min, use });
    }
  }
  for (const s of swatches) {
    out.push({ mode: 'strip', fg: `on-${s.id}`, bg: s.id, fgHex: s.on, bgHex: s.hex, ratio: contrast(s.on, s.hex), min: 4.5, use: `labels on ${s.name}` });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------

export function buildPalette(input: Partial<Seed>): Palette {
  const seed = normalizeSeed(input);
  const byId = {} as Record<SwatchId, { name: string; hex: string; role: Role }>;
  (['ground', 'ink', 'accent', 'support1', 'support2'] as const).forEach((id, i) => {
    const c = seed.colors[i];
    if (c) byId[id] = c;
  });
  const ok = {} as Record<SwatchId, Oklch>;
  for (const id of Object.keys(byId) as SwatchId[]) ok[id] = gamutMap(hexToOklch(byId[id].hex));

  const themes = { light: buildTheme('light', ok), dark: buildTheme('dark', ok) };
  const native: Mode = ok.ground.l < 0.5 ? 'dark' : 'light';

  // Strip order is fixed by role, so colours can bloom into their slots as the model streams them:
  // ground first, the supports, the accent, ink last.
  const order: SwatchId[] = ['ground', 'support1', 'support2', 'accent', 'ink'];

  const inkHex = themes[native].ink;
  const groundHex = themes[native].ground;
  const swatches: Swatch[] = order.map((id, i) => {
    const hex = oklchToHex(ok[id]);
    const rgb = oklchToRgb(ok[id]);
    const dark = withL(hexToOklch(native === 'light' ? inkHex : groundHex), 0.18, 0.05);
    const lightT = withL(hexToOklch(native === 'light' ? groundHex : inkHex), 0.98, 0.02);
    return {
      id,
      role: byId[id].role,
      index: i + 1,
      name: byId[id].name,
      hex,
      oklch: ok[id],
      rgb: [Math.round(rgb.r * 255), Math.round(rgb.g * 255), Math.round(rgb.b * 255)],
      share: SHARES[id],
      on: textOn(hex, dark, lightT),
      use: USE[id],
    };
  });

  const name = (id: SwatchId): string => byId[id].name;
  const rules = [
    `${name('ground')} covers most of every screen (about ${SHARES.ground}%). Use surface for raised cards, never a new colour.`,
    `${name('accent')} is for the one primary action per view, plus focus and selection. Never for decoration, headings or large areas (about ${SHARES.accent}%).`,
    `Text is ${name('ink')} (ink) or ink-muted. Never put text in accent on a support fill.`,
    `${name('support1')} and ${name('support2')} are fills for tags, panels, charts and illustration. Set text on them only in their -ink tokens.`,
    `Links use accent-text, not accent: it is the same hue, tuned to pass 4.5:1 on ground and surface.`,
    `Borders are line (a hairline). Don't add shadows or gradients in these colours.`,
    `Dark mode uses the dark tokens as they are; don't invert or recompute them.`,
  ];

  const p: Palette = { name: seed.name, mood: seed.mood, native, swatches, themes, pairs: [], rules };
  p.pairs = checkPairs(themes, swatches);
  return p;
}

export { cssOklch };
