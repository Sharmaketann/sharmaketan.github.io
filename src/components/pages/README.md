# /pages — the tunnel of documents

Everything I have written, as paper, falling away from the camera. Scrolling
flies you down the shaft; clicking a page flies it to you and it becomes real,
readable text; Back puts it exactly where it was.

Live at `/pages`. Currently `noindex` — see [Before it goes public](#before-it-goes-public).

## How it is put together

| File | What it owns |
| --- | --- |
| `tunnel-client.tsx` | The mount point. Owns the renderer, the layer order, picking, history, and all open/close state. Start here. |
| `tunnel.ts` | The helix of pages. One `InstancedMesh`, one draw call, recycled as the camera passes. |
| `scroll.ts` | Depth. A Lenis instance in `infinite` mode, accumulating per-frame deltas so the shaft has no bottom. |
| `reader.ts` | The overlay. Prose flows into a CSS multi-column box, so the page count is measured rather than guessed. |
| `transition.ts` | One GSAP timeline per open, played forward to read and reversed to close. |
| `listView.ts` | The same archive as a searchable list. The accessible representation, not a fallback. |
| `counter.ts` | The depth readout in the corner. |

Two rules in here are load-bearing and easy to undo by accident:

- **The canvas is `pointer-events: none` and is inserted _first_ in the host.**
  three.js appends its canvas last, which puts it above `.pg-scroll` and
  swallows every wheel event — the page scrolls and the camera does not.
- **The close is the open reversed.** Nothing about closing is written twice,
  so the two directions cannot drift. `busy` blocks a second *open*; it must
  never block a close, or Escape pressed mid-flight is silently dropped.
- **`InstancedMesh.boundingSphere` is set by hand, and must stay that way.**
  three.js computes it once on the first raycast and never invalidates it.
  These instances move every frame and recycle down the shaft, so the cached
  snapshot goes stale and clicking stops working as soon as the camera leaves
  wherever the pages happened to be. Frustum culling is already off, so the
  sphere is deliberately enormous and the per-instance test does the work.

## Adding a document

Nothing to register. The pipeline reads the real sources:

- **Posts** — any non-draft `src/content/*.mdx`.
- **Projects** — the `WORK` and `WEB_APPS` exports in `src/data/projects.ts`.
- **PDFs** — drop a file in `docs-src/` (optional; none today).

Then rebuild the assets:

```bash
pnpm build:assets
```

That writes:

| Output | What it is | Size today |
| --- | --- | --- |
| `public/atlas/atlas-0.webp` | Every page thumbnail in one 3840×3960 sheet | 83 KB |
| `public/atlas/manifest.json` | Atlas dimensions and cell grid | 108 B |
| `public/docs.json` | The index: id, title, meta, kind, href, page count | 7.4 KB |
| `public/doc/<id>.json` | One file per document, holding the prose blocks | 184 KB total, 16 KB at worst |

The index is what loads at startup. The per-document files are fetched only
when someone opens that document, so first paint never waits on prose.

The script is content-hashed and skips work when nothing changed. **If you edit
the script itself rather than the content, force it:**

```bash
pnpm build:assets -- --force
```

## Running it

```bash
pnpm dev
```

Verify in a production build, though — the dev server is not representative of
frame timing or bundle size, and `next dev` and `next build` share `.next`, so
**stop the dev server before building** or they clobber each other.

```bash
pnpm build
```

```bash
pnpm start
```

## Deploying

Vercel, on push to `master`, like the rest of the site. The generated assets are
committed, so the build does not regenerate them — if you add a document and
forget `pnpm build:assets`, the tunnel will simply not show it. There is no CI
step that catches that yet.

## Budgets it is held to

Measured on a production build at 1280×800:

- One draw call for 1,600 instances
- 120 fps idle and while scrolling, worst frame 11 ms
- Shared JS unchanged at 87.5 kB; `/pages` adds 195 kB on its own route only
- Returning from a document lands within 0.05 units of the depth you left

`three`, `gsap` and `lenis` are imported only by this route's client component,
which is `dynamic(..., { ssr: false })`. Nothing here reaches the shared bundle.

## Reduced motion and no WebGL

- `prefers-reduced-motion: reduce` → no intro drift, no camera flight; opening
  is a 150 ms crossfade. Every document stays reachable through the list.
- Arrow keys and Page Up / Page Down fly the camera; Home returns to the start.
  They are inert while the list or the reader is open, and never fire while a
  text field has focus.
- No WebGL, or a scene that fails to start → the list view, with the same
  reader and the same `#doc-…` URLs.
- The canvas is `aria-hidden`. A tunnel of paper has nothing useful to say to
  someone who cannot see it; the list is what a screen reader is given.

## Before it goes public

`src/app/pages/page.tsx` still sets `robots: { index: false, follow: false }`.
Drop that and add `/pages` to the sitemap and the nav when you are happy with it.
