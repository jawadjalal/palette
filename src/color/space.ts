/** Colour maths: sRGB hex, OKLab/OKLCH (Björn Ottosson), gamut mapping and WCAG 2 contrast. */

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

/** OKLCH with l in 0..1, c in 0..~0.4, h in degrees 0..360. */
export interface Oklch {
  l: number;
  c: number;
  h: number;
}

const clamp01 = (n: number): number => Math.min(1, Math.max(0, n));

export function parseHex(input: string): Rgb | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(input.trim());
  if (!m || m[1] === undefined) return null;
  let hex = m[1];
  if (hex.length === 3) hex = hex.replace(/(.)/g, '$1$1');
  const n = parseInt(hex, 16);
  return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255 };
}

export function toHex({ r, g, b }: Rgb): string {
  const h = (v: number): string => Math.round(clamp01(v) * 255).toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`.toUpperCase();
}

const toLinear = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const fromLinear = (v: number): number => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

export function rgbToOklch({ r, g, b }: Rgb): Oklch {
  const lr = toLinear(r);
  const lg = toLinear(g);
  const lb = toLinear(b);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const c = Math.hypot(A, B);
  let h = (Math.atan2(B, A) * 180) / Math.PI;
  if (h < 0) h += 360;
  return { l: L, c: c < 1e-4 ? 0 : c, h: c < 1e-4 ? 0 : h };
}

/** Unclamped linear-light conversion; values outside 0..1 mean out of sRGB gamut. */
function oklchToLinear({ l, c, h }: Oklch): [number, number, number] {
  const hr = (h * Math.PI) / 180;
  const A = c * Math.cos(hr);
  const B = c * Math.sin(hr);
  const l_ = (l + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m_ = (l - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s_ = (l - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [
    4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
    -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
    -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
  ];
}

const EPS = 1e-6;
export function inGamut(c: Oklch): boolean {
  return oklchToLinear(c).every((v) => v >= -EPS && v <= 1 + EPS);
}

/** Map into sRGB by reducing chroma at constant lightness and hue (binary search). */
export function gamutMap(c: Oklch): Oklch {
  const l = clamp01(c.l);
  if (l <= 0) return { l: 0, c: 0, h: c.h };
  if (l >= 1) return { l: 1, c: 0, h: c.h };
  const start = { l, c: Math.max(0, c.c), h: c.h };
  if (inGamut(start)) return start;
  let lo = 0;
  let hi = start.c;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (inGamut({ l, c: mid, h: c.h })) lo = mid;
    else hi = mid;
  }
  return { l, c: lo, h: c.h };
}

export function oklchToRgb(c: Oklch): Rgb {
  const [r, g, b] = oklchToLinear(gamutMap(c));
  return { r: clamp01(fromLinear(r)), g: clamp01(fromLinear(g)), b: clamp01(fromLinear(b)) };
}

export const oklchToHex = (c: Oklch): string => toHex(oklchToRgb(c));

export function hexToOklch(hex: string): Oklch {
  const rgb = parseHex(hex);
  if (!rgb) throw new Error(`Not a hex colour: ${hex}`);
  return rgbToOklch(rgb);
}

/** CSS `oklch()` string, rounded the way people write it. */
export function cssOklch(c: Oklch): string {
  const l = (c.l * 100).toFixed(1).replace(/\.0$/, '');
  const ch = c.c.toFixed(3);
  const h = c.c < 0.002 ? '0' : c.h.toFixed(1).replace(/\.0$/, '');
  return `oklch(${l}% ${ch} ${h})`;
}

export function luminance({ r, g, b }: Rgb): number {
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/** WCAG 2.x contrast ratio between two hex colours, 1..21. */
export function contrast(a: string, b: string): number {
  const ra = parseHex(a);
  const rb = parseHex(b);
  if (!ra || !rb) throw new Error(`Bad colour pair ${a} / ${b}`);
  const la = luminance(ra);
  const lb = luminance(rb);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/** Round to the precision we print (2 decimals, floored so a printed 4.50 is never really 4.499). */
export const ratioLabel = (r: number): string => (Math.floor(r * 100) / 100).toFixed(2);
