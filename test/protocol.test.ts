import { describe, expect, it } from 'vitest';
import { LineParser, normalizePrompt, parseLine, seedFromEvents, type ModelEvent } from '../src/model/protocol';

describe('model protocol', () => {
  it('parses colour lines in the forms models actually write', () => {
    expect(parseLine('ground: Midnight #0E1420')).toEqual({ t: 'color', role: 'ground', name: 'Midnight', hex: '#0E1420' });
    expect(parseLine('**accent**: Sodium (#f2a541)')).toEqual({ t: 'color', role: 'accent', name: 'Sodium', hex: '#F2A541' });
    expect(parseLine('Support - Moss, #6f8a6b')).toEqual({ t: 'color', role: 'support', name: 'Moss', hex: '#6F8A6B' });
    expect(parseLine('ink: #fff')).toEqual({ t: 'color', role: 'ink', name: '', hex: '#FFF' });
    expect(parseLine('name: "Night Ward"')).toEqual({ t: 'meta', name: 'Night Ward' });
    expect(parseLine('Here is your palette:')).toBeNull();
    expect(parseLine('accent: no colour here')).toBeNull();
  });

  it('emits each line as soon as it completes, across arbitrary chunking', () => {
    const text = 'ground: Midnight #0E1420\nink: Linen #E8E2D6\naccent: Sodium #F2A541\nsupport: Dusk #3B4A6B\nsupport: Moss #6F8A6B\nname: Night Ward\nmood: Sodium light.';
    for (let size = 1; size < 12; size++) {
      const events: ModelEvent[] = [];
      const p = new LineParser((e) => events.push(e));
      let firstAt = -1;
      for (let i = 0; i < text.length; i += size) {
        p.push(text.slice(i, i + size));
        if (firstAt < 0 && events.length) firstAt = i;
      }
      p.end();
      expect(events).toHaveLength(7);
      expect(firstAt).toBeLessThan(30);
      const seed = seedFromEvents(events);
      expect(seed.name).toBe('Night Ward');
      expect(seed.colors.map((c) => c.role)).toEqual(['ground', 'ink', 'accent', 'support', 'support']);
    }
  });

  it('normalises prompts for the cache key', () => {
    expect(normalizePrompt('  A Calm   app!! <script> ')).toBe('a calm app script');
  });
});
