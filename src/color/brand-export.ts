/** Exports for a named-colour brand: ramp variables, Tailwind colours, the agent prompt, share links. */
import { type Brand, type BrandSeed, type Ramp, STEPS, normalizeBrand } from './ramp.js';
import { cssOklch, ratioLabel } from './space.js';
import { toAgentPrompt, toCss, toTailwind, toTokens } from './export.js';

export const slug = (name: string): string =>
  name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'colour';

/** Unique slugs, in ramp order (two colours with the same word get -2). */
export function slugs(ramps: Ramp[]): string[] {
  const seen = new Map<string, number>();
  return ramps.map((r) => {
    const s = slug(r.name);
    const n = (seen.get(s) ?? 0) + 1;
    seen.set(s, n);
    return n === 1 ? s : `${s}-${n}`;
  });
}

export function rampCss(b: Brand): string {
  const names = slugs(b.ramps);
  const lines = b.ramps.flatMap((r, i) => [
    `  /* ${String(r.index).padStart(2, '0')} ${r.name}: base ${r.base} ${r.hex} */`,
    ...r.steps.map((s) => `  --${names[i]}-${s.step}: ${s.hex};`),
  ]);
  return `:root {\n${lines.join('\n')}\n}`;
}

export function toBrandCss(b: Brand): string {
  return `${toCss(b.palette)}\n\n/* Ramps: every named colour, 50–900 */\n${rampCss(b)}`;
}

export function toBrandTailwind(b: Brand): string {
  const names = slugs(b.ramps);
  return [
    toTailwind(b.palette),
    ``,
    `@theme {`,
    ...b.ramps.flatMap((r, i) => r.steps.map((s) => `  --color-${names[i]}-${s.step}: ${s.hex};`)),
    `}`,
    ``,
    `/* Ramps as utilities too: bg-${names[0] ?? 'paper'}-100, text-${names[names.length - 1] ?? 'carbon'}-900 */`,
  ].join('\n');
}

export function toBrandTokens(b: Brand): Record<string, unknown> {
  const names = slugs(b.ramps);
  return {
    ...toTokens(b.palette),
    ramps: Object.fromEntries(
      b.ramps.map((r, i) => [
        names[i],
        {
          $description: `${r.name}, base ${r.base}`,
          ...Object.fromEntries(r.steps.map((s) => [s.step, { $type: 'color', $value: s.hex, $extensions: { oklch: cssOklch(s.oklch), textOn: s.on, contrast: Number(ratioLabel(s.ratio)) } }])),
        },
      ]),
    ),
  };
}

export function rampsMarkdown(b: Brand): string {
  const names = slugs(b.ramps);
  const head = `| # | Name | Base | Hex | OKLCH | ${STEPS.join(' | ')} |\n|---|---|---|---|---|${STEPS.map(() => '---').join('|')}|`;
  const rows = b.ramps.map(
    (r, i) => `| ${String(r.index).padStart(2, '0')} | ${r.name} (\`--${names[i]}-*\`) | ${r.base} | \`${r.hex}\` | \`${cssOklch(r.oklch)}\` | ${r.steps.map((s) => `\`${s.hex}\``).join(' | ')} |`,
  );
  const aa = b.ramps.map((r) => {
    const light = r.steps.filter((s) => s.ratio >= 4.5).length;
    return `- ${r.name} ${r.base}: text ${r.aa.dark.ratio >= r.aa.light.ratio ? `dark ${ratioLabel(r.aa.dark.ratio)}:1` : `light ${ratioLabel(r.aa.light.ratio)}:1`} (AA${Math.max(r.aa.dark.ratio, r.aa.light.ratio) >= 7 ? 'A' : ''}); ${light}/10 steps carry 4.5:1 text in their listed text colour.`;
  });
  return `${head}\n${rows.join('\n')}\n\n${aa.join('\n')}`;
}

export function toBrandAgentPrompt(b: Brand, link?: string): string {
  const base = toAgentPrompt(b.palette, link);
  const ramps = `## Ramps (the full colour system)
Every named colour has a 50–900 ramp. Lightness falls evenly from 50 to 900, and the named colour is exact at its base step. Use ramp steps for states (hover one step darker, pressed two), charts, illustration and tints. Use the tokens above for the UI's roles. The CSS variables are \`--<name>-<step>\`; in Tailwind v4, \`bg-<name>-<step>\`.

${rampsMarkdown(b)}

\`\`\`css
${rampCss(b)}
\`\`\`

## Steps`;
  return base.replace('## Steps', ramps);
}

/** A post caption in the voice of the person posting: lowercase, plain, the link last. */
export function caption(b: Brand, format: 'strips' | 'pairings' | 'applied', link = 'palette-for-agents.vercel.app'): string {
  const n = b.ramps.length;
  const names = b.ramps.map((r) => r.name.toLowerCase()).join(' · ');
  const brand = b.name.toLowerCase();
  if (format === 'pairings') return `type + colour pairings for ${brand}. every pair passes AA contrast\n\n${names}\n\nmade with palette, free and open source: ${link}`;
  if (format === 'applied') return `the ${brand} palette, on a real screen and a poster, light and dark\n\n${names}\n\nfree and open source: ${link}`;
  return `${brand} colour system. ${n} colours, each with a full 50–900 ramp, contrast checked\n\n${names}\n\nmade it from one sentence with palette, free and open source: ${link}`;
}

// ---------------------------------------------------------------------------------------------
// Share links (v2: named colours). The seed rides in the URL hash, so a link never calls the model.

function b64url(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  bytes.forEach((x) => (bin += String.fromCharCode(x)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function unb64url(s: string): string {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

export function encodeBrand(seed: BrandSeed, prompt = ''): string {
  return b64url(JSON.stringify({ v: 2, q: prompt.slice(0, 200), n: seed.name, m: seed.mood, c: seed.colors.map((c) => [c.name, c.hex.replace('#', '')]) }));
}

export function decodeBrand(token: string): { seed: BrandSeed; prompt: string } | null {
  try {
    const raw = JSON.parse(unb64url(token)) as { v?: number; q?: unknown; n?: unknown; m?: unknown; c?: unknown };
    if (raw.v !== 2 || !Array.isArray(raw.c)) return null;
    const colors = raw.c
      .filter((x): x is [string, string] => Array.isArray(x) && x.length === 2)
      .map(([name, hex]) => ({ name: String(name), hex: `#${String(hex)}` }));
    const seed = normalizeBrand({ name: String(raw.n ?? ''), mood: String(raw.m ?? ''), colors });
    return seed.colors.length ? { seed, prompt: typeof raw.q === 'string' ? raw.q : '' } : null;
  } catch {
    return null;
  }
}
