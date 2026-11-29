/**
 * GET /api/palette?q=<what you're making>&v=<variant>
 * Streams NDJSON: meta, five colours as the model writes them, then `done` with the seed.
 * One small Morph call per new prompt; repeats come from the in-memory cache or the CDN.
 */
import { LineParser, MODEL, SYSTEM_PROMPT, type ModelEvent, type WireEvent, normalizePrompt, seedFromEvents } from '../src/model/protocol.js';
import { normalizeSeed } from '../src/color/palette.js';
import { allow } from '../src/server/rate.js';

export const config = { maxDuration: 20 };

const MORPH_URL = 'https://api.morphllm.com/v1/chat/completions';
// Per-instance cache. Fluid compute reuses instances, so this catches repeats; the CDN
// (s-maxage below) catches repeats across instances.
const cache = new Map<string, WireEvent[]>();
let warmedAt = 0;

function remember(key: string, events: WireEvent[]): void {
  cache.set(key, events);
  if (cache.size > 1000) cache.delete(cache.keys().next().value as string);
}

const enc = new TextEncoder();
const line = (e: WireEvent): Uint8Array => enc.encode(`${JSON.stringify(e)}\n`);

const HEADERS = { 'content-type': 'application/x-ndjson; charset=utf-8', 'x-content-type-options': 'nosniff' };
const CACHE_OK = { 'cache-control': 'public, max-age=3600, s-maxage=31536000, stale-while-revalidate=86400' };

function json(status: number, e: WireEvent, extra: Record<string, string> = {}): Response {
  return new Response(`${JSON.stringify(e)}\n`, { status, headers: { ...HEADERS, 'cache-control': 'no-store', ...extra } });
}

export async function GET(request: Request): Promise<Response> {
  const t0 = Date.now();
  const url = new URL(request.url);
  if (url.searchParams.has('warm')) {
    // Wake this instance and open the TLS connection to Morph before the user presses enter.
    // fetch keeps the socket in its pool, so the real call skips DNS, TCP and TLS (~100 ms).
    if (Date.now() - warmedAt > 30_000) {
      warmedAt = Date.now();
      await fetch('https://api.morphllm.com/v1/models', { method: 'HEAD', signal: AbortSignal.timeout(2000) }).catch(() => undefined);
    }
    return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
  }
  const q = (url.searchParams.get('q') ?? '').slice(0, 200);
  const v = Math.max(0, Math.min(99, Number(url.searchParams.get('v') ?? '0') || 0));
  const norm = normalizePrompt(q);
  if (norm.length < 3) return json(400, { t: 'error', message: 'Say a few words about what you are making.' });

  const key = `${norm}|${v}`;
  const hit = cache.get(key);
  if (hit) {
    const body = hit.map((e) => (e.t === 'done' ? { ...e, cached: true, ms: Date.now() - t0 } : e));
    return new Response(body.map((e) => JSON.stringify(e)).join('\n') + '\n', { headers: { ...HEADERS, ...CACHE_OK, 'x-palette-cache': 'hit' } });
  }

  const ip = (request.headers.get('x-real-ip') ?? request.headers.get('x-forwarded-for') ?? 'local').split(',')[0]!.trim();
  if (!allow(ip)) return json(429, { t: 'error', message: 'That is a lot of palettes. Try again in a minute.' }, { 'retry-after': '20' });

  const apiKey = process.env.MORPH_API_KEY;
  if (!apiKey) return json(500, { t: 'error', message: 'The server has no model key.' });

  let upstream: Response;
  try {
    upstream = await fetch(MORPH_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: MODEL,
        stream: true,
        stream_options: { include_usage: true },
        // Reasoning off: first token in ~0.4 s instead of ~2.3 s, and ~90 output tokens instead of ~350.
        reasoning: { enabled: false },
        chat_template_kwargs: { thinking: false, enable_thinking: false },
        max_tokens: 220,
        temperature: v === 0 ? 0.8 : 1.0,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: v === 0 ? q : `${q}\n\n(Variation ${v}: take a different direction from the obvious one.)` },
        ],
      }),
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    return json(502, { t: 'error', message: 'The model did not answer. Try again.' });
  }
  if (!upstream.ok || !upstream.body) return json(502, { t: 'error', message: `The model said ${upstream.status}. Try again.` });

  const reader = upstream.body.getReader();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const events: WireEvent[] = [];
      const modelEvents: ModelEvent[] = [];
      const send = (e: WireEvent): void => {
        events.push(e);
        controller.enqueue(line(e));
      };
      const parser = new LineParser((e) => {
        modelEvents.push(e);
        if (e.t === 'meta') send({ t: 'meta', ...(e.name ? { name: e.name } : {}), ...(e.mood ? { mood: e.mood } : {}) });
        else if (e.role && e.hex) send({ t: 'color', role: e.role, name: e.name ?? '', hex: e.hex });
      });
      let usage: { in: number; out: number } | undefined;
      let first = 0;
      const dec = new TextDecoder();
      let sse = '';
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          sse += dec.decode(value, { stream: true });
          let i: number;
          while ((i = sse.indexOf('\n')) >= 0) {
            const raw = sse.slice(0, i).trim();
            sse = sse.slice(i + 1);
            if (!raw.startsWith('data:')) continue;
            const data = raw.slice(5).trim();
            if (data === '[DONE]') continue;
            try {
              const j = JSON.parse(data) as {
                choices?: { delta?: { content?: string } }[];
                usage?: { prompt_tokens: number; completion_tokens: number };
              };
              const delta = j.choices?.[0]?.delta?.content;
              if (delta) {
                if (!first) first = Date.now() - t0;
                parser.push(delta);
              }
              if (j.usage) usage = { in: j.usage.prompt_tokens, out: j.usage.completion_tokens };
            } catch {
              /* keep-alive or partial frame */
            }
          }
        }
        parser.end();
        const seed = normalizeSeed(seedFromEvents(modelEvents));
        const ms = Date.now() - t0;
        send({ t: 'done', seed, cached: false, ms, ...(usage ? { usage } : {}) });
        console.log(JSON.stringify({ palette: norm.slice(0, 60), v, ms, first, usage, colors: modelEvents.filter((e) => e.t === 'color').length }));
        if (modelEvents.filter((e) => e.t === 'color').length >= 5) remember(key, events);
      } catch {
        send({ t: 'error', message: 'The model stopped halfway. Try again.' });
      } finally {
        controller.close();
      }
    },
    cancel() {
      void reader.cancel();
    },
  });

  return new Response(stream, { headers: { ...HEADERS, ...CACHE_OK, 'x-palette-cache': 'miss' } });
}
