import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type ReactElement } from 'react';
import { buildPalette, type Mode, type Palette, type Seed, type Swatch } from './color/palette';
import { decodeShare, encodeShare, toAgentPrompt, toCss, toJson, toTailwind } from './color/export';
import { cssOklch, ratioLabel } from './color/space';
import type { Role } from './color/palette';
import { streamPalette, warm } from './client';
import { PalettePreview } from './ui/palette-preview';
import { Arrow, Check, Copy, Moon, Send, Sun } from './ui/icons';

/** A real model answer for "a hot sauce brand from Oaxaca", kept as the page's opening palette. */
const DEFAULT_PROMPT = 'a hot sauce brand from Oaxaca';
const DEFAULT_SEED: Seed = {
  name: 'Brasa Campo',
  mood: 'Sun-dried clay and smoked chiles under a market noon, heat held in earthenware.',
  colors: [
    { role: 'ground', name: 'Adobe', hex: '#E8D5B7' },
    { role: 'ink', name: 'Mole', hex: '#3B2416' },
    { role: 'accent', name: 'Chile', hex: '#C42A10' },
    { role: 'support', name: 'Maize', hex: '#D9A441' },
    { role: 'support', name: 'Verde', hex: '#5C7A3E' },
  ],
};

const EXAMPLES = [
  'a calm meditation app for night shift nurses',
  'a field recorder for wildlife sound',
  'a fintech for freelance illustrators',
  'a natural wine bar in Lisbon',
];

type Live = { colors: { role: Role; name: string; hex: string }[]; name?: string; mood?: string };
type Stats = { first: number; full: number; cached: boolean; tokens?: { in: number; out: number } };
type Tab = 'prompt' | 'css' | 'tailwind' | 'json' | 'contrast';

declare global {
  interface Window {
    __palette?: { runs: Stats[]; submit: (q: string) => void; setMode: (m: Mode) => void };
  }
}

function initial(): { seed: Seed; prompt: string } {
  const m = /[#&]p=([A-Za-z0-9_-]+)/.exec(window.location.hash);
  const shared = m?.[1] ? decodeShare(m[1]) : null;
  return shared ?? { seed: DEFAULT_SEED, prompt: DEFAULT_PROMPT };
}

async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
}

/** Run after the next paint; falls back to a timer when frames are paused (background tabs). */
function afterPaint(cb: () => void): void {
  let done = false;
  const once = (): void => {
    if (done) return;
    done = true;
    cb();
  };
  requestAnimationFrame(() => setTimeout(once, 0));
  setTimeout(once, 120);
}

/** Which strip slot a streamed colour lands in: ground, support, support, accent, ink. */
function slotOf(colors: Live['colors'], i: number): number {
  const c = colors[i];
  if (!c) return -1;
  if (c.role === 'ground') return 0;
  if (c.role === 'accent') return 3;
  if (c.role === 'ink') return 4;
  return colors.slice(0, i).filter((x) => x.role === 'support').length === 0 ? 1 : 2;
}

