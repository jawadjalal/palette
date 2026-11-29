/** Every way a palette leaves the page: the agent prompt, CSS, Tailwind v4, JSON tokens, a share link. */
import { cssOklch, hexToOklch, ratioLabel } from './space.js';
import { type Palette, type Seed, type Role, TOKEN_NAMES, type TokenName, normalizeSeed } from './palette.js';

const TOKEN_USE: Record<TokenName, string> = {
  ground: 'page background',
  surface: 'raised cards, inputs, menus',
  ink: 'body text and icons',
  'ink-muted': 'secondary text, captions, placeholders',
  line: 'hairline borders and dividers',
  accent: 'primary button fill, focus, selection',
  'accent-ink': 'text and icons on accent',
  'accent-text': 'links and accent-coloured text on ground or surface',
  support: 'secondary fills: tags, panels, illustration',
  'support-ink': 'text on support',
  'support-2': 'charts, highlights, a second fill',
  'support-2-ink': 'text on support-2',
};

const prefix = (p: string): string => (p ? `${p}-` : '');

export function toCss(p: Palette, varPrefix = ''): string {
  const block = (mode: 'light' | 'dark'): string =>
    TOKEN_NAMES.map((t) => `  --${prefix(varPrefix)}${t}: ${p.themes[mode][t]}; /* ${cssOklch(hexToOklch(p.themes[mode][t]))} */`).join('\n');
  return [
    `/* ${p.name}: ${p.mood} */`,
    `:root {\n  color-scheme: light;\n${block('light')}\n}`,
    ``,
    `.dark, [data-theme="dark"] {\n  color-scheme: dark;\n${block('dark')}\n}`,
    ``,
    `@media (prefers-color-scheme: dark) {\n  :root:not(.light):not([data-theme="light"]) {\n    color-scheme: dark;\n${block('dark').replace(/^/gm, '  ')}\n  }\n}`,
  ].join('\n');
}

/** Tailwind v4 wiring. With `withVars` it is a complete file; without, it goes after the CSS variables. */
export function toTailwind(p: Palette, withVars = true): string {
  return [
    `@import "tailwindcss";`,
    ``,
    `@custom-variant dark (&:where(.dark, .dark *, [data-theme="dark"], [data-theme="dark"] *));`,
    ...(withVars ? [``, toCss(p)] : []),
    ``,
    `@theme inline {`,
    ...TOKEN_NAMES.map((t) => `  --color-${t}: var(--${t});`),
    `}`,
    ``,
    `/* Use: bg-ground text-ink border-line, bg-accent text-accent-ink, text-accent-text, bg-support text-support-ink */`,
  ].join('\n');
}

export function toTokens(p: Palette): Record<string, unknown> {
  const mode = (m: 'light' | 'dark'): Record<string, unknown> =>
    Object.fromEntries(
      TOKEN_NAMES.map((t) => [
        t,
        { $type: 'color', $value: p.themes[m][t], $description: TOKEN_USE[t], $extensions: { oklch: cssOklch(hexToOklch(p.themes[m][t])) } },
      ]),
    );
  return {
    $description: `${p.name}: ${p.mood}`,
    brand: Object.fromEntries(
      p.swatches.map((s) => [
        s.id,
        { $type: 'color', $value: s.hex, $description: `${s.name}, ${s.role}, ${s.share}% of the surface: ${s.use}`, $extensions: { oklch: cssOklch(s.oklch), share: s.share } },
      ]),
    ),
    light: mode('light'),
    dark: mode('dark'),
  };
}

export const toJson = (p: Palette): string => JSON.stringify(toTokens(p), null, 2);

