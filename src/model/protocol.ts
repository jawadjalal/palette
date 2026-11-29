/**
 * The one model call. The model answers in seven short lines (cheaper and easier to stream than
 * JSON); `LineParser` turns the token stream into events as each line completes, so the first
 * colour reaches the page while the rest are still being written.
 */
import type { Role, Seed } from '../color/palette.js';

export const MODEL = 'morph-dsv41flash-1017';

export const SYSTEM_PROMPT = `You are a brand colourist with a strong point of view, in the tradition of Kyle Anthony Miller and Pentagram. Someone tells you what they are making. You choose its palette.

Answer in exactly these 7 lines and nothing else:
ground: <Word> #RRGGBB
ink: <Word> #RRGGBB
accent: <Word> #RRGGBB
support: <Word> #RRGGBB
support: <Word> #RRGGBB
name: <two words at most>
mood: <one sentence, under 16 words, about the light, material or feeling the colours come from>

Roles:
- ground covers most of the surface. Decide light or dark from the brief.
- ink is for text on the ground. Strong contrast with ground.
- accent is rare: only the primary action. Vivid, and clearly apart from ground and ink.
- support colours are secondary fills (tags, panels, charts, illustration). They harmonise with the accent but are quieter or deeper.

Taste:
- Draw the colours from the subject's own world: its materials, light, place, era, tools.
- Commit to an idea. Five colours that tell one story, like a temperature ramp or a time of day.
- Avoid the default software look: no indigo or violet #6366F1-style primaries, no teal on navy, no purple-pink gradients, unless the brief truly calls for them.
- The accent is the one colour people remember. Find it in the subject's world (a tool, a material, a signal, a plant, a uniform). Orange-red is the most overused accent: use it only when the subject owns it.
- Grounds are rarely pure white or black: give them a slight temperature. Grounds may also be a colour (deep green, ochre, ink blue) when the brief is bold.
- <Word> is one evocative word for the colour, specific to this brief, like ORIGIN, PHOTON, FLUX, EMBER. Avoid stock words (Signal, Slate, Chalk, Graphite) unless nothing else fits.`;

export interface ModelEvent {
  t: 'meta' | 'color';
  name?: string;
  mood?: string;
  role?: Role;
  hex?: string;
}

const LINE = /^\s*(name|mood|ground|ink|accent|support)\s*[:\-–]\s*(.+?)\s*$/i;
const COLOR = /^(.*?)[\s:,(]*#([0-9a-f]{6}|[0-9a-f]{3})\b/i;

/** Parse one line of the model's answer. */
export function parseLine(line: string): ModelEvent | null {
  const m = LINE.exec(line.replace(/[*_`]/g, ''));
  if (!m || !m[1] || !m[2]) return null;
  const key = m[1].toLowerCase();
  const value = m[2].trim();
  if (key === 'name') return { t: 'meta', name: value.replace(/^["']|["']$/g, '').slice(0, 32) };
  if (key === 'mood') return { t: 'meta', mood: value.replace(/^["']|["']$/g, '').slice(0, 140) };
  const c = COLOR.exec(value);
  if (!c || c[2] === undefined) return null;
  const word = (c[1] ?? '').replace(/["']/g, '').trim().split(/\s+/)[0] ?? '';
  return { t: 'color', role: key as Role, name: word.slice(0, 18), hex: `#${c[2].toUpperCase()}` };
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

/** Fold events into a seed (the engine fills anything missing). */
export function seedFromEvents(events: ModelEvent[]): Seed {
  const seed: Seed = { name: '', mood: '', colors: [] };
  for (const e of events) {
    if (e.t === 'meta') {
      if (e.name) seed.name = e.name;
      if (e.mood) seed.mood = e.mood;
    } else if (e.role && e.hex) {
      seed.colors.push({ role: e.role, name: e.name ?? '', hex: e.hex });
    }
  }
  return seed;
}

/** Wire format from /api/palette: one JSON object per line. */
export type WireEvent =
  | { t: 'meta'; name?: string; mood?: string }
  | { t: 'color'; role: Role; name: string; hex: string }
  | { t: 'done'; seed: Seed; cached: boolean; ms: number; usage?: { in: number; out: number } }
  | { t: 'error'; message: string };

export function normalizePrompt(q: string): string {
  return q.toLowerCase().replace(/\s+/g, ' ').replace(/[^\p{L}\p{N} ,.'&-]/gu, '').trim().slice(0, 200);
}
