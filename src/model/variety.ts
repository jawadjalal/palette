/** Checks that different briefs give different colour systems. */
import { hexToOklch } from '../color/space.js';

type Lab = [number, number, number];

function lab(hex: string): Lab {
  const o = hexToOklch(hex);
  const h = (o.h * Math.PI) / 180;
  return [o.l, o.c * Math.cos(h), o.c * Math.sin(h)];
}

/** ΔE in OKLab, scaled by 100 so it reads like CIE ΔE (about 2 is a just-visible step). */
export function deltaE(a: string, b: string): number {
  const p = lab(a);
  const q = lab(b);
  return 100 * Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

/** A warm off-white: very light, a little chroma, hue between red-orange and yellow-green (cream, ivory, bone, paper). */
export function isWarmOffWhite(hex: string): boolean {
  const o = hexToOklch(hex);
  return o.l >= 0.88 && o.c >= 0.006 && o.c <= 0.06 && o.h >= 40 && o.h <= 115;
}

/** The colour a system opens on: its lightest, the first strip of the staircase. */
export function opener(colors: { hex: string }[]): string {
  return [...colors].sort((a, b) => hexToOklch(b.hex).l - hexToOklch(a.hex).l)[0]?.hex ?? '';
}

export interface Clash {
  a: { system: number; hex: string };
  b: { system: number; hex: string };
  dE: number;
}

/** Every pair of colours from two different systems closer than `limit`. */
export function clashes(systems: { hex: string }[][], limit = 5): Clash[] {
  const out: Clash[] = [];
  for (let i = 0; i < systems.length; i++)
    for (let j = i + 1; j < systems.length; j++)
      for (const a of systems[i]!)
        for (const b of systems[j]!) {
          const dE = deltaE(a.hex, b.hex);
          if (dE < limit) out.push({ a: { system: i, hex: a.hex }, b: { system: j, hex: b.hex }, dE });
        }
  return out;
}
