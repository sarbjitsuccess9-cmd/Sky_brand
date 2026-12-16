# Module: PDF designer (`src/features/pdfdesigner`)

A visual, phone-friendly PDF template designer for every Engine and Seller Hub account (all plans, limits per plan). Catalogues, price lists, brochures, certificates, flyers and 16:9 slide decks with the account's logo and details. Runs entirely in the browser (pdf-lib to write, pdfjs to read), saves to the DB. **No JSON import/export anywhere in the UI.**

## Routes
| Route | What |
|---|---|
| `/engine/pdf`, `/seller/pdf` | `DesignerHome`: brand-kit status card, "New design" (starter templates / blank page / **From my PDF**), design cards (rename, duplicate, delete), usage vs plan limit |
| `/engine/pdf/[id]`, `/seller/pdf/[id]` | The editor (`components/Editor.tsx`), full-screen, rendered through a portal |
| `/engine/pdf/brand`, `/seller/pdf/brand` | Brand kit form: 4 logo slots (`logo`, `logo_white`, `icon`, `partner`) + company/tagline/address/phone/email/website/GST/colour |
| `/admin/pdf?tab=overview\|starters\|fonts\|limits` | Staff: on/off switch (flag `pdf_designer`), starter templates (edit details, **Open in designer**, duplicate, delete, "Show to users"), fonts, per-plan limits. Module `pdf` (`requirePermission("pdf", view\|edit\|delete)`), every write calls `audit()` (`pdf.switch`, `pdf.limits`, `pdf.font`, `pdf.starter.*`) |
| `/admin/pdf/starter/[id]` | The same editor in starter mode (no uploads, saves to `pd_starters.doc`) |

Owner = session: entrepreneur (`eb_vendor_list.id`), B2B seller (`vendor_list.id`) or retail seller (`b_vendor_list.id`) via `owner.ts`. The tier comes from `eb_vendor_list.sky_plan` (`planAtLeast`) or the single `seller` row for sellers. Nav: "PDF designer" in the Engine shell (Build group), the Seller shell (nav.ts, group grow) and admin (Content).

## API (all `guarded()` = session + flag + JSON errors; every query filters by the owner)
| Route | |
|---|---|
| `GET/POST /api/pdfdesigner/assets` | list the library / upload (`multipart`: `file`, `kind` logo\|image\|pdf, `slot` for logos). Magic-byte sniffing (PNG/JPG/WebP/GIF/SVG/PDF), SVG sanitised (scripts, handlers, foreign objects removed), size cap = plan limit (max 10 MB), library cap per plan |
| `DELETE /api/pdfdesigner/assets/[id]` | soft-delete + file removed; if it was a brand-kit logo the slot is cleared (placeholders show "Add your logo in Brand kit") |
| `GET /api/pdfdesigner/assets/[id]/file` | owner-checked download (`Content-Security-Policy: sandbox`, `nosniff`). Files live in `storage/uploads/pdfdesigner/<role>-<id>/` via `src/lib/storage.ts`; `/uploads/pdfdesigner/*` is blocked (404) in the public uploads route |
| `POST /api/pdfdesigner/templates` | `{mode:"blank",w,h,kind}` / `{mode:"starter",starterId}` / `{mode:"pdf",assetId,sizes}` → `{id, href}`; enforces `max_templates`, `max_pdf_pages`, `max_pages` |
| `PUT /api/pdfdesigner/templates/[id]` | autosave `{title, doc, thumb}`; the doc is re-sanitised (`sanitizeDoc`), may only reference assets the owner owns, page cap enforced |
| `POST /api/pdfdesigner/exports` | usage log only (`pd_exports`), the PDF itself is built in the browser |
| `PUT /api/pdfdesigner/starters/[id]` | staff only (`can("pdf","edit")`) |
Server actions (`actions.ts`): rename/duplicate/delete design, clear logo, save brand text. Admin actions in `admin/actions.ts`.

## Data (`db/migrations/094_pdf_designer.sql`, seed `db/seeds/107_pdf_designer.sql`)
`pd_assets` (uploaded files, owner + kind + stored path, soft delete), `pd_brand` (one row per owner: texts + the four logo slot asset ids + colour), `pd_templates` (one JSON `doc` per design + title + thumb), `pd_starters` (admin templates, same JSON), `pd_fonts` (font keys on/off), `pd_limits` (tier → max_templates, max_pages, max_assets, max_upload_mb, max_pdf_pages, max_bulk_rows), `pd_exports` (usage log). The seed switches on flag `pdf_designer`, copies the `tutorials` role permissions to module `pdf`, and adds 9 fonts, 7 limit rows (spark…empire + seller) and 6 starters (catalogue 3pp, price list, 2-page brochure, certificate, flyer, presentation 16:9).