/** The block a coding agent can apply with zero edits. */
export function toAgentPrompt(p: Palette, link?: string): string {
  const rows = p.swatches.map(
    (s) => `| ${s.index} | ${s.role} | ${s.name} | \`${s.hex}\` | \`${cssOklch(s.oklch)}\` | ${s.share}% | ${s.use} |`,
  );
  const tokens = TOKEN_NAMES.map(
    (t) => `| \`--${t}\` | \`${p.themes.light[t]}\` | \`${p.themes.dark[t]}\` | ${TOKEN_USE[t]} |`,
  );
  const pairKey = (fg: string, bg: string): string => `${fg}/${bg}`;
  const seen = new Set<string>();
  const pairRows: string[] = [];
  for (const pr of p.pairs) {
    if (pr.mode === 'strip') continue;
    const k = pairKey(pr.fg, pr.bg);
    if (seen.has(k)) continue;
    seen.add(k);
    const light = p.pairs.find((x) => x.mode === 'light' && pairKey(x.fg, x.bg) === k);
    const dark = p.pairs.find((x) => x.mode === 'dark' && pairKey(x.fg, x.bg) === k);
    pairRows.push(
      `| \`${pr.fg}\` on \`${pr.bg}\` | ${light ? ratioLabel(light.ratio) : '–'} | ${dark ? ratioLabel(dark.ratio) : '–'} | ${pr.min}:1 | ${pr.use} |`,
    );
  }
  const passing = p.pairs.filter((x) => x.ratio >= x.min).length;

  return `# Apply the "${p.name}" colour palette

${p.mood ? `${p.mood}\n\n` : ''}Apply this palette to the UI in this project exactly as written. Use only these colours: no new tints, opacities of them as text, gradients or shadows in colour. Don't change layout, spacing, type or copy.

## Roles and proportion of use
| # | Role | Name | Hex | OKLCH | Share | Use |
|---|---|---|---|---|---|---|
${rows.join('\n')}

## Tokens
| Token | Light | Dark | Use |
|---|---|---|---|
${tokens.join('\n')}

## CSS variables
Put this in the global stylesheet, replacing any existing colour variables that do the same job.

\`\`\`css
${toCss(p)}
\`\`\`

## Tailwind v4
If the project uses Tailwind v4, the main CSS file starts with the first two lines below, then the CSS variables above, then the \`@theme inline\` block. Then use \`bg-ground\`, \`bg-surface\`, \`text-ink\`, \`text-ink-muted\`, \`border-line\`, \`bg-accent text-accent-ink\`, \`text-accent-text\`, \`bg-support text-support-ink\`, \`bg-support-2 text-support-2-ink\`.

\`\`\`css
${toTailwind(p, false)}
\`\`\`

## Usage rules
${p.rules.map((r) => `- ${r}`).join('\n')}

## Checked contrast (WCAG 2.x)
| Text on background | Light | Dark | Needs | For |
|---|---|---|---|---|
${pairRows.join('\n')}

${passing} of ${p.pairs.length} checked pairs pass (light, dark and the palette's own labels). Put text only on these pairs. If you need another pair, check it reaches 4.5:1 first.

## Steps
1. Add the CSS variables above to the global stylesheet (with the Tailwind lines if the project uses Tailwind v4).
2. Map what exists: page backgrounds to \`ground\`; cards, inputs and menus to \`surface\`; body text to \`ink\`; secondary text to \`ink-muted\`; borders to \`line\`; the primary button to \`accent\` with \`accent-ink\` text; links to \`accent-text\`; tags, badges and chart series to \`support\` / \`support-2\` with their \`-ink\` text.
3. Remove hard-coded colours that these tokens replace. Keep semantic colours (error red, success green) only if the project already has them.
4. Dark mode: the \`.dark\` / \`[data-theme="dark"]\` block and the media query already switch every token. Don't invert or recompute anything. The media query follows the OS when \`<html>\` has neither class, so a manual theme toggle should set \`.dark\` or \`.light\` on \`<html>\`, never just remove \`.dark\`.
5. Check: exactly one accent-filled element per view.
${link ? `\nPalette: ${link}\n` : ''}`;
}

// ---------------------------------------------------------------------------------------------
// Share links: the seed rides in the URL hash, so opening a link never calls the model.

const ROLES: Role[] = ['ground', 'ink', 'accent', 'support'];

function b64url(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function unb64url(s: string): string {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

export function encodeShare(seed: Seed, prompt = ''): string {
  const compact = {
    q: prompt.slice(0, 200),
    n: seed.name,
    m: seed.mood,
    c: seed.colors.map((c) => [ROLES.indexOf(c.role), c.name, c.hex.replace('#', '')]),
  };
  return b64url(JSON.stringify(compact));
}

export function decodeShare(token: string): { seed: Seed; prompt: string } | null {
  try {
    const raw = JSON.parse(unb64url(token)) as { q?: unknown; n?: unknown; m?: unknown; c?: unknown };
    if (!Array.isArray(raw.c)) return null;
    const colors = raw.c
      .filter((x): x is [number, string, string] => Array.isArray(x) && x.length === 3)
      .map(([r, name, hex]) => ({ role: ROLES[r] ?? 'support', name: String(name), hex: `#${String(hex)}` }));
    return {
      prompt: typeof raw.q === 'string' ? raw.q : '',
      seed: normalizeSeed({ name: String(raw.n ?? ''), mood: String(raw.m ?? ''), colors }),
    };
  } catch {
    return null;
  }
}
