/**
 * PalettePreview: a palette applied to a small app screen and a poster, driven only by CSS
 * variables. Ships as the `palette-preview` shadcn registry item; it has no dependencies beyond
 * React 19 and works with any theme object that has the twelve palette tokens.
 */
import type { CSSProperties, ReactElement } from 'react';

export type PaletteTokens = Record<
  | 'ground'
  | 'surface'
  | 'ink'
  | 'ink-muted'
  | 'line'
  | 'accent'
  | 'accent-ink'
  | 'accent-text'
  | 'support'
  | 'support-ink'
  | 'support-2'
  | 'support-2-ink',
  string
>;

export interface PalettePreviewProps {
  theme: PaletteTokens;
  name: string;
  mood?: string;
  /** Shares of use for the proportion bar on the poster (ground, support, support-2, accent, ink). */
  shares?: [number, number, number, number, number];
  className?: string;
}

const CSS = `
.pp{display:grid;grid-template-columns:minmax(0,1.55fr) minmax(0,1fr);gap:16px;font-family:inherit;transition:color .5s,background-color .5s}
.pp *{box-sizing:border-box;transition:color .5s,background-color .5s,border-color .5s,fill .5s}
.pp-app{background:var(--pp-ground);color:var(--pp-ink);border:1px solid var(--pp-line);border-radius:14px 14px 4px 4px;overflow:hidden;display:flex;flex-direction:column;min-height:100%}
.pp-nav{display:flex;align-items:center;gap:20px;padding:14px 20px;border-bottom:1px solid var(--pp-line)}
.pp-word{font-weight:650;letter-spacing:-.01em;font-size:15px}
.pp-nav span{font-size:13px;color:var(--pp-ink-muted)}
.pp-nav .pp-sp{flex:1}
.pp-body{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,.9fr);align-items:start;gap:20px 24px;padding:28px 20px 20px;flex:1}
.pp-list{grid-column:1/-1;align-self:end;border-top:1px solid var(--pp-line)}
.pp-item{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:16px;align-items:center;padding:11px 0;border-bottom:1px solid var(--pp-line);font-size:14px}
.pp-item:last-child{border-bottom:0}
.pp-item span{color:var(--pp-ink-muted);font-size:13px;font-variant-numeric:tabular-nums}
.pp-h{font-size:clamp(24px,2.6vw,34px);line-height:1.02;letter-spacing:-.025em;font-weight:650;margin:0 0 10px;text-wrap:balance}
.pp-p{font-size:14px;line-height:1.45;color:var(--pp-ink-muted);margin:0 0 20px;max-width:34ch;text-wrap:pretty}
.pp-row{display:flex;align-items:center;gap:16px;flex-wrap:wrap}
.pp-btn{appearance:none;border:0;font:inherit;font-size:14px;font-weight:550;height:38px;padding:0 16px;border-radius:4px;background:var(--pp-accent);color:var(--pp-accent-ink);cursor:default}
.pp-link{font-size:14px;font-weight:550;color:var(--pp-accent-text);text-decoration:underline;text-underline-offset:3px;text-decoration-thickness:1px}
.pp-field{margin-top:22px;height:38px;border:1px solid var(--pp-line);background:var(--pp-surface);border-radius:6px;display:flex;align-items:center;padding:0 12px;font-size:13px;color:var(--pp-ink-muted)}
.pp-card{background:var(--pp-surface);border:1px solid var(--pp-line);border-radius:8px;padding:16px;display:flex;flex-direction:column;gap:12px}
.pp-card-h{display:flex;justify-content:space-between;align-items:baseline;font-size:13px}
.pp-card-h b{font-weight:600}
.pp-card-h span{color:var(--pp-ink-muted);font-variant-numeric:tabular-nums}
.pp-num{font-size:30px;font-weight:600;letter-spacing:-.03em;font-variant-numeric:tabular-nums;line-height:1}
.pp-bars{display:flex;align-items:flex-end;gap:5px;height:72px}
.pp-bars i{flex:1;border-radius:2px 2px 0 0;background:var(--pp-support)}
.pp-bars i:nth-child(3n){background:var(--pp-support-2)}
.pp-tags{display:flex;gap:6px;flex-wrap:wrap}
.pp-tag{font-size:12px;font-weight:550;padding:3px 8px;border-radius:3px;background:var(--pp-support);color:var(--pp-support-ink)}
.pp-tag.two{background:var(--pp-support-2);color:var(--pp-support-2-ink)}
.pp-poster{position:relative;aspect-ratio:4/5;background:var(--pp-ground);color:var(--pp-ink);border:1px solid var(--pp-line);overflow:hidden;display:flex;flex-direction:column;justify-content:space-between;padding:22px;container-type:inline-size}
.pp-poster h3{margin:0;font-family:var(--pp-display,inherit);font-size:17cqi;line-height:.84;letter-spacing:-.035em;font-weight:800;text-transform:uppercase;position:relative;z-index:2;overflow-wrap:anywhere;font-stretch:75%}
.pp-art{position:absolute;inset:auto -12% -14% auto;width:92%;aspect-ratio:1;z-index:1}
.pp-poster .pp-foot{position:relative;z-index:2;display:flex;justify-content:space-between;align-items:flex-end;gap:12px}
.pp-mood{font-size:3.4cqi;line-height:1.3;max-width:22ch;background:var(--pp-ground);color:var(--pp-ink);padding:6px 8px 6px 0}
.pp-prop{display:flex;height:8px;width:38%;border:1px solid var(--pp-line)}
@media (max-width:720px){.pp{grid-template-columns:1fr}.pp-body{grid-template-columns:1fr}}
`;

