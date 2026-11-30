# Palette

**Type a brand, a URL, a photo or what you're making. Get a named colour system with 50–900 ramps, post-ready images for X, and one click to send it all to your coding agent.**

Live: **https://palette-for-agents.vercel.app**

![The generator](docs/still-generator.png)

- **One field.** A sentence ("a jazz record label in 1960s Tokyo"), a URL (`linear.app`, read for the colours it really uses) or a photo (its colours are found in your browser; only the hex values are sent).
- **A colour system, presented the way a designer presents one.** Six to twelve colours named from the brand's own world (Ricepaper, Shoji, Brass, Vermilion, Indigo, Lacquer…). Each has a perceptual OKLCH ramp from 50 to 900, its HEX, RGB and CMYK, and the text colour that reads on every step. Sorted light to dark, the base steps climb into a staircase. The format follows [@designbyaron](https://x.com/designbyaron)'s Arklink palette, borrowed openly.
- **Post it.** Three formats, each made to tile as one panorama in an X post (X shows up to 20 images in one row):
  - **strips**: one 600 × 3600 strip per colour
  - **type pairings**: a typeface on each colour pair, every pair at AA or better, with the brand's name sliced across the row
  - **applied**: the poster and the app screen, light and dark
  A preview shows the post at the size X shows it. The download is a zip of the PNGs with a caption. Nothing is posted for you.
- **Send to your agent.** One click copies a prompt a coding agent can apply as written: roles with HEX and OKLCH, CSS variables for light and dark, Tailwind v4 tokens, every ramp step as a variable and a utility, usage rules and the checked contrast pairs.
- **Also:** CSS, Tailwind v4, design-token JSON and a share link. The palette lives in the link, so opening it never calls the model.

![A 9-strip post, as X shows it](docs/still-x-strips.png)
![The type pairings set](docs/still-x-pairings.png)

## How it works

The model is used for taste only. Code does the rest.

1. **One small model call.** `morph-dsv41flash-1017` runs with reasoning off, and its answer is streamed. It answers in short lines: one named colour per line, then a name and a mood. Each colour reaches the page as its line completes. A URL is read first (title, description, theme colour and the most-used colours in its HTML and CSS), and the palette is built around what the site really uses.
2. **Deterministic engine** (`src/color`, no dependencies):
   - OKLab and OKLCH conversion, and sRGB gamut mapping by chroma only
   - **Ramps** (`ramp.ts`): ten steps on even lightness targets. They are shifted so the named colour lands exactly on its nearest step, and lightness always falls from 50 to 900. Chroma tapers towards white and black, and hue drifts per family the way a colourist adjusts by eye: yellows deepen towards amber, blues lean cyan as they lighten.
   - Text on every step is checked to 4.5:1 or better.
   - Roles from the named set (the lightest calm colour is the ground, the darkest the ink, the most vivid the accent). From them, a light and a dark theme of 12 tokens, with contrast fitted to WCAG: body ink at 7:1, every other text pair at 4.5:1.
