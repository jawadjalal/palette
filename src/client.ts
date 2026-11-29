/** Streams /api/palette and hands each event to the page as it lands. */
import type { WireEvent } from './model/protocol';

export async function streamPalette(q: string, v: number, on: (e: WireEvent) => void, signal?: AbortSignal, photo: string[] = []): Promise<void> {
  const c = photo.length ? `&c=${photo.map((h) => h.replace('#', '')).join(',')}` : '';
  const res = await fetch(`/api/palette?q=${encodeURIComponent(q)}${v ? `&v=${v}` : ''}${c}`, signal ? { signal } : {});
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

let lastWarm = 0;
/** Wake the function (and its Morph connection) ahead of the first palette. Cheap: no model call. */
export function warm(): void {
  if (Date.now() - lastWarm < 45_000) return;
  lastWarm = Date.now();
  void fetch('/api/palette?warm=1', { cache: 'no-store' }).catch(() => undefined);
}