const VARS = [
  'ground', 'surface', 'ink', 'ink-muted', 'line', 'accent', 'accent-ink', 'accent-text', 'support', 'support-ink', 'support-2', 'support-2-ink',
] as const;

export function paletteVars(theme: PaletteTokens): CSSProperties {
  return Object.fromEntries(VARS.map((v) => [`--pp-${v}`, theme[v]])) as CSSProperties;
}

/** The stylesheet the pieces need; React 19 hoists and dedupes it. */
export function PaletteStyles(): ReactElement {
  return (
    <style href="palette-preview" precedence="default">
      {CSS}
    </style>
  );
}

const BARS = [38, 52, 44, 70, 58, 86, 64, 92, 74];

/** The app screen on its own (set the --pp-* variables on a parent, or pass `theme`). */
export function PreviewApp({ theme, name, mood = '' }: Pick<PalettePreviewProps, 'theme' | 'name' | 'mood'>): ReactElement {
  const words = name.trim().split(/\s+/);
  const bars = BARS;
  return (
    <div className="pp-app" style={paletteVars(theme)} role="group" aria-label={`${name} applied to an app screen`}>
      <div className="pp-nav">
        <span className="pp-word" style={{ color: 'var(--pp-ink)', fontSize: 15 }}>
          {words[0]}
        </span>
        <span>Today</span>
        <span>Library</span>
        <span className="pp-sp" />
        <span>Sam</span>
      </div>
      <div className="pp-body">
        <div>
          <h3 className="pp-h">{name}</h3>
          <p className="pp-p">{mood || 'A palette applied to a real screen.'}</p>
          <div className="pp-row">
            <button className="pp-btn" type="button" tabIndex={-1}>
              Get started
            </button>
            <span className="pp-link">See how it works</span>
          </div>
          <div className="pp-field">Search your library</div>
        </div>
        <div className="pp-card">
          <div className="pp-card-h">
            <b>This week</b>
            <span>+12%</span>
          </div>
          <div className="pp-num">2,481</div>
          <div className="pp-bars" aria-hidden>
            {bars.map((h, i) => (
              <i key={i} style={{ height: `${h}%` }} />
            ))}
          </div>
          <div className="pp-tags">
            <span className="pp-tag">Focus</span>
            <span className="pp-tag two">Evening</span>
            <span className="pp-tag">Saved</span>
          </div>
        </div>
        <div className="pp-list">
          {[
            ['Morning set', '12 min', 'Focus', ''],
            ['Long exhale', '8 min', 'Evening', ' two'],
            ['Before the shift', '20 min', 'Saved', ''],
          ].map(([t, m, tag, cls]) => (
            <div className="pp-item" key={t}>
              <b style={{ fontWeight: 550 }}>{t}</b>
              <span>{m}</span>
              <i className={`pp-tag${cls}`} style={{ fontStyle: 'normal' }}>
                {tag}
              </i>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** The poster on its own. */
export function PreviewPoster({ theme, name, mood = '', shares = [56, 16, 10, 6, 12] }: Pick<PalettePreviewProps, 'theme' | 'name' | 'mood' | 'shares'>): ReactElement {
  const words = name.trim().split(/\s+/);
  return (
    <div className="pp-poster" style={paletteVars(theme)} role="img" aria-label={`${name} poster: ${mood}`}>
      <h3>
        {words.map((w, i) => (
          <span key={i} style={{ display: 'block' }}>
            {w}
          </span>
        ))}
      </h3>
      <svg className="pp-art" viewBox="0 0 100 100" aria-hidden>
        <circle cx="50" cy="50" r="50" fill="var(--pp-support)" />
        <circle cx="36" cy="64" r="30" fill="var(--pp-support-2)" />
        <rect x="62" y="16" width="14" height="14" fill="var(--pp-accent)" />
      </svg>
      <div className="pp-foot">
        <div className="pp-mood">{mood}</div>
        <div className="pp-prop" aria-hidden>
          {(['ground', 'support', 'support-2', 'accent', 'ink'] as const).map((k, i) => (
            <i key={k} style={{ flex: shares[i], background: `var(--pp-${k})` }} />
          ))}
        </div>
      </div>
    </div>
  );
}

export function PalettePreview({ theme, name, mood = '', shares = [56, 16, 10, 6, 12], className }: PalettePreviewProps): ReactElement {
  return (
    <div className={`pp${className ? ` ${className}` : ''}`} style={paletteVars(theme)}>
      <PaletteStyles />
      <PreviewApp theme={theme} name={name} mood={mood} />
      <PreviewPoster theme={theme} name={name} mood={mood} shares={shares} />
    </div>
  );
}

export default PalettePreview;
