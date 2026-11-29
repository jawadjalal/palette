/** A token bucket per IP: 8 palettes a minute, bursts of 8. Per instance (Fluid compute reuses them). */
export const RATE = { perMinute: 8, burst: 8 };

const buckets = new Map<string, { tokens: number; at: number }>();

export function allow(ip: string, now = Date.now()): boolean {
  const b = buckets.get(ip) ?? { tokens: RATE.burst, at: now };
  b.tokens = Math.min(RATE.burst, b.tokens + ((now - b.at) / 60000) * RATE.perMinute);
  b.at = now;
  const ok = b.tokens >= 1;
  if (ok) b.tokens -= 1;
  buckets.delete(ip);
  buckets.set(ip, b);
  if (buckets.size > 5000) buckets.delete(buckets.keys().next().value as string);
  return ok;
}

export function resetRate(): void {
  buckets.clear();
}
