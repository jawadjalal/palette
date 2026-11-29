/**
 * The staircase: every named colour as a column of its 50–900 ramp. Folded, it is an even grid of
 * steps. Unfolded, each colour's base step grows into a block carrying its index, name and specs,
 * steps above the base stay at the top and steps below drop to the foot, so the blocks climb from
 * light to dark. Row height is 1/36 of the column, the base block takes the other 27 rows.
 */
import type { CSSProperties, ReactElement } from 'react';
import type { Ramp } from '../color/ramp';

const pad = (n: number): string => String(n).padStart(2, '0');
const bare = (hex: string): string => hex.replace('#', '');

export function Specs({ ramp }: { ramp: Ramp }): ReactElement {
  return (
    <span className="sc-specs">
      <span>HEX</span>
      <span>{bare(ramp.hex)}</span>
      <span>RGB</span>
      <span>{ramp.rgb.join(' ')}</span>
      <span>CMYK</span>
      <span>{ramp.cmyk.join(' ')}</span>
    </span>
  );
}

export function RampColumn({
  ramp,
  unfolded,
  delay = 0,
  onCopy,
  copied,
}: {
  ramp: Ramp;
  unfolded: boolean;
  delay?: number;
  onCopy?: (hex: string, id: string) => void;
  copied?: string;
}): ReactElement {
  const base = ramp.steps[ramp.baseIndex]!;
  return (
    <div className="sc-col" style={{ '--d': `${delay}ms` } as CSSProperties} data-unfolded={unfolded}>
      {ramp.steps.map((s, i) => {
        const id = `${ramp.name}-${s.step}`;
        const isBase = i === ramp.baseIndex;
        const label = (
          <>
            <span>{s.step}</span>
            <span>{copied === id ? 'copied' : bare(s.hex)}</span>
          </>
        );
        // Step rows are mouse targets only (a row is 1/36 of the column, under the 24px WCAG target);
        // the base block is the keyboard button, and every step is in the exports.
        if (!isBase)
          return (
            <span key={s.step} className="sc-row" style={{ background: s.hex, color: s.on }} onClick={() => onCopy?.(s.hex, id)} title={onCopy ? `Copy ${s.hex}` : undefined}>
              {label}
            </span>
          );
        return (
          <button
            key={s.step}
            type="button"
            className="sc-block"
            style={{ background: s.hex, color: base.on }}
            onClick={() => onCopy?.(s.hex, id)}
            aria-label={`${pad(ramp.index)} ${ramp.name}, base ${s.step}, ${s.hex}. Copy.`}
            tabIndex={onCopy ? 0 : -1}
          >
            <span className="sc-rowlabel" aria-hidden>
              {label}
            </span>
            <span className="sc-head">
              <span className="sc-index">{pad(ramp.index)}</span>
              <span className="sc-name">{ramp.name}</span>
            </span>
            <Specs ramp={ramp} />
          </button>
        );
      })}
    </div>
  );
}

export function Staircase({
  ramps,
  unfolded,
  onCopy,
  copied,
  label = 'Palette',
}: {
  ramps: Ramp[];
  unfolded: boolean;
  onCopy?: (hex: string, id: string) => void;
  copied?: string;
  label?: string;
}): ReactElement {
  return (
    <section className="sc" aria-label={label} data-count={ramps.length}>
      {ramps.map((r, i) => (
        // Keyed by position: a new palette recolours the columns in place instead of remounting them.
        <RampColumn key={i} ramp={r} unfolded={unfolded} delay={i * 55} {...(onCopy ? { onCopy } : {})} {...(copied ? { copied } : {})} />
      ))}
    </section>
  );
}
