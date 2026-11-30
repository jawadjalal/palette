/**
 * The one model call. The model answers in short lines (cheaper and easier to stream than JSON):
 * one line per named colour, then a name and a mood. `LineParser` turns the token stream into
 * events as each line completes, so the first colour reaches the page while the rest are written.
 */
import type { BrandSeed } from '../color/ramp.js';

export const MODEL = 'morph-dsv41flash-1017';

export const SYSTEM_PROMPT = `You are a brand colourist with a strong point of view, in the tradition of Kyle Anthony Miller and Pentagram. Someone gives you a brand, a website, colours sampled from a photo, or what they are making. You build its colour system from that brief's own world, never from a template.

Answer with 6 to 12 colour lines (use as many as the brief needs, often 8 or 9), then two lines, and nothing else:
<Name> #RRGGBB
...
name: <the brand or palette name, two words at most>
mood: <one sentence, under 18 words, about the materials, light and place the colours come from>

How to build it:
- First picture the brief: its light, materials, place and era. A reef at noon is turquoise water, coral and white sand. A Finnish metal festival is black, blood red and steel. A sauna is smoked spruce, birch and hot stone. Every colour must come from that picture.
- The structure follows the brief too. A quiet brand can be mostly tints and shades of one hue. A loud one can carry three saturated colours. A night brand can be mostly dark. There is no fixed recipe of slots.
- You do not need a white or a black. Every colour you give becomes a full 50 to 900 ramp, so the system already has its lightest and darkest steps. Give a very light colour only if it is a real colour of this brief's world, and then it leans clearly towards the brand's own hue (sea foam, glacier, blossom, lilac). Cream, ivory, bone, paper, linen, oat, beige, sand and every warm off-white are out unless the brief is literally about paper, bread or wool.
- The darkest colour, if you give one, is a deep version of one of the brand's hues (navy, oxblood, forest, aubergine, petrol), not a neutral near-black, unless the brief is about black itself.
- At most two neutrals. They lean towards the brand's main hue: cool greys for a cool brand. No warm greys or taupes unless the brief is warm and earthy.
- The signature colour is the one thing a person would remember from this brief. The most overused signatures are amber, mustard, ochre, saffron, orange and the brick, rust, terracotta and tomato reds: use one only if the brief names it or its source (fire, sodium light, citrus, brick, clay). Red is not a default either: only when the brief owns red (a roundel, a flag, blood, chilli, lacquer). Otherwise find the colour this brief owns, in whatever hue that is: a teal, a violet, a chartreuse, a cobalt, a pink, a jade.
- Spread the lightness from light to dark so the colours step, not cluster.
- Every <Name> is one word from the brief's world: its materials, tools, places, light, era. Specific and evocative, never generic (no Primary, Accent, Blue, Dark, Signal).
- If colours were found on the brand's site or photo, build around them and keep the signature colour recognisable; the rules above give way to the brand's real colours.
- Avoid the default software look (indigo #6366F1, teal on navy, purple-pink) unless the brand really owns it.`;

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
