import { beforeEach, describe, expect, it } from 'vitest';
import { allow, RATE, resetRate } from '../src/server/rate';

describe('rate limit', () => {
  beforeEach(resetRate);
  it('allows a burst, then refuses, then refills over time', () => {
    const t = 1_000_000;
    for (let i = 0; i < RATE.burst; i++) expect(allow('1.1.1.1', t)).toBe(true);
    expect(allow('1.1.1.1', t)).toBe(false);
    expect(allow('2.2.2.2', t)).toBe(true);
    expect(allow('1.1.1.1', t + 60_000 / RATE.perMinute + 1)).toBe(true);
    expect(allow('1.1.1.1', t + 60_000 / RATE.perMinute + 2)).toBe(false);
  });
});