3. **Exports** (`src/color/export.ts`, `brand-export.ts`): the agent prompt, CSS, Tailwind v4, JSON tokens (DTCG format) and captions.
4. **Post images** (`src/ui/tiles.tsx`): each tile is drawn in the DOM at its export size and captured with [modern-screenshot](https://github.com/qq15725/modern-screenshot). [fflate](https://github.com/101arrowz/fflate) zips the tiles. The fonts are self-hosted, so the images embed them.

`GET /api/palette?q=` streams NDJSON. Repeat prompts are served from an in-memory cache, then from the CDN (`s-maxage`). Each IP gets 8 palettes a minute. On page load and on input focus, the page pings `?warm=1`. That wakes the function and opens its connection to Morph before you press enter.

## How X lays out a post

These were measured in a logged-in desktop Chrome on 29 Nov 2026 (see [docs/x-layout.md](docs/x-layout.md)). 2, 4 and 9 images all show as one horizontal row that scrolls. Each image keeps its own aspect ratio, uncropped, in a card with a 1 px border and an 8 px radius, 4 px apart. A 1:6 strip shows at about 115 × 702. A live 20-image post was not available to measure: that it renders the same way is an inference.

## Measured (29 Nov 2026)

| Target | Result |
|---|---|
| First colour < 1 s | **0.77–0.82 s** from the live API (time to first byte). A URL adds the site read: 1.23 s for linear.app. |
| Full palette < 3 s | **1.37–1.66 s** for 9 named colours from the live API. |
| Text on every ramp step ≥ 4.5:1 | **5,990 of 5,990** steps across 599 random colours, in a property test. That test also checks that lightness falls monotonically and that the named colour stays exact. |
| Type pairings | Every pairing passes AA (≥ 4.5:1), checked in a unit test. In the Night Crossing set, 3 of 8 also pass AAA (7:1). |
| Cost < $0.001 per palette | **About $0.00014.** That's ~450–520 tokens in and ~104 out, at Morph's list price for this model of $0.12/M in and $0.80/M out. Repeats cost $0. |
| Different briefs, different systems | Ten varied briefs, recorded in `test/fixtures/variety.json` (re-record with `node scripts/variety.mjs`). Before 30 Nov's prompt fix, all 10 opened on the same cream and an amber recurred in slot 03. After: **3 of 10** open on a warm off-white (bar: at most 1 in 3). **83** cross-system pairs within ΔE 5, against 229 before and 83 for random palettes. Near-exact repeats (ΔE < 2) fell from 70 to 13, and no two systems share more than 5 colours (9 before). Zero pairs within ΔE 5 isn't a usable bar: ten random palettes never get there (0 of 400 runs). |
| Accessibility | axe (WCAG 2.0–2.2 A/AA) reports zero violations in light, in dark and at phone width. |
| Bundle | 79.6 kB gzipped JS on first load; the image export loads on demand (14.3 kB). 4.3 kB gzipped CSS. |
| Tests | 38 unit tests and 8 Playwright end-to-end tests. The end-to-end tests include the X preview size and a real zip with every PNG at full size. |

The first release (five roles, proportional strips) measured 0.75 s to first colour and 230,000 of 230,000 checked pairs; it is in this repo's history.

## Use the pieces

The preview and the engine ship as shadcn registry items:

```bash
npx shadcn@latest add https://palette-for-agents.vercel.app/r/palette-preview.json
```

```bash
npx shadcn@latest add https://palette-for-agents.vercel.app/r/palette-engine.json
```

`palette-preview` is the app screen and poster, driven by 12 CSS variables. It needs React 19 and nothing else. `palette-engine` is the OKLCH, ramp, contrast and export code, written as typed TypeScript with no dependencies.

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
- `run.json` is a real API run ("a jazz record label in 1960s Tokyo") recorded with its real arrival times, which the film replays.
- `film.html` is the camera.
- `rec.mjs` pipes Playwright screenshots into ffmpeg.
- `stills.mjs` takes the 2x stills and downloads the real zips.

## Built with
- [React 19](https://github.com/facebook/react), [Vite](https://github.com/vitejs/vite) and [Vitest](https://github.com/vitest-dev/vitest): the site and the unit tests.
- [Playwright](https://github.com/microsoft/playwright) and [axe-core](https://github.com/dequelabs/axe-core) (through `@axe-core/playwright`): the end-to-end and accessibility tests in CI, and the film's frame capture.
- [modern-screenshot](https://github.com/qq15725/modern-screenshot) and [fflate](https://github.com/101arrowz/fflate): the post images and the zip.
- [ffmpeg](https://ffmpeg.org): encodes the film.
- [Geist and Geist Mono](https://github.com/vercel/geist-font), [Archivo](https://github.com/Omnibus-Type/Archivo) (its width axis gives the condensed type) and [Instrument Serif](https://github.com/Instrument/instrument-serif), self-hosted through [Fontsource](https://fontsource.org).
- The strip format follows [@designbyaron](https://x.com/designbyaron)'s Arklink palette. The first release's strips followed Kyle Anthony's.
- [Morph](https://morphllm.com), serving DeepSeek V4.1 Flash: the one model call.
- The OKLab maths is [Björn Ottosson's](https://bottosson.github.io/posts/oklab/). The engine has no dependencies on purpose: the colour code is about 400 lines, and a copy from the shadcn registry should drop into any project without adding a package.

## Licence

MIT
