# Palette: plan

You type what you're making. You get a palette a designer would hand you, applied to a real screen and a poster, in light and dark, and one button that hands it to your coding agent.

## What I studied
- **Kyle Anthony's post** (x.com/kyleanthony/status/2127035729289388162, 252 likes, 117 saves). Five tall strips, numbered 1 to 5. Each has a one-word name set vertically in bold condensed caps (ORIGIN, PHOTON, IMPULSE, FLUX, CRITICAL). CMYK, RGB and HEX sit low in a small mono, also vertical. The colours run as one story, from off-white to deep crimson. Type flips black or white per strip. That's it: no chrome, no rounded swatches. It reads at a glance because each colour has a number, a name and a place in a sequence.
- **Coolors:** five equal full-height columns and the spacebar. It's fast, but every colour gets equal weight, so it never tells you which one is the ground.
- **Realtime Colors:** five roles (text, background, primary, secondary, accent) applied to a landing page live, with light/dark and CSS/Tailwind export. Closest to "use it", but you pick each colour by hand.
- **Huemint:** an ML model applied to mock websites and brand marks. You get beautiful results, but you start from colours, not from words.
- **uicolors.app:** Tailwind 50–950 ramps with a contrast matrix. Good engineering, but no taste or story.
- **Adobe Color / Khroma:** a harmony wheel, and learning your taste. Neither knows what you are making.
- **Mobbin:** Base44's theme picker shows each theme as one wide block plus narrow stripes, with "Send to chat". That's the proportion idea in a product. Canva's brand kit writes usage rules in prose ("reserve the darkest surface for callouts").

**The gap:** no tool starts from what you're making. None shows proportion of use, writes usage rules, or proves contrast. None hands the result to an agent.

## What it does
1. **One field:** "what are you making?"
2. **One Morph call** (`morph-dsv41flash-1017`, reasoning off, streamed). The model returns only taste:
   - a name
   - a mood line
   - five colours with roles (ground, ink, accent, two supports), one-word names and seed hex values
3. **Everything else is code, deterministic and tested:**
   - OKLCH conversion and sRGB gamut mapping
   - 11-step ramps
   - contrast fixes (every text pair to at least 4.5:1, body ink to at least 7:1)
   - a dark variant derived in OKLCH
   - roles to proportions (ground 60, support 25, ink 10, accent 5)
4. **Presentation:** a Kyle-style strip where width is proportion of use. Each strip carries its number, its vertical name, and HEX, OKLCH and RGB in mono. Below it, the palette applied to a mini app screen and a poster, with a light/dark toggle. The page itself is greys. The palette is the only colour.
5. **Send to your agent:** one click copies a prompt block with:
   - roles
   - hex and OKLCH values
   - CSS variables (light and dark)
   - a Tailwind v4 `@theme`
   - usage rules
   - checked contrast pairs with ratios
6. **Other exports:** CSS, Tailwind, JSON tokens, and a share link (the palette is encoded in the URL, so opening it never calls the model).

## Cheap and fast
- Reasoning off (`reasoning: {enabled:false}`): measured first token at 0.3–0.9 s and the full answer at about 1.0 s, against 2.3 s first token with reasoning on.
- About 90 tokens out per palette.
- `GET /api/palette?q=` streams NDJSON. The cache key is the normalised prompt, through an in-memory LRU plus a CDN `s-maxage`.
- Rate limit: 8 a minute per IP, a token bucket per instance.
- The key is in Vercel env only.

## Targets (measured, or the real ceiling reported)
| Target | How I'll measure it |
|---|---|
| First colour on screen < 1 s | `performance.mark` at submit and first strip paint; curl time to first `color` event |
| Full palette < 3 s | Same, at the `done` event |
| 100% of text pairs ≥ 4.5:1 | Property test over 10,000 random seed sets, plus a live sample of real prompts |
| Cost < $0.001 per palette | Tokens from `usage` × Morph's list price |
| Agent applies it with zero edits | Hand the copied block plus a plain unstyled app to a coding agent, then diff |

## Build
- Vite, React 19 and TypeScript strict. A Vercel function in `api/`. Vitest. GitHub Actions CI (typecheck, test, build).
- Engine in `src/color/*`: pure functions, no colour library.
- A shadcn registry item, `palette-preview`: the applied mini-UI and poster, driven by CSS variables.
- Builds, tests and the film run on one Agent37 box (`tihlte2vtx`), deleted at the end. Vercel builds the site remotely. The Mac only writes files.

## Film (16:9, 1920x1080, 30 fps, 30–40 s)
1. Hold on one finished palette at a 2x crop.
2. Pull back.
3. Type a prompt; the strips bloom in.
4. Pan to the applied screen and poster.
5. Light to dark.
6. "send to your agent", copied.
7. End on the URL.

Rendered frame by frame on the box with a virtual clock.
