/** Streams /api/palette and hands each event to the page as it lands. */
import type { WireEvent } from './model/protocol';

export async function streamPalette(q: string, v: number, on: (e: WireEvent) => void, signal?: AbortSignal): Promise<void> {
  const res = await fetch(`/api/palette?q=${encodeURIComponent(q)}${v ? `&v=${v}` : ''}`, signal ? { signal } : {});
  if (!res.body) throw new Error(`No response (${res.status})`);
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i: number;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (line) on(JSON.parse(line) as WireEvent);
    }
  }
  if (buf.trim()) on(JSON.parse(buf) as WireEvent);
}
