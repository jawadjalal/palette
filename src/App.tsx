import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type ReactElement } from 'react';
import type { Mode, Palette } from './color/palette';
import { buildBrand, type BrandSeed } from './color/ramp';
import { decodeShare } from './color/export';
import { caption as makeCaption, decodeBrand, encodeBrand, toBrandAgentPrompt, toBrandCss, toBrandTailwind, toBrandTokens } from './color/brand-export';
import { ratioLabel } from './color/space';
import { streamPalette, warm } from './client';
import { PalettePreview } from './ui/palette-preview';
import { Staircase } from './ui/staircase';
import { FORMATS, tilesFor, type FormatId } from './ui/tiles';
import { XPreview } from './ui/x-preview';
import { Arrow, Check, Copy, Moon, Send, Sun } from './ui/icons';
import { photoColors } from './photo';

/** A real model answer for "a night ferry line across the Baltic", kept as the opening palette. */
const DEFAULT_PROMPT = 'a night ferry line across the Baltic';
const DEFAULT_SEED: BrandSeed = {
  name: 'Night Crossing',
  mood: 'Cold sea air, diesel warmth, and sodium lamps smeared across wet steel at 3am.',
  colors: [
    { name: 'Salt', hex: '#F1EFE8' },
    { name: 'Fog', hex: '#D3D8D6' },
    { name: 'Hull', hex: '#8C9A9C' },
    { name: 'Brine', hex: '#3E6B72' },
    { name: 'Beacon', hex: '#E8A33D' },
    { name: 'Amber', hex: '#B96A2E' },
    { name: 'Pine', hex: '#4F6B57' },
    { name: 'Deep', hex: '#22333A' },
    { name: 'Night', hex: '#121A1F' },
  ],
};

const EXAMPLES = ['a ceramics studio in Kyoto', 'linear.app', 'a field recorder for wildlife sound', 'a natural wine bar in Lisbon'];

type Live = { colors: { name: string; hex: string }[]; name?: string; mood?: string };
type Stats = { first: number; full: number; cached: boolean; tokens?: { in: number; out: number }; source?: string };
type Tab = 'prompt' | 'css' | 'tailwind' | 'json' | 'contrast';

declare global {
  interface Window {
    __palette?: {
      runs: Stats[];
      submit: (q: string) => void;
      setMode: (m: Mode) => void;
      setFormat: (f: FormatId) => void;
      fold: (folded: boolean) => void;
    };
  }
}

