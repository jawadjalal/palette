// Injected into every frame before any page script (Playwright addInitScript).
// Replaces time with a virtual clock the recorder steps once per video frame, pauses every CSS
// animation so it can be seeked to the virtual time, and replays a recorded /api/palette run
// (the real events, at their real arrival times) instead of calling the model again.
(run) => {
  const realSetTimeout = window.setTimeout.bind(window);
  window.__realSetTimeout = realSetTimeout;
  let now = 0;
  let nextId = 1;
  const timers = new Map();
  let rafs = [];
  const T0 = Date.parse('2026-11-29T15:00:00Z');

  performance.now = () => now;
  Date.now = () => T0 + now;
  window.setTimeout = (fn, ms = 0, ...a) => {
    const id = nextId++;
    timers.set(id, { at: now + Math.max(0, Number(ms) || 0), fn: () => (typeof fn === 'function' ? fn(...a) : undefined) });
    return id;
  };
  window.clearTimeout = (id) => void timers.delete(id);
  window.setInterval = (fn, ms = 0, ...a) => {
    const id = nextId++;
    const every = Math.max(1, Number(ms) || 1);
    timers.set(id, { at: now + every, every, fn: () => fn(...a) });
    return id;
  };
  window.clearInterval = window.clearTimeout;
  window.requestAnimationFrame = (fn) => {
    rafs.push(fn);
    return rafs.length;
  };
  window.cancelAnimationFrame = () => {};

  const started = new WeakMap();
  window.__vclock = {
    get now() {
      return now;
    },
    advance(to) {
      for (;;) {
        let next = null;
        let nid = 0;
        for (const [id, t] of timers) if (t.at <= to && (!next || t.at < next.at)) { next = t; nid = id; }
        if (!next) break;
        now = Math.max(now, next.at);
        if (next.every) next.at += next.every;
        else timers.delete(nid);
        try { next.fn(); } catch (e) { console.error(e); }
      }
      now = to;
      const due = rafs;
      rafs = [];
      for (const fn of due) { try { fn(now); } catch (e) { console.error(e); } }
    },
    stepAnimations() {
      for (const a of document.getAnimations()) {
        if (!started.has(a)) { started.set(a, now); a.pause(); }
        a.currentTime = Math.max(0, now - started.get(a));
      }
    },
  };

  // Replay the recorded model run.
  const realFetch = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const url = typeof input === 'string' ? input : input.url;
    if (url.includes('/api/palette?warm')) return Promise.resolve(new Response(null, { status: 204 }));
    if (url.includes('/api/palette?') && run) {
      const enc = new TextEncoder();
      const body = new ReadableStream({
        start(controller) {
          let left = run.lines.length;
          for (const { at, line } of run.lines) {
            window.setTimeout(() => {
              controller.enqueue(enc.encode(line + '\n'));
              if (--left === 0) controller.close();
            }, at);
          }
        },
      });
      return Promise.resolve(new Response(body, { headers: { 'content-type': 'application/x-ndjson' } }));
    }
    return realFetch(input, init);
  };
};
