import { describe, expect, it } from 'vitest';
import { LineParser, asUrl, normalizePrompt, parseLine, seedFromEvents, type ModelEvent } from '../src/model/protocol';

describe('model protocol', () => {
  it('parses named colour lines in the forms models actually write', () => {
    expect(parseLine('Sodium #F28C28')).toEqual({ t: 'color', name: 'Sodium', hex: '#F28C28' });
    expect(parseLine('3. **Patina** (#345e50)')).toEqual({ t: 'color', name: 'Patina', hex: '#345E50' });
    expect(parseLine('Moss: #2a423b')).toEqual({ t: 'color', name: 'Moss', hex: '#2A423B' });
    expect(parseLine('accent: Beacon #E8A33D')).toEqual({ t: 'color', name: 'Beacon', hex: '#E8A33D' });
    expect(parseLine('name: "Night Crossing"')).toEqual({ t: 'meta', name: 'Night Crossing' });
    expect(parseLine('mood: Sodium lamps on wet steel.')).toEqual({ t: 'meta', mood: 'Sodium lamps on wet steel.' });
    expect(parseLine('Here is your palette:')).toBeNull();
    expect(parseLine('Moss and no colour')).toBeNull();
  });

  it('emits each line as soon as it completes, across arbitrary chunking', () => {
    const text = 'Salt #F1EFE8\nFog #D3D8D6\nHull #8C9A9C\nBrine #3E6B72\nBeacon #E8A33D\nAmber #B96A2E\nPine #4F6B57\nDeep #22333A\nNight #121A1F\nname: Night Crossing\nmood: Diesel warmth.';
    for (let size = 1; size < 12; size++) {
      const events: ModelEvent[] = [];
      const p = new LineParser((e) => events.push(e));
      let firstAt = -1;
      for (let i = 0; i < text.length; i += size) {
        p.push(text.slice(i, i + size));
        if (firstAt < 0 && events.length) firstAt = i;
      }
      p.end();
      expect(events).toHaveLength(11);
      expect(firstAt).toBeLessThan(24);
      const seed = seedFromEvents(events);
      expect(seed.name).toBe('Night Crossing');
      expect(seed.colors.map((c) => c.name)).toEqual(['Salt', 'Fog', 'Hull', 'Brine', 'Beacon', 'Amber', 'Pine', 'Deep', 'Night']);
    }
  });

  it('normalises prompts for the cache key, keeping URLs readable', () => {
    expect(normalizePrompt('  A Calm   app!! <script> ')).toBe('a calm app script');
    expect(normalizePrompt('https://Linear.app/')).toBe('https://linear.app/');
  });

  it('reads bare domains and URLs as sites, never private hosts', () => {
    expect(asUrl('linear.app')?.hostname).toBe('linear.app');
    expect(asUrl('https://www.stripe.com/pricing')?.hostname).toBe('www.stripe.com');
    expect(asUrl('a natural wine bar in Lisbon')).toBeNull();
    expect(asUrl('localhost:3000')).toBeNull();
    expect(asUrl('http://192.168.1.4/x.y')).toBeNull();
  });
});