function initial(): { seed: BrandSeed; prompt: string } {
  const b = /[#&]b=([A-Za-z0-9_-]+)/.exec(window.location.hash);
  const brand = b?.[1] ? decodeBrand(b[1]) : null;
  if (brand) return brand;
  // v1 links (five roles) still open: their colours become a named set.
  const p = /[#&]p=([A-Za-z0-9_-]+)/.exec(window.location.hash);
  const old = p?.[1] ? decodeShare(p[1]) : null;
  if (old) return { seed: { name: old.seed.name, mood: old.seed.mood, colors: old.seed.colors.map((c) => ({ name: c.name, hex: c.hex })) }, prompt: old.prompt };
  return { seed: DEFAULT_SEED, prompt: DEFAULT_PROMPT };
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

const slugify = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'palette';

export function App(): ReactElement {
  const start = useMemo(initial, []);
  const [seed, setSeed] = useState<BrandSeed>(start.seed);
  const [prompt, setPrompt] = useState(start.prompt);
  const [draft, setDraft] = useState(start.prompt);
  const [live, setLive] = useState<Live | null>(null);
  const [unfolded, setUnfolded] = useState(false);
  const [mode, setMode] = useState<Mode>(() => (window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  const [error, setError] = useState('');
  const [variant, setVariant] = useState(0);
  const [stats, setStats] = useState<Stats | null>(null);
  const [tab, setTab] = useState<Tab>('prompt');
  const [copied, setCopied] = useState('');
  const [photo, setPhoto] = useState<{ colors: string[]; url: string } | null>(null);
  const [format, setFormat] = useState<FormatId>('strips');
  const [caption, setCaption] = useState('');
  const [exporting, setExporting] = useState<number | null>(null);
  const abort = useRef<AbortController | null>(null);
  const stage = useRef<HTMLDivElement | null>(null);
  const fileInput = useRef<HTMLInputElement | null>(null);

  const brand = useMemo(() => buildBrand(seed), [seed]);
  const liveBrand = useMemo(() => (live && live.colors.length ? buildBrand({ name: live.name ?? '', mood: live.mood ?? '', colors: live.colors }) : null), [live]);
  // While a new palette streams in, the old one folds and each arriving colour takes over a column.
  const shown = useMemo(() => {
    if (!live) return brand;
    const fresh = liveBrand?.ramps ?? [];
    return { ...brand, ramps: [...fresh, ...brand.ramps.slice(fresh.length)] };
  }, [live, liveBrand, brand]);
  const streaming = live !== null;

  const share = encodeBrand(seed, prompt);
  const shareUrl = `${window.location.origin}${window.location.pathname}#b=${share}`;
  const fmt = FORMATS[format];
  const tiles = useMemo(() => tilesFor(brand, format), [brand, format]);

  useEffect(warm, []);
  // The opening palette unfolds from an even grid into the staircase.
  useEffect(() => {
    const t = window.setTimeout(() => setUnfolded(true), 450);
    return () => window.clearTimeout(t);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = mode;
  }, [mode]);
  useEffect(() => {
    if (!live) window.history.replaceState(null, '', `#b=${share}`);
  }, [share, live]);
  useEffect(() => setCaption(makeCaption(brand, format)), [brand, format]);

  const run = useCallback(async (q: string, v: number, colors: string[] = []) => {
    const query = q.trim();
    if (query.length < 2 && !colors.length) {
      setError('Type a brand, a URL, or what you are making.');
      return;
    }
    abort.current?.abort();
    const ac = new AbortController();
    abort.current = ac;
    setError('');
    setStats(null);
    setUnfolded(false);
    setLive({ colors: [] });
    const t0 = performance.now();
    let first = 0;
    let source = '';
    try {
      await streamPalette(
        query,
        v,
        (e) => {
          if (ac.signal.aborted) return;
          if (e.t === 'source') source = `read ${e.title}`;
          else if (e.t === 'meta') setLive((l) => (l ? { ...l, ...(e.name ? { name: e.name } : {}), ...(e.mood ? { mood: e.mood } : {}) } : l));
          else if (e.t === 'color') {
            setLive((l) => (l ? { ...l, colors: [...l.colors, { name: e.name, hex: e.hex }] } : l));
            if (!first) afterPaint(() => (first = first || performance.now() - t0));
          } else if (e.t === 'done') {
            setSeed(e.seed);
            setPrompt(query);
            setLive(null);
            afterPaint(() => {
              setUnfolded(true);
              const s: Stats = { first: first || performance.now() - t0, full: performance.now() - t0, cached: e.cached, ...(e.usage ? { tokens: e.usage } : {}), ...(source ? { source } : {}) };
              setStats(s);
              window.__palette?.runs.push(s);
            });
          } else if (e.t === 'error') {
            setError(e.message);
            setLive(null);
            setUnfolded(true);
          }
        },
        ac.signal,
        colors,
      );
    } catch {
      if (!ac.signal.aborted) {
        setError('Could not reach the model. Try again.');
        setLive(null);
        setUnfolded(true);
      }
    }
  }, []);

  const submit = (e?: FormEvent): void => {
    e?.preventDefault();
    setVariant(0);
    void run(draft, 0, photo?.colors ?? []);
  };

  useEffect(() => {
    window.__palette = {
      runs: window.__palette?.runs ?? [],
      submit: (q: string) => {
        setDraft(q);
        setPhoto(null);
        setVariant(0);
        void run(q, 0);
      },
      setMode,
      setFormat,
      fold: (folded: boolean) => setUnfolded(!folded),
    };
  }, [run]);

  const onPhoto = async (e: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const p = await photoColors(file);
      setPhoto(p);
      const q = draft.trim() && draft !== prompt ? draft : 'a brand built from this photo';
      setDraft(q);
      setVariant(0);
      void run(q, 0, p.colors);
    } catch {
      setError('Could not read that image.');
    }
  };

  const doCopy = async (what: string, text: string): Promise<void> => {
    await copyText(text);
    setCopied(what);
    window.setTimeout(() => setCopied((c) => (c === what ? '' : c)), 2400);
  };

  const exportZip = async (): Promise<void> => {
    setExporting(0);
    // Let the full-size stage render, then capture each tile.
    await new Promise<void>((r) => afterPaint(r));
    await new Promise<void>((r) => afterPaint(r));
    try {
      const { zipTiles, download } = await import('./export-zip');
      const nodes = [...(stage.current?.querySelectorAll<HTMLElement>(':scope > .tile') ?? [])];
      const blob = await zipTiles(nodes, fmt.w, fmt.h, caption, `${slugify(brand.name)}-${format}`, (n) => setExporting(n));
      download(blob, `${slugify(brand.name)}-${format}.zip`);
    } catch {
      setError('Could not make the images. Try again.');
    } finally {
      setExporting(null);
    }
  };

  const palette = brand.palette;
  const exportText: Record<Exclude<Tab, 'contrast'>, string> = {
    prompt: toBrandAgentPrompt(brand, shareUrl),
    css: toBrandCss(brand),
    tailwind: toBrandTailwind(brand),
    json: JSON.stringify(toBrandTokens(brand), null, 2),
  };
  const passing = palette.pairs.filter((p) => p.ratio >= p.min).length;
  const title = streaming ? live?.name || '' : brand.name;
  const mood = streaming ? live?.mood || '' : brand.mood;

  return (
    <div className="page">
      <header className="bar">
        <a className="brand" href="/" aria-label="Palette, home">
          <span className="mark" aria-hidden>
            {brand.ramps.map((r) => (
              <i key={r.hex} style={{ background: r.hex }} />
            ))}
          </span>
          <span>palette</span>
        </a>
        <nav className="bar-r">
          <button className="quiet" type="button" onClick={() => setMode(mode === 'light' ? 'dark' : 'light')} aria-label={`Switch to ${mode === 'light' ? 'dark' : 'light'}`}>
            {mode === 'light' ? <Moon size={15} /> : <Sun size={15} />}
          </button>
          <a className="quiet" href="https://github.com/jawadjalal/palette">
            source
          </a>
        </nav>
      </header>

      <main>
        <form className="ask" onSubmit={submit}>
          <label htmlFor="q" className="sr">
            A brand, a URL, or what you are making
          </label>
          {photo && <img className="ask-photo" src={photo.url} alt="Your photo" />}
          <input
            id="q"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onFocus={warm}
            placeholder="A brand, a URL, or what you're making"
            autoComplete="off"
            spellCheck={false}
            maxLength={300}
          />
          <button className="quiet" type="button" onClick={() => fileInput.current?.click()}>
            {photo ? 'other photo' : 'photo'}
          </button>
          <input ref={fileInput} className="sr" type="file" accept="image/*" tabIndex={-1} aria-label="Use a photo" onChange={(e) => void onPhoto(e)} />
          <button className="ink-btn" type="submit" disabled={streaming}>
            {streaming ? 'mixing' : 'make'}
            <Arrow size={16} />
          </button>
        </form>
        <div className="examples">
          {EXAMPLES.map((x) => (
            <button
              key={x}
              type="button"
              className="quiet"
              onClick={() => {
                setDraft(x);
                setPhoto(null);
                setVariant(0);
                void run(x, 0);
              }}
            >
              {x}
            </button>
          ))}
        </div>

        <div className="stair-wrap">
          <Staircase ramps={shown.ramps} unfolded={unfolded && !streaming} onCopy={(hex, id) => void doCopy(id, hex)} copied={copied} label={`${title || 'Palette'} colours`} />
        </div>

        <section className="meta" aria-live="polite">
          <div className="title">
            <h1>{title || ' '}</h1>
            <p>{mood || ' '}</p>
            <p className="stats">
              {error ? (
                <span className="err">{error}</span>
              ) : stats ? (
                <>
                  {stats.source ? `${stats.source} · ` : ''}first colour {(stats.first / 1000).toFixed(2)} s · all {brand.ramps.length} colours {(stats.full / 1000).toFixed(2)} s
                  {stats.cached ? ' · cached' : stats.tokens ? ` · ${stats.tokens.in + stats.tokens.out} tokens` : ''}
                </>
              ) : streaming ? (
                <>{live?.colors.length ?? 0} colours so far</>
              ) : (
                <>
                  “{prompt}” · {brand.ramps.length} colours, {brand.ramps.length * 10} steps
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
              <button
                className="quiet"
                type="button"
                disabled={streaming}
                onClick={() => {
                  const v = variant + 1;
                  setVariant(v);
                  void run(prompt, v, photo?.colors ?? []);
                }}
              >
                another
              </button>
              <button className="quiet" type="button" onClick={() => void doCopy('link', shareUrl)}>
                {copied === 'link' ? 'link copied' : 'copy link'}
              </button>
            </div>
          </div>
        </section>

        <section className="post" aria-labelledby="post-h">
          <div className="post-side">
            <h2 id="post-h">Post it</h2>
            <p className="note">X shows up to 20 images in one row. Every image here shares one shape, so the row reads as one piece.</p>
            <div className="formats" role="radiogroup" aria-label="Format">
              {(Object.keys(FORMATS) as FormatId[]).map((f) => (
                <button key={f} type="button" role="radio" aria-checked={format === f} className="fmt" onClick={() => setFormat(f)}>
                  <span>{FORMATS[f].label}</span>
                  <span>{FORMATS[f].about}</span>
                </button>
              ))}
            </div>
            <label className="cap-label" htmlFor="caption">
              Caption
            </label>
            <textarea id="caption" className="caption" value={caption} onChange={(e) => setCaption(e.target.value)} rows={7} spellCheck />
            <div className="post-actions">
              <button className="ink-btn" type="button" disabled={exporting !== null || streaming} onClick={() => void exportZip()}>
                {exporting !== null ? `making ${exporting}/${tiles.length}` : `download ${tiles.length} images`}
              </button>
              <button className="quiet" type="button" onClick={() => void doCopy('caption', caption)}>
                {copied === 'caption' ? 'caption copied' : 'copy caption'}
              </button>
            </div>
            <p className="note">
              {fmt.w} × {fmt.h} px each, PNG, with the caption in the zip. Nothing is posted for you.
            </p>
            <p className="note">
              Format after <a href="https://x.com/designbyaron">@designbyaron</a>’s Arklink palette.
            </p>
          </div>
          <div className="post-preview">
            <XPreview tiles={tiles} w={fmt.w} h={fmt.h} caption={caption} author={brand.name} />
          </div>
        </section>

        <section className="applied">
          <div className="applied-head">
            <h2>On a screen and a poster</h2>
            <ModeSwitch mode={mode} setMode={setMode} />
          </div>
          <PalettePreview
            theme={palette.themes[mode]}
            name={brand.name}
            mood={brand.mood}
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
                <button key={id} id={`tab-${id}`} role="tab" aria-selected={tab === id} aria-controls="export-panel" tabIndex={tab === id ? 0 : -1} className="tab" type="button" onClick={() => setTab(id)}>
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
        <span>One small model call names the colours. Everything else is code: OKLCH ramps, contrast checked to WCAG, light and dark.</span>
        <span>
          MIT · <a href="https://github.com/jawadjalal/palette">github.com/jawadjalal/palette</a>
        </span>
      </footer>

      {exporting !== null && (
        <div className="stage" ref={stage} aria-hidden>
          {tiles.map((t) => (
            <Fragment key={t.key}>{t.el}</Fragment>
          ))}
        </div>
      )}
    </div>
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
  return (
    <div className="contrast">
      {palette.pairs.map((p, i) => (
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