export function App(): ReactElement {
  const start = useMemo(initial, []);
  const [seed, setSeed] = useState<Seed>(start.seed);
  const [prompt, setPrompt] = useState(start.prompt);
  const [draft, setDraft] = useState(start.prompt);
  const [live, setLive] = useState<Live | null>(null);
  const [mode, setMode] = useState<Mode>(() =>
    window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
  );
  const [error, setError] = useState('');
  const [variant, setVariant] = useState(0);
  const [stats, setStats] = useState<Stats | null>(null);
  const [tab, setTab] = useState<Tab>('prompt');
  const [copied, setCopied] = useState<string>('');
  const abort = useRef<AbortController | null>(null);

  const palette = useMemo(() => buildPalette(seed), [seed]);
  const livePalette = useMemo(
    () => (live ? buildPalette({ name: live.name ?? '', mood: live.mood ?? '', colors: live.colors }) : null),
    [live],
  );
  const arrived = useMemo(() => {
    const a = [false, false, false, false, false];
    if (!live) return a.map(() => true);
    live.colors.forEach((_, i) => {
      const s = slotOf(live.colors, i);
      if (s >= 0) a[s] = true;
    });
    return a;
  }, [live]);

  const shown = livePalette ?? palette;
  const shareUrl = `${window.location.origin}${window.location.pathname}#p=${encodeShare(seed, prompt)}`;

  useEffect(warm, []);

  useEffect(() => {
    document.documentElement.dataset.theme = mode;
  }, [mode]);

  useEffect(() => {
    if (!live) window.history.replaceState(null, '', `#p=${encodeShare(seed, prompt)}`);
  }, [seed, prompt, live]);

  const run = useCallback(async (q: string, v: number) => {
    const query = q.trim();
    if (query.length < 3) {
      setError('Say a few words about what you are making.');
      return;
    }
    abort.current?.abort();
    const ac = new AbortController();
    abort.current = ac;
    setError('');
    setStats(null);
    setLive({ colors: [] });
    const t0 = performance.now();
    let first = 0;
    try {
      await streamPalette(
        query,
        v,
        (e) => {
          if (ac.signal.aborted) return;
          if (e.t === 'meta') setLive((l) => (l ? { ...l, ...(e.name ? { name: e.name } : {}), ...(e.mood ? { mood: e.mood } : {}) } : l));
          else if (e.t === 'color') {
            setLive((l) => (l ? { ...l, colors: [...l.colors, { role: e.role, name: e.name, hex: e.hex }] } : l));
            if (!first) {
              // Time to first colour on screen: after the next paint.
              afterPaint(() => (first = first || performance.now() - t0));
            }
          } else if (e.t === 'done') {
            setSeed(e.seed);
            setPrompt(query);
            setLive(null);
            afterPaint(() => {
              const s: Stats = { first: first || performance.now() - t0, full: performance.now() - t0, cached: e.cached, ...(e.usage ? { tokens: e.usage } : {}) };
              setStats(s);
              (window.__palette ??= { runs: [], submit: () => {}, setMode: () => {} }).runs.push(s);
            });
          } else if (e.t === 'error') {
            setError(e.message);
            setLive(null);
          }
        },
        ac.signal,
      );
    } catch {
      if (!ac.signal.aborted) {
        setError('Could not reach the model. Try again.');
        setLive(null);
      }
    }
  }, []);

  const submit = (e?: FormEvent): void => {
    e?.preventDefault();
    setVariant(0);
    void run(draft, 0);
  };

  useEffect(() => {
    window.__palette = { ...(window.__palette ?? { runs: [] }), submit: (q: string) => { setDraft(q); setVariant(0); void run(q, 0); }, setMode };
  }, [run]);

  const doCopy = async (what: string, text: string): Promise<void> => {
    await copyText(text);
    setCopied(what);
    window.setTimeout(() => setCopied((c) => (c === what ? '' : c)), 2400);
  };

  const exportText: Record<Exclude<Tab, 'contrast'>, string> = {
    prompt: toAgentPrompt(palette, shareUrl),
    css: toCss(palette),
    tailwind: toTailwind(palette),
    json: toJson(palette),
  };

  const streaming = live !== null;
  const passing = palette.pairs.filter((p) => p.ratio >= p.min).length;

  return (
    <div className="page" style={{ '--pp-display': 'var(--display)' } as CSSProperties}>
      <header className="bar">
        <a className="brand" href="/" aria-label="Palette, home">
          <Mark swatches={palette.swatches} />
          <span>palette</span>
        </a>
        <a className="quiet" href="https://github.com/jawadjalal/palette">
          source
        </a>
      </header>

      <main>
        <form className="ask" onSubmit={submit}>
          <label htmlFor="q" className="sr">
            What are you making?
          </label>
          <input
            id="q"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onFocus={warm}
            placeholder="What are you making?"
            autoComplete="off"
            spellCheck={false}
            maxLength={200}
          />
          <button className="ink-btn" type="submit" disabled={streaming}>
            {streaming ? 'mixing' : 'make'}
            <Arrow size={16} />
          </button>
        </form>
        <div className="examples">
          {EXAMPLES.map((x) => (
            <button key={x} type="button" className="quiet" onClick={() => { setDraft(x); setVariant(0); void run(x, 0); }}>
              {x}
            </button>
          ))}
        </div>

        <Strip swatches={shown.swatches} previous={palette.swatches} arrived={arrived} settled={!streaming} onCopy={(s) => void doCopy(s.id, s.hex)} copied={copied} />

        <section className="meta" aria-live="polite">
          <div className="title">
            <h1>{streaming ? live?.name || ' ' : palette.name}</h1>
            <p>{streaming ? live?.mood || ' ' : palette.mood}</p>
            <p className="stats">
              {error ? (
                <span className="err">{error}</span>
              ) : stats ? (
                <>
                  first colour {(stats.first / 1000).toFixed(2)} s · full palette {(stats.full / 1000).toFixed(2)} s
                  {stats.cached ? ' · cached' : stats.tokens ? ` · ${stats.tokens.in + stats.tokens.out} tokens` : ''} · {passing}/{palette.pairs.length} pairs pass
                </>
              ) : (
                <>
                  “{prompt}” · {passing}/{palette.pairs.length} pairs pass
                </>
              )}
            </p>
          </div>
          <div className="actions">
            <button className="ink-btn send" type="button" disabled={streaming} onClick={() => void doCopy('agent', exportText.prompt)}>
              {copied === 'agent' ? <Check size={16} /> : <Send size={16} />}
              {copied === 'agent' ? 'copied, paste it to your agent' : 'send to your agent'}
            </button>
            <div className="row">
              <button className="quiet" type="button" disabled={streaming} onClick={() => { const v = variant + 1; setVariant(v); void run(prompt, v); }}>
                another
              </button>
              <button className="quiet" type="button" onClick={() => void doCopy('link', shareUrl)}>
                {copied === 'link' ? 'link copied' : 'copy link'}
              </button>
            </div>
          </div>
        </section>

        <section className="applied">
          <div className="applied-head">
            <h2>On a screen and a poster</h2>
            <ModeSwitch mode={mode} setMode={setMode} />
          </div>
          <PalettePreview
            theme={palette.themes[mode]}
            name={palette.name}
            mood={palette.mood}
            shares={[palette.swatches[0]!.share, palette.swatches[1]!.share, palette.swatches[2]!.share, palette.swatches[3]!.share, palette.swatches[4]!.share]}
          />
        </section>

        <section className="export">
          <div className="tabs">
            <div className="tablist" role="tablist" aria-label="Export">
              {(
                [
                  ['prompt', 'agent prompt'],
                  ['css', 'css'],
                  ['tailwind', 'tailwind v4'],
                  ['json', 'json tokens'],
                  ['contrast', `contrast ${passing}/${palette.pairs.length}`],
                ] as [Tab, string][]
              ).map(([id, label]) => (
                <button
                  key={id}
                  id={`tab-${id}`}
                  role="tab"
                  aria-selected={tab === id}
                  aria-controls="export-panel"
                  tabIndex={tab === id ? 0 : -1}
                  className="tab"
                  type="button"
                  onClick={() => setTab(id)}
                >
                  {label}
                </button>
              ))}
            </div>
            <span className="grow" />
            {tab !== 'contrast' && (
              <button className="quiet copy" type="button" onClick={() => void doCopy(tab, exportText[tab])}>
                {copied === tab ? <Check size={15} /> : <Copy size={15} />}
                {copied === tab ? 'copied' : 'copy'}
              </button>
            )}
          </div>
          <div id="export-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
            {tab === 'contrast' ? <Contrast palette={palette} /> : <pre className="code" tabIndex={0}>{exportText[tab]}</pre>}
          </div>
        </section>
      </main>

      <footer className="foot">
        <span>
          One small model call picks the colours. Everything else is code: OKLCH ramps, contrast fixed to WCAG 4.5:1, light and dark.
        </span>
        <span>
          MIT · <a href="https://github.com/jawadjalal/palette">github.com/jawadjalal/palette</a>
        </span>
      </footer>
    </div>
  );
}

