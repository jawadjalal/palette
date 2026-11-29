# How X lays out multi-image posts (measured 29 Nov 2026)

Measured read-only in a logged-in desktop Chrome (light theme, 598 px timeline column) on @designbyaron's 9-image Arklink palette post (status 2127125848528417237) and on two other posts in that thread.

- **No grid.** 2, 4 and 9 images all render as **one horizontal row** that scrolls. The scroller is `display:flex`, `overflow-x:auto`, `column-gap:4px` and `padding-left:16px`, and it bleeds past the column's right edge.
- **Each image keeps its own aspect ratio,** uncropped (`object-fit: fill` at the image's exact ratio). Each image sits in a card with a **1 px border and 8 px radius**, so two images meet with a **~6 px seam**: 1 px border + 4 px gap + 1 px border.
- **Displayed sizes in the 598 px column:**
  | Post | Images | Aspect (w:h) | Card (px) | X serves it at |
  |---|---|---|---|---|
  | Arklink palette | 9 | 1:6 | 115 × 702 | 341 × 2046 |
  | Reply | 4 | 1:3.7 | 172 × 643 | 498 × 1844 |
  | Reply | 2 | 1:1.44 | 255 × 369 | 623 × 900 |
  Size follows the aspect ratio, not the count. A 1:6 strip shows at ~115 px wide, so about 4.7 strips are visible before the row scrolls.
- **Tiling rules this gives the exporter:**
  1. Every image in one post shares one aspect ratio, so their heights match and the row reads as one panorama.
  2. Keep text ≥ 36 px (at 720 px image width) from the corners, since the 8 px display radius clips about 5 % of the width at each corner.
  3. Treat the ~6 px seam as part of the design. A continuous composition sliced into N images loses nothing to the seams; they read as gutters.
- **Not verified:** a live 20-image post (none found in the reference thread). The row layout is the same for 2, 4 and 9 images and doesn't depend on count, so 20 images should render as a longer row. Treat this as an inference.
