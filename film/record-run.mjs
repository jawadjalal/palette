// Records one real /api/palette run (events and their arrival times) for the film to replay.
// Usage: node film/record-run.mjs "<prompt>" > film/run.json
const q = process.argv[2];
const base = process.env.BASE ?? 'https://palette-for-agents.vercel.app';
await fetch(`${base}/api/palette?warm=1`);
const t0 = performance.now();
const res = await fetch(`${base}/api/palette?q=${encodeURIComponent(q)}`);
const lines = [];
let buf = '';
const dec = new TextDecoder();
for await (const c of res.body) {
  buf += dec.decode(c, { stream: true });
  let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i);
    buf = buf.slice(i + 1);
    if (line.trim()) lines.push({ at: Math.round(performance.now() - t0), line });
  }
}
process.stdout.write(JSON.stringify({ prompt: q, recorded: new Date().toISOString(), base, cache: res.headers.get('x-palette-cache'), lines }, null, 1));
