/**
 * Post formats. Every image in a post shares one aspect ratio so X shows them as one panorama
 * (see docs/x-layout.md). Each tile renders at its export size in px; the preview scales it down.
 */
import type { CSSProperties, ReactElement } from 'react';
import type { Brand, Ramp } from '../color/ramp';
import { contrast, hexToOklch, ratioLabel } from '../color/space';
import { RampColumn } from './staircase';
import { PaletteStyles, PreviewApp, PreviewPoster } from './palette-preview';

export type FormatId = 'strips' | 'pairings' | 'applied';

export const FORMATS: Record<FormatId, { label: string; w: number; h: number; about: string }> = {
  strips: { label: 'strips', w: 600, h: 3600, about: 'one tall strip per colour, 1:6' },
  pairings: { label: 'type pairings', w: 1000, h: 2000, about: 'a typeface on each colour pair, 1:2' },
  applied: { label: 'applied', w: 1200, h: 1200, about: 'poster and app screen, light and dark, 1:1' },
};

export interface Pairing {
  bg: { name: string; hex: string };
  fg: { name: string; hex: string };
  ratio: number;
  face: Face;
}

export interface Face {
  name: string;
  family: string;
  weight: number;
  stretch?: string;
  italic?: boolean;
}

export const FACES: Face[] = [
  { name: 'Geist', family: "'Geist Variable', 'Geist', sans-serif", weight: 560 },
  { name: 'Instrument Serif', family: "'Instrument Serif', serif", weight: 400 },
  { name: 'Archivo Condensed', family: "'Archivo Variable', 'Archivo', sans-serif", weight: 780, stretch: '68%' },
  { name: 'Geist Mono', family: "'Geist Mono Variable', 'Geist Mono', monospace", weight: 480 },
];

/** One pairing per colour: its base as the ground, the most vivid brand colour that reads on it as type. */
export function pairings(brand: Brand, max = 8): Pairing[] {
  const ramps = brand.ramps.slice(0, max);
  return ramps.map((r, i) => {
    const others = brand.ramps
      .filter((o) => o !== r)
      .map((o) => ({ name: o.name, hex: o.hex, ratio: contrast(o.hex, r.hex), c: hexToOklch(o.hex).c }))
      .filter((o) => o.ratio >= 4.5);
    // Prefer colour over a plain near-black or near-white when one passes; otherwise the strongest.
    const vivid = others.filter((o) => o.c > 0.06).sort((a, b) => b.c - a.c)[0];
    const strongest = others.sort((a, b) => b.ratio - a.ratio)[0];
    const pick = vivid ?? strongest ?? ownEnd(r);
    return { bg: { name: r.name, hex: r.hex }, fg: { name: pick.name, hex: pick.hex }, ratio: contrast(pick.hex, r.hex), face: FACES[i % FACES.length]! };
  });
}

/** The ramp's own text colour on its base (always at least 4.5:1). */
function ownEnd(r: Ramp): { name: string; hex: string } {
  const on = r.steps[r.baseIndex]!.on;
  const dark = hexToOklch(on).l < 0.5;
  const name = on === '#000000' ? 'Black' : on === '#FFFFFF' ? 'White' : `${r.name} ${dark ? 'ink' : 'light'}`;
  return { name, hex: on };
}

const pad = (n: number): string => String(n).padStart(2, '0');
const grade = (r: number): string => (r >= 7 ? 'AAA' : r >= 4.5 ? 'AA' : r >= 3 ? 'AA large' : 'fails');

export function StripTile({ ramp }: { ramp: Ramp }): ReactElement {
  return (
    <div className="tile tile-strip" style={{ width: FORMATS.strips.w, height: FORMATS.strips.h }}>
      <RampColumn ramp={ramp} unfolded />
    </div>
  );
}

export function PairTile({ p, i, n, word }: { p: Pairing; i: number; n: number; word: string }): ReactElement {
  const { w, h } = FORMATS.pairings;
  const face: CSSProperties = { fontFamily: p.face.family, fontWeight: p.face.weight, ...(p.face.stretch ? { fontStretch: p.face.stretch } : {}) };
  // The brand word runs across every tile in the post: each tile shows its own slice of it.
  const total = n * w;
  const bandH = 1010;
  return (
    <div className="tile tile-pair" style={{ width: w, height: h, background: p.bg.hex, color: p.fg.hex }}>
      <div className="tp-top">
        <span>
          {pad(i + 1)}/{pad(n)}
        </span>
        <span>{p.face.name}</span>
      </div>
      <div className="tp-spec" style={face}>
        Aa
      </div>
      <div className="tp-line" style={face}>
        {p.fg.name} on {p.bg.name}
      </div>
      <div className="tp-meta">
        <span>
          {p.fg.hex} on {p.bg.hex}
        </span>
        <span>
          {ratioLabel(p.ratio)}:1 {grade(p.ratio)}
        </span>
      </div>
      <svg className="tp-word" width={w} height={bandH} viewBox={`${i * w} 0 ${w} ${bandH}`} aria-hidden>
        <text
          x={48}
          y={bandH - 64}
          textLength={total - 96}
          lengthAdjust="spacingAndGlyphs"
          fill={p.fg.hex}
          style={{ fontFamily: "'Archivo Variable', 'Archivo', sans-serif", fontWeight: 820, fontStretch: '62%', fontSize: 940, letterSpacing: '-0.02em' }}
        >
          {word.toUpperCase()}
        </text>
      </svg>
    </div>
  );
}

export type AppliedKind = 'poster-light' | 'app-light' | 'app-dark' | 'poster-dark';
export const APPLIED: AppliedKind[] = ['poster-light', 'app-light', 'app-dark', 'poster-dark'];

export function AppliedTile({ brand, kind }: { brand: Brand; kind: AppliedKind }): ReactElement {
  const { w, h } = FORMATS.applied;
  const mode = kind.endsWith('dark') ? 'dark' : 'light';
  const theme = brand.palette.themes[mode];
  const p = brand.palette;
  const shares: [number, number, number, number, number] = [p.swatches[0]!.share, p.swatches[1]!.share, p.swatches[2]!.share, p.swatches[3]!.share, p.swatches[4]!.share];
  return (
    <div className="tile tile-applied" style={{ width: w, height: h, background: kind === 'app-light' ? theme.support : kind === 'app-dark' ? theme['support-2'] : theme.ground }}>
      <PaletteStyles />
      <div className="ta-inner" data-kind={kind}>
        {kind.startsWith('app') ? (
          <PreviewApp theme={theme} name={brand.name} mood={brand.mood} />
        ) : (
          <PreviewPoster theme={theme} name={brand.name} mood={brand.mood} shares={shares} />
        )}
      </div>
    </div>
  );
}

/** Every tile in a format, in post order. */
export function tilesFor(brand: Brand, format: FormatId): { key: string; label: string; el: ReactElement }[] {
  if (format === 'strips')
    return brand.ramps.map((r) => ({ key: `s-${r.name}-${r.hex}`, label: `${pad(r.index)} ${r.name}`, el: <StripTile ramp={r} /> }));
  if (format === 'pairings') {
    const ps = pairings(brand);
    return ps.map((p, i) => ({ key: `p-${i}-${p.bg.hex}`, label: `${p.fg.name} on ${p.bg.name}`, el: <PairTile p={p} i={i} n={ps.length} word={brand.name} /> }));
  }
  return APPLIED.map((k) => ({ key: `a-${k}`, label: k.replace('-', ', '), el: <AppliedTile brand={brand} kind={k} /> }));
}
