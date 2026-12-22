# Pagefold

Pagefold is a browser-only PDF &amp; image converter that turns PDF pages into images, compresses and edits them (rotate, crop, document filters/adjustments), and builds a PDF again. Everything runs locally in the browser — no uploads. Installable as an offline PWA.

**Live app:** https://aharisfahmi.github.io/pagefold/

## Features

- **PDF → Images**: render each PDF page at 96/150/200/300 DPI as JPEG or PNG.
- **Compress images**: JPEG/WebP, quality slider, optional max edge; keeps the original when re-encoding would be larger.
- **Images → PDF**: combine results in order as Fit/A4/US Letter, auto/portrait/landscape, with margins, contain/cover fit, and auto-landscape for wide images.
- **Editing**: per-card rotate, crop (aspect presets, handles, rotate), and 12 document filter presets plus a full "Filter & adjustments" dialog (brightness, contrast, saturation, sharpness, warmth, threshold).
- **Ordering**: drag handles or arrow buttons reorder files and individual PDF pages; order is preserved when re-rendering PDFs at a new DPI.
- **Output**: PDF, individual images, or a ZIP archive.

## Stack

React 19 + TypeScript + Vite, `pdfjs-dist` for rendering, `pdf-lib` for PDF building, `fflate` for ZIP, `vite-plugin-pwa` for offline support. pdf.js worker/assets are bundled locally so the app works fully offline.

## Commands

```bash
pnpm install
pnpm dev       # local dev server
pnpm build     # type-check + production build (generates PWA service worker)
pnpm preview   # serve the production build
pnpm lint
```

## Deployment

Pushing to `main` builds and publishes the app to GitHub Pages via `.github/workflows/deploy.yml`. The Pages build uses a subpath base (`BASE_PATH=/pagefold/`), so absolute asset references resolve correctly:

```bash
BASE_PATH=/pagefold/ pnpm build   # when building for a project site
```

The PWA manifest `start_url`/`scope` and the service worker scope follow the same base path, and the app keeps working offline after the first visit.

