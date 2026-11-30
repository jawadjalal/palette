import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LineParser, seedFromEvents, type ModelEvent } from '../src/model/protocol';
import { normalizeBrand } from '../src/color/ramp';
import { clashes, deltaE, isWarmOffWhite, opener } from '../src/model/variety';

// Real model answers to ten varied briefs, recorded with `node scripts/variety.mjs` using the
// current system prompt. Re-record after any change to the prompt.
const FILE = process.env.VARIETY_FILE ?? new URL('./fixtures/variety.json', import.meta.url).pathname;
const { answers } = JSON.parse(readFileSync(FILE, 'utf8')) as { answers: { prompt: string; text: string }[] };

const systems = answers.map((a) => {
  const events: ModelEvent[] = [];
  const p = new LineParser((e) => events.push(e));
  p.push(a.text);
  p.end();
  return { prompt: a.prompt, ...normalizeBrand(seedFromEvents(events)) };
});

describe('different briefs give different colour systems', () => {
  it('every brief gives a full system', () => {
    expect(systems).toHaveLength(10);
    for (const s of systems) expect(s.colors.length).toBeGreaterThanOrEqual(6);
  });

  // A literal "no two colours within ΔE 5 across ten systems" is below chance: ten random 9-colour
  // palettes with the same light-to-dark spread average 83 such pairs, and none of 400 random runs
  // reaches zero. These bars catch a shared template instead. Random baseline / before the fix:
  // clashes 83 / 229, most shared by one pair 4.9 / 9, near-exact repeats 8.2 / 70, one colour in 10 of 10 systems.
  const all = systems.map((s) => s.colors);

  it('no more clashes within ΔE 5 than random palettes give', () => {
    expect(clashes(all, 5).length).toBeLessThanOrEqual(90);
  });

  it('no two systems share more than 5 colours', () => {
    for (let i = 0; i < all.length; i++)
      for (let j = i + 1; j < all.length; j++) {
        const shared = clashes([all[i]!, all[j]!], 5).length;
        expect(shared, `${systems[i]!.prompt} / ${systems[j]!.prompt}`).toBeLessThanOrEqual(5);
      }
  });

  it('near-exact repeats (ΔE < 2) stay near chance', () => {
    expect(clashes(all, 2).length).toBeLessThanOrEqual(16);
  });

  it('no colour turns up in more than half the systems', () => {
    for (const [i, colors] of all.entries())
      for (const c of colors) {
        const n = 1 + all.filter((o, j) => j !== i && o.some((x) => deltaE(x.hex, c.hex) < 3)).length;
        expect(n, `${systems[i]!.prompt} ${c.hex}`).toBeLessThanOrEqual(5);
      }
  });

  it('at most one system in three opens on a warm off-white', () => {
    const cream = systems.filter((s) => isWarmOffWhite(opener(s.colors))).map((s) => `${s.prompt}: ${opener(s.colors)}`);
    expect(cream.length, cream.join('; ')).toBeLessThanOrEqual(Math.floor(systems.length / 3));
  });

  it('the ΔE measure behaves: identical is 0, black to white is 100', () => {
    expect(deltaE('#E8A33D', '#E8A33D')).toBe(0);
    expect(deltaE('#000000', '#FFFFFF')).toBeCloseTo(100, 0);
    expect(isWarmOffWhite('#F4F1E8')).toBe(true);
    expect(isWarmOffWhite('#FFFFFF')).toBe(false);
    expect(isWarmOffWhite('#E8FBF7')).toBe(false);
  });
});