function Mark({ swatches }: { swatches: Swatch[] }): ReactElement {
  return (
    <span className="mark" aria-hidden>
      {swatches.map((s) => (
        <i key={s.id} style={{ flexGrow: s.share, background: s.hex }} />
      ))}
    </span>
  );
}

function Strip({
  swatches,
  previous,
  arrived,
  settled,
  onCopy,
  copied,
}: {
  swatches: Swatch[];
  /** The palette on screen before this one: a slot keeps its old colour while it drains. */
  previous: Swatch[];
  arrived: boolean[];
  settled: boolean;
  onCopy: (s: Swatch) => void;
  copied: string;
}): ReactElement {
  return (
    <section className="strip" data-settled={settled} aria-label="Palette">
      {swatches.map((s, i) => {
        const on = arrived[i] ?? true;
        const fill = on ? s.hex : (previous[i]?.hex ?? s.hex);
        const [l, c, h] = cssOklch(s.oklch).replace(/^oklch\(|\)$/g, '').split(' ');
        return (
          <button
            key={s.id}
            type="button"
            className="col"
            data-on={on}
            style={{ '--c': fill, '--on': s.on, flexGrow: settled ? s.share : 20, transitionDelay: settled ? `${i * 40}ms` : '0ms' } as CSSProperties}
            onClick={() => onCopy(s)}
            aria-label={`${s.index}, ${s.name}, ${s.role}, ${s.hex}. Copy hex.`}
          >
            <span className="fill" />
            <span className="num">{s.index}</span>
            <span className="name">{on ? s.name : ''}</span>
            <span className="specs">
              <span>{copied === s.id ? 'copied' : `${s.role} ${s.share}%`}</span>
              <span>HEX {s.hex}</span>
              <span>
                OKLCH {l} {c} {h}
              </span>
              <span>RGB {s.rgb.join(', ')}</span>
            </span>
          </button>
        );
      })}
    </section>
  );
}

function ModeSwitch({ mode, setMode }: { mode: Mode; setMode: (m: Mode) => void }): ReactElement {
  return (
    <div className="seg" role="radiogroup" aria-label="Light or dark">
      {(['light', 'dark'] as const).map((m) => (
        <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => setMode(m)}>
          {m === 'light' ? <Sun size={15} /> : <Moon size={15} />}
          {m}
        </button>
      ))}
    </div>
  );
}

function Contrast({ palette }: { palette: Palette }): ReactElement {
  const rows = palette.pairs;
  return (
    <div className="contrast">
      {rows.map((p, i) => (
        <div className="pair" key={i}>
          <span className="chip" style={{ background: p.bgHex, color: p.fgHex }}>
            Aa
          </span>
          <span className="pair-name">
            {p.fg} on {p.bg}
          </span>
          <span className="pair-mode">{p.mode}</span>
          <span className="pair-ratio">{ratioLabel(p.ratio)}:1</span>
          <span className="pair-ok" data-ok={p.ratio >= p.min}>
            {p.ratio >= p.min ? <Check size={15} /> : '×'} {p.min}
          </span>
        </div>
      ))}
    </div>
  );
}

