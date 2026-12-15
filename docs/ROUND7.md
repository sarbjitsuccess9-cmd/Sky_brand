# Round 7 — briefs (user requests, 2026-12)

Same shared rules as docs/ADMIN_PROGRAM.md (RBAC `requirePermission`, `audit()`, `emitEvent()`, `notify()`, `flag()`, additive migrations only).
Migration/seed ranges: PD 094–095 / seed 107; LG 096b→ use **110 / seed 108**; PX (plan expiry + coupons) **111–112 / seed 109**.
(Pick the next free numbers if these are taken; check `ls db/migrations`.)

Already done by coordinator: NICI rename (MLM business → "NICI engine", HOT tag, "Engine optimizer" banner).
NICI = Network Integration Commercial Intersector. Engine optimizer: fastest market lift, builds a network of businesses and users.

## LG — Admin-generated leads in every lead generator
In the lead generator (`/engine/leadgen`, `/seller/leadgen`; `src/features/leadgen`) every plan receives leads that **admin generates**:
- Admin page (`/admin/leadgen` or tab in existing leads/leadgen admin) to create a lead batch: lead fields (name first only visible rules from privacy module still apply), need/category, city/state, budget, notes.
- Targeting: by business category / business type, by plan, by state; **send to all matching users**, or **to the last user set** (re-send to the previous audience), or a hand-picked set; round-robin / first-come claim; cap per user per day by plan; schedule.
- Members see them in their lead generator inbox with claim/accept, status pipeline, notification via `notify()`.
- Audit all sends; delivery log; CSV export; permission module `leads`.

## PD — Visual PDF template designer ("Canva-lite for PDFs"), available in ALL plans
Route `/engine/pdf` (+ `/seller/pdf` for sellers); feature folder `src/features/pdfdesigner`. **No JSON upload/download anywhere in the UI** (templates are saved in DB). Must be easy, forgiving and phone-usable. Previous attempt had logo upload bugs and positioning issues — build it robustly and test with real clicks.
Functional spec (adapted from the user's brief):
1. Brand kit: upload logos (several: primary, white, icon, partner) + address/phone/email/website/GST text. **Placeholders** such as `{{logo}}`, `{{logo_white}}`, `{{address}}`, `{{phone}}`, `{{company}}` — change the brand kit once and every page of every template updates.
2. Start from: blank page size (A4/A5/square/story), starter templates (catalog, price list, brochure, certificate, flyer, presentation 16:9), or **upload an existing PDF** → each page becomes a background; user then adds placeholders/logo/text on top. Add more pages (blank, duplicate, from PDF) at any time; reorder/delete pages.
3. Canvas editor (client-side, SVG/canvas + pdf-lib/pdfjs-dist from allowed CDNs or bundled npm packages): drag to draw a box, then choose Image, Logo placeholder or Text; move/resize/rotate with handles; snap guides; zoom/pan; undo/redo; layers; duplicate; align; keyboard delete; thumbnails strip; touch support.
4. Image properties: fit/fill/stretch, rotation, opacity, shape mask (rect/rounded/circle), brightness, contrast, hue, saturation, colour tint (e.g. force logo white), **background remove** (client-side simple edge-colour removal / tolerance slider; optional server hook later), position/size per page, per-page logo variant choice.
5. Text properties: font (bundled web-safe + a few Google fonts available offline), size, colour, align, line spacing, letter spacing, transform, wrap/shrink-to-fit, bold/italic, placeholder tokens.
6. Shapes (rect, circle, line), background colour, simple presentation mode (slides 16:9) with preview.
7. Fill mode: "Make a copy for…" with a simple form (one field per placeholder; CSV bulk upload for many) → export PDF (download) via pdf-lib in browser; also share link/PNG preview. Save drafts in DB (`pd_templates`, `pd_assets`, `pd_pages`/JSON blob per template in a JSON column — internal only).
8. Limits per plan (storage, number of templates) via `planAtLeast`; all plans can use it. Admin page `/admin/pdf` for starter templates, fonts, limits, flag `pdf_designer`.
9. Verify with Playwright: upload logo (png, svg, jpg), place it, resize via handles at desktop + 390px, change brand-kit logo and see all pages update, upload a real multi-page PDF, add pages, export and re-open the PDF and check page count/bytes.

## PX — Plan-expiry payment + advanced coupons
- When a plan is expiring/expired: banner in Engine/Seller/Network shells, `/engine/billing` renewal flow using `src/features/payments` (new purpose `plan_renewal`; amounts computed server-side; apply coupons server-side; grace period setting; auto-downgrade job via `sky_jobs`; reminders via notification sweep topics 3d/1d/ended already exist — wire the pay link into them); renewal receipt/invoice; admin override.
- Advanced admin coupon system (`/admin/coupons`, module `coupons`): percent/flat/free-days/free-plan-upgrade, scope (plan purchases, renewals, shop orders, courses, webinars, ads credit), per-plan/category/product/user-type/state targeting, min amount, max discount cap, usage limits (global/per user), start/expiry, stackable rules, first-purchase-only, referral/affiliate coupons with owner attribution, bulk code generator + CSV export, auto-apply campaigns, A/B reporting (redemptions, revenue, discount given), fraud guard (rate-limit, one per account), audit log, preview "who would qualify". Integrate at checkout (shop), plan checkout, renewals; server-side validation only.
