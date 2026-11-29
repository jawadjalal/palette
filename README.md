# Palette

**Type what you're making. Get the palette a designer would hand you, applied in light and dark, and one click to send it to your coding agent.**

Live: **https://palette-for-agents.vercel.app**

![Palette](docs/still-palette.png)

- **One field.** "a calm meditation app for night shift nurses".
- **A palette presented like a designer presents one.** Five numbered, named colours, set the way Kyle Anthony sets his strips. Each strip's width is its proportion of use (ground 56%, supports 16% and 10%, ink 12%, accent 6%), not five equal swatches.
- **Applied.** The same palette on a small app screen and a poster, in light and in dark.
- **Send to your agent.** One click copies a prompt block a coding agent can apply as written. It contains:
  - the roles, with hex and OKLCH values
  - CSS variables for light and dark
  - Tailwind v4 `@theme` tokens
  - usage rules ("accent only on the primary action")
  - every text pair, with its contrast ratio checked
- **Also:** CSS, Tailwind v4, design-token JSON and a share link. The palette lives in the link, so opening it never calls the model.

## How it works

The model is used for taste only. Code does the rest.

1. **One small model call.** `morph-dsv41flash-1017` runs with reasoning off and its answer is streamed. It answers in seven short lines: five colours with their role, a one-word name and a seed hex, then a name and a mood. Colours come first, so the first one reaches the page while the rest are still being written.
2. **Deterministic engine** (`src/color`, no dependencies):
   - OKLab and OKLCH conversion, and sRGB gamut mapping by chroma only
   - WCAG 2 contrast fitting: each text colour moves in lightness only, as little as possible, until it passes. Body ink reaches 7:1 and every other text pair 4.5:1.
   - A light and a dark theme of 12 tokens. The other mode swaps roles the way a designer would: a dark brand's light mode sits on its own light ink colour, and vice versa.
   - Proportions, usage rules, and the 23 checked pairs (9 per mode, plus the label on each strip)
3. **Exports** (`src/color/export.ts`): the agent prompt, CSS, Tailwind v4 and JSON tokens (DTCG format).

`GET /api/palette?q=` streams NDJSON. Repeat prompts are served from an in-memory cache, then from the CDN (`s-maxage`). Each IP gets 8 palettes a minute. On page load and on input focus, the page pings `?warm=1`. That wakes the function and opens its connection to Morph before you press enter.

## Measured (29 Nov 2026)

| Target | Result |
|---|---|
| First colour on screen < 1 s | **0.75 s** in the browser with the function warm (page load warms it). Warm API from London: 0.48–1.04 s, median 0.68 s. A cold function adds about 1 s (1.9 s measured). |
| Full palette < 3 s | **1.12 s** in the browser. Warm API: 0.84–1.59 s. |
| 100% of text pairs ≥ 4.5:1 | **230,000 of 230,000.** A property test runs 10,000 random seed sets × 23 pairs. Body ink reaches ≥ 7:1 in all 2,000 seed sets of the second property test. |
| Cost < $0.001 per palette | **About $0.00012.** That's ~460 tokens in and ~83 out, at Morph's list price for this model of $0.12/M in and $0.80/M out. Repeats cost $0. |
| An agent applies it with zero edits | **Yes.** I gave the copied block, unedited, to a Claude Haiku coding agent alongside a plain HTML/CSS app. It mapped every rule to a token, used only the palette's hex values, made the primary button the only accent fill, and asked nothing. One gap it found is now fixed in the prompt: a toggle that only removes `.dark` can't override an OS set to dark. |
| Engine speed | About 1.6 ms per palette, both themes included. |
| Accessibility | axe (WCAG 2.0–2.2 A/AA) reports zero violations in light, in dark, on the contrast tab and at phone width. These run in CI with Playwright on every push. |
| Bundle | 73.0 kB gzipped JS and 2.5 kB gzipped CSS, against a CI budget of 80 kB and 4 kB. |
| Tests | 23 unit tests (including the 10,000-seed property test) and 6 Playwright end-to-end tests, green in CI. |

## Use the pieces

The preview and the engine ship as shadcn registry items:

```bash
npx shadcn@latest add https://palette-for-agents.vercel.app/r/palette-preview.json
```

```bash
npx shadcn@latest add https://palette-for-agents.vercel.app/r/palette-engine.json
```

`palette-preview` is the app screen and poster, driven by 12 CSS variables. It needs React 19 and nothing else. `palette-engine` is the OKLCH, contrast and export code, written as typed TypeScript with no dependencies.

```ts
import { buildPalette } from '@/lib/palette/palette';
import { toAgentPrompt } from '@/lib/palette/export';

const palette = buildPalette({ name: 'Night Ward', mood: '', colors: [
  { role: 'ground', name: 'Midnight', hex: '#0E1420' },
  { role: 'ink', name: 'Linen', hex: '#E8E2D6' },
  { role: 'accent', name: 'Sodium', hex: '#F2A541' },
  { role: 'support', name: 'Dusk', hex: '#3B4A6B' },
  { role: 'support', name: 'Moss', hex: '#6F8A6B' },
] });
palette.pairs.every((p) => p.ratio >= p.min); // true
```

## Run it

```bash
npm install
```

```bash
vercel env add MORPH_API_KEY
```

```bash
npm test
```

The site is a Vite + React 19 app with one Vercel function in `api/palette.ts`. The key lives in Vercel env only.

## Film

`film/` renders the demo film frame by frame on a virtual clock:
- `clock.js` replaces time and seeks every CSS transition.
- `run.json` is a real API run recorded with its real arrival times, which the film replays.
- `film.html` is the camera.
- `rec.mjs` pipes Playwright screenshots into ffmpeg.

## Built with
- [React 19](https://github.com/facebook/react), [Vite](https://github.com/vitejs/vite) and [Vitest](https://github.com/vitest-dev/vitest): the site and the unit tests.
- [Playwright](https://github.com/microsoft/playwright) and [axe-core](https://github.com/dequelabs/axe-core) (through `@axe-core/playwright`): the end-to-end and accessibility tests in CI, and the film's frame capture.
- [ffmpeg-static](https://github.com/eugeneware/ffmpeg-static): encodes the film.
- [Archivo](https://github.com/Omnibus-Type/Archivo) (its width axis gives the condensed strip names), [Instrument Sans](https://github.com/Instrument/instrument-sans) and [Geist Mono](https://github.com/vercel/geist-font): the fonts.
- [Morph](https://morphllm.com), serving DeepSeek V4.1 Flash: the one model call.
- The OKLab maths is [Björn Ottosson's](https://bottosson.github.io/posts/oklab/). The engine has no dependencies on purpose: the colour code is about 400 lines, and a copy from the shadcn registry should drop into any project without adding a package.

## Licence

MIT