## How it works
- **Document model** (`types.ts`): `Doc{v, kind, pages[{id,w,h,bg,pdf?:{asset,page},els[]}]}`; elements `text | image | logo | rect | ellipse | line`, all with x/y/w/h/rot. `sanitizeDoc` clamps every value, so a hand-made request cannot store anything odd.
- **Brand kit stays live**: a `logo` element stores only the slot (`logo|logo_white|icon|partner`), never an asset id; text uses `{{company}}`, `{{tagline}}`, `{{address}}`, `{{phone}}`, `{{email}}`, `{{website}}`, `{{gst}}`, `{{date}}`, `{{year}}` plus any custom field (`{{name}}`). Swapping the logo in the brand kit (or "Replace this logo" in the inspector) updates every page of every design and every thumbnail on next load; no design is rewritten.
- **One text layout** (`lib/text.ts`) is used by the SVG editor, the PNG renderer and the PDF export so what you see is what you get. Per-glyph font fallback: face → latin-ext (₹) → Noto Sans Devanagari. Built-in Helvetica/Times/Courier draw ₹ from the bundled ext face.
- **Editor** (`components/Editor.tsx`): SVG canvas, pointer events with pointer capture. Move, 8 resize handles (rotation-aware; corner keeps aspect for pictures/logos), rotate handle, draw-a-box → chooser (Text / Picture / Logo / Shape), marquee + shift multi-select, snapping to page edges/centres/other elements with pink guides, align/distribute, arrow-key nudge, Ctrl+Z/Y, Ctrl+D, Delete, lock, layers, in-place text editing, undo/redo with coalescing, autosave (1.1 s debounce, saves a thumbnail). Phone: touch drag, pinch zoom, bigger handles (edge handles are hidden on tiny boxes so they never cover the box), bottom bar with Edit / Pages / Layers sheets. Space or the Hand tool pans.
- **Pictures** (`lib/image.ts`): brightness, contrast, saturation, hue, tint ("Make it white/black"), opacity, shape mask (square/round/circle), remove background (flood fill from the edges, strength slider). SVG logos are rasterised. The export embeds the original PNG when no adjustment is set, otherwise the processed canvas.
- **PDF in** (`lib/pdfjs.ts`): "From my PDF" / "From PDF" turns each page into a page background; the export embeds the source page as vector (`embedPage`), with a raster fallback for rotated pages. pdfjs is loaded from `/pdfjs/loader.mjs` (outside the bundler) with its worker, cmaps and standard fonts under `public/pdfjs/` so it works offline.
- **PDF out** (`lib/export.ts`): pdf-lib + `@pdf-lib/fontkit` (+ `regenerator-runtime`, which fontkit's Devanagari shaper needs). Real selectable text with embedded subset fonts, vector shapes, clipped/rotated images. "Make copies for…" (`FillDialog`) fills custom fields once or from a CSV (one copy per row, one PDF) and also previews as slides. Single page → PNG from the More menu. Presentation (16:9 pages) → `Present` full-screen slideshow (arrows, space, swipe, Esc).
- **Limits**: enforced on the server at create/save/upload; the UI mirrors them (disabled "New design" at the cap). Staff edit them per tier in `/admin/pdf?tab=limits`.
- **Flag off**: members see `DesignerDisabled`, APIs answer 403.

## Static assets (offline)
`npm run`-free: `node scripts/pdf-assets.mjs` copies pdfjs (`public/pdfjs/{pdf.min.mjs,pdf.worker.min.mjs,standard_fonts,cmaps}`) and 36 woff font files from the `@fontsource/*` devDependencies into `public/pdf-fonts/`. Both folders are committed so deploys need no internet. Versions are pinned: `pdf-lib 1.17.1`, `@pdf-lib/fontkit 1.1.1`, `pdfjs-dist 4.10.38`, `regenerator-runtime 0.14.1`. `public/pdfjs/loader.mjs` is hand-written.

## Testing notes
Everything was driven with Playwright and real mouse/touch events (CDP touch for the 390 px phone run): logo upload (PNG/SVG/JPG) and rejection of a fake PNG, draw/move/resize/rotate (also while rotated), snap, undo/redo, marquee/align/nudge/lock, adjustments with pixel checks, shape mask, background removal, page add/duplicate/reorder/delete, From PDF (3 pages, last landscape), logo swap across pages/thumbnails/other designs, fill + CSV, PNG download, slides, export verified with pdf-lib (page count/sizes/image XObjects) and pdfjs (text, Devanagari, ₹), owner checks (other user/anon get 404), admin limits/fonts/starters/flag + audit rows, seller panel.

## Known gaps
Page reordering uses buttons (no drag). Admin cannot upload new font files (developer adds them with `scripts/pdf-assets.mjs` + a `pd_fonts` row + `fontDefs.ts`). No share link for filled copies (PDF/PNG download only). Starter thumbnails are drawn client-side from the JSON. Background removal is client-side flood fill (no AI cut-out).
