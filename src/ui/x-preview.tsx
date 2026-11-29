/**
 * How the post will look on X: one horizontal row of uncropped images that scrolls, each in a
 * card with a 1px border and an 8px radius, 4px apart. Card heights come from posts measured in
 * a 598px timeline column on 29 Nov 2026 (docs/x-layout.md): 1:6 shows at 115 × 702.
 */
import type { CSSProperties, ReactElement } from 'react';

/** Displayed card height for an image of aspect h/w, interpolated between measured posts. */
export function cardHeight(aspect: number): number {
  const pts: [number, number][] = [
    [1, 300],
    [1.44, 369],
    [3.7, 643],
    [6, 702],
  ];
  if (aspect <= pts[0]![0]) return pts[0]![1];
  for (let i = 1; i < pts.length; i++) {
    const [a1, h1] = pts[i]!;
    const [a0, h0] = pts[i - 1]!;
    if (aspect <= a1) return Math.round(h0 + ((aspect - a0) / (a1 - a0)) * (h1 - h0));
  }
  return 702;
}

export function XPreview({
  tiles,
  w,
  h,
  caption,
  author,
}: {
  tiles: { key: string; label: string; el: ReactElement }[];
  w: number;
  h: number;
  caption: string;
  /** Shown as the display name. No handle: the preview never invents an account. */
  author: string;
}): ReactElement {
  const ch = cardHeight(h / w);
  const cw = Math.round((ch * w) / h);
  const k = cw / w;
  return (
    <article className="xp" aria-label="Preview of the post on X">
      <div className="xp-avatar" aria-hidden />
      <div className="xp-main">
        <div className="xp-who">
          <b>{author}</b>
          <span>· now</span>
        </div>
        <p className="xp-text">{caption}</p>
      </div>
      <div className="xp-media" role="group" style={{ "--ch": `${ch}px` } as CSSProperties} tabIndex={0} aria-label={`${tiles.length} images`}>
        {tiles.map((t, i) => (
          <figure key={t.key} className="xp-card" style={{ width: cw, height: ch, '--i': i } as CSSProperties} aria-label={t.label}>
            <div className="xp-scale" style={{ width: w, height: h, transform: `scale(${k})` }}>
              {t.el}
            </div>
          </figure>
        ))}
      </div>
      <div className="xp-actions" aria-hidden>
        <Icon d="M3 5.5A2.5 2.5 0 0 1 5.5 3h9A2.5 2.5 0 0 1 17 5.5v6a2.5 2.5 0 0 1-2.5 2.5H9l-4 3v-3h0A2.5 2.5 0 0 1 3 11.5z" />
        <Icon d="M5 7l3-3 3 3M8 4v9h5M15 13l-3 3-3-3M12 16V7H7" />
        <Icon d="M10 16.5s-6.5-3.8-6.5-8.4A3.4 3.4 0 0 1 10 6.6a3.4 3.4 0 0 1 6.5 1.5c0 4.6-6.5 8.4-6.5 8.4z" />
        <Icon d="M4 16V10M8 16V5M12 16v-8M16 16v-4" />
      </div>
    </article>
  );
}

function Icon({ d }: { d: string }): ReactElement {
  return (
    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}
