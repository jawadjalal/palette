/**
 * The one model call. The model answers in short lines (cheaper and easier to stream than JSON):
 * one line per named colour, then a name and a mood. `LineParser` turns the token stream into
 * events as each line completes, so the first colour reaches the page while the rest are written.
 */
import type { BrandSeed } from '../color/ramp.js';

export const MODEL = 'morph-dsv41flash-1017';

export const SYSTEM_PROMPT = `You are a brand colourist with a strong point of view, in the tradition of Kyle Anthony Miller and Pentagram. Someone gives you a brand, a website, colours sampled from a photo, or what they are making. You build its colour system.

Answer with 9 colour lines (between 6 and 12 if the brief clearly needs fewer or more), then two lines, and nothing else:
<Name> #RRGGBB
...
name: <the brand or palette name, two words at most>
mood: <one sentence, under 18 words, about the materials, light and place the colours come from>

What a good set looks like (a defence-tech brand, Arklink):
Paper #F2F0EB
Glass #CDD8D6
Stone #9A958A
Sodium #F28C28
Lichen #7B968D
Patina #345E50
Moss #2A423B
Graphite #1E2022
Carbon #121314

Rules:
- The Arklink set only shows the shape of a good answer. Never reuse its names or values: build from this brief's own world.
- Every <Name> is one word from the brand's own world: its materials, tools, places, light, era. Specific and evocative, never generic (no Primary, Accent, Blue, Dark).
- The set runs from a near-white neutral to a near-black, with real colours between: two or three neutrals at different depths, one vivid signature colour, and a family of quieter colours that belong with it.
- Spread the lightness: the colours should step from light to dark, not cluster.
- Neutrals carry a slight temperature; avoid pure #FFFFFF and #000000.
- If colours were found on the brand's site or photo, build around them: keep the signature colour recognisable.
- Avoid the default software look (indigo #6366F1, teal on navy, purple-pink) unless the brand really owns it. Orange-red is overused: only when the brand owns it.`;

export interface ModelEvent {
  t: 'meta' | 'color';
  name?: string;
  mood?: string;
  hex?: string;
}

const META = /^\s*(name|mood)\s*[:\-–]\s*(.+?)\s*$/i;
const COLOR = /^\s*(?:\d+[.)]\s*)?(?:([a-z][a-z ]{0,20}?)\s*:\s*)?([^#:]*?)[\s:,\-–(]*#([0-9a-f]{6})\b/i;
const ROLE_WORD = /^(ground|ink|accent|support|signal|colou?r|primary|secondary|neutral)\s*\d*$/i;

/** Parse one line of the model's answer. */
export function parseLine(line: string): ModelEvent | null {
  const text = line.replace(/[*_`]/g, '');
  const m = META.exec(text);
  if (m && m[1] && m[2]) {
    const v = m[2].replace(/^["']|["']$/g, '');
    return m[1].toLowerCase() === 'name' ? { t: 'meta', name: v.slice(0, 32) } : { t: 'meta', mood: v.slice(0, 160) };
  }
  const c = COLOR.exec(text);
  if (!c || c[3] === undefined) return null;
  // "accent: Beacon #E8A33D" names the colour after the label; "Moss: #2A423B" names it in the label.
  const label = (c[1] ?? '').trim();
  const after = (c[2] ?? '').replace(/["']/g, '').trim();
  const raw = after || (ROLE_WORD.test(label) ? '' : label);
  const word = raw.split(/\s+/)[0] ?? '';
  return { t: 'color', name: word.slice(0, 16), hex: `#${c[3].toUpperCase()}` };
}

/** Feed it text deltas; it calls back once per completed line. Call `end()` for the last line. */
export class LineParser {
  private buf = '';
  constructor(private readonly on: (e: ModelEvent) => void) {}
  push(delta: string): void {
    this.buf += delta;
    let i: number;
    while ((i = this.buf.indexOf('\n')) >= 0) {
      const line = this.buf.slice(0, i);
      this.buf = this.buf.slice(i + 1);
      const e = parseLine(line);
      if (e) this.on(e);
    }
  }
  end(): void {
    const e = parseLine(this.buf);
    this.buf = '';
    if (e) this.on(e);
  }
}

/** Fold events into a brand seed (the engine dedupes and caps at 12). */
export function seedFromEvents(events: ModelEvent[]): BrandSeed {
  const seed: BrandSeed = { name: '', mood: '', colors: [] };
  for (const e of events) {
    if (e.t === 'meta') {
      if (e.name) seed.name = e.name;
      if (e.mood) seed.mood = e.mood;
    } else if (e.hex) {
      seed.colors.push({ name: e.name ?? '', hex: e.hex });
    }
  }
  return seed;
}

/** Wire format from /api/palette: one JSON object per line. */
export type WireEvent =
  | { t: 'meta'; name?: string; mood?: string }
  | { t: 'color'; name: string; hex: string }
  | { t: 'source'; kind: 'site'; title: string; colors: string[] }
  | { t: 'done'; seed: BrandSeed; cached: boolean; ms: number; usage?: { in: number; out: number } }
  | { t: 'error'; message: string };

export function normalizePrompt(q: string): string {
  return q.toLowerCase().replace(/\s+/g, ' ').replace(/[^\p{L}\p{N} ,.'&#/:-]/gu, '').trim().slice(0, 300);
}

/** A bare domain or URL is a site to read. */
export function asUrl(q: string): URL | null {
  const t = q.trim();
  if (/\s/.test(t) || !/\.[a-z]{2,}(\/|$)/i.test(t)) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`);
    return /^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(u.hostname) || u.hostname.endsWith('.internal') ? null : u;
  } catch {
    return null;
  }
}
