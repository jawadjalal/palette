import { describe, expect, it } from 'vitest';
import { contrast, cssOklch, gamutMap, hexToOklch, inGamut, oklchToHex, parseHex, toHex } from '../src/color/space';

describe('colour space', () => {
  it('parses 3- and 6-digit hex and rejects junk', () => {
    expect(parseHex('#fff')).toEqual({ r: 1, g: 1, b: 1 });
    expect(toHex(parseHex('0b1220')!)).toBe('#0B1220');
    expect(parseHex('#12345')).toBeNull();
    expect(parseHex('red')).toBeNull();
  });

  it('matches reference OKLCH values', () => {
    const red = hexToOklch('#FF0000');
    expect(red.l).toBeCloseTo(0.628, 3);
    expect(red.c).toBeCloseTo(0.2577, 3);
    expect(red.h).toBeCloseTo(29.23, 1);
    const white = hexToOklch('#FFFFFF');
    expect(white.l).toBeCloseTo(1, 4);
    expect(white.c).toBe(0);
  });

  it('round-trips every 6-bit-step sRGB colour exactly', () => {
    for (let r = 0; r < 256; r += 17)
      for (let g = 0; g < 256; g += 17)
        for (let b = 0; b < 256; b += 17) {
          const hex = toHex({ r: r / 255, g: g / 255, b: b / 255 });
          expect(oklchToHex(hexToOklch(hex))).toBe(hex);
        }
  });

  it('gamut-maps by chroma only, landing inside sRGB', () => {
    const wild = { l: 0.7, c: 0.4, h: 150 };
    expect(inGamut(wild)).toBe(false);
    const m = gamutMap(wild);
    expect(inGamut(m)).toBe(true);
    expect(m.l).toBe(0.7);
    expect(m.h).toBe(150);
    expect(m.c).toBeLessThan(0.4);
  });

  it('computes WCAG contrast', () => {
    expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrast('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2);
    expect(contrast('#FFFFFF', '#777777')).toBe(contrast('#777777', '#FFFFFF'));
  });

  it('writes CSS oklch()', () => {
    expect(cssOklch(hexToOklch('#FF0000'))).toBe('oklch(62.8% 0.258 29.2)');
    expect(cssOklch(hexToOklch('#808080'))).toBe('oklch(60% 0.000 0)');
  });
});
