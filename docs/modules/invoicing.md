# Invoicing — the bill generator (`src/features/invoicing`)

GST-ready bills for entrepreneurs (Engine, **Ignite plan and above**) and for Sky Brand itself (Admin). Designed so any panel can have it:
the **owner** of a bill is `(role, id)` — `('entrepreneur', eb_vendor_list.id)` and `('admin', 0)` today; `('vendor', vendor_list.id)` / `('retailer', b_vendor_list.id)` later.

| Route | What | File |
|---|---|---|
| `/engine/invoices`, `/admin/invoices` | all-bills dashboard, reports, API keys | **fork P2** (`reports/**`) |
| `…/new` (`?draft=ID`, `?customer=ID`, `?type=`) | generator: form left, live preview right, autosave | `pages/NewInvoice.tsx` → `components/InvoiceEditor.tsx` |
| `…/[id]` | bill view: preview, PDF, WhatsApp/email/link, payments, credit note, audit | `pages/InvoiceDetail.tsx`, `components/InvoiceActions.tsx` |
| `…/[id]/edit` | edit an **issued** bill (reason required, audit-logged) | `pages/EditInvoice.tsx` |
| `…/designs` | gallery + editor, saves the owner's default design | `components/DesignEditor.tsx` |
| `…/products`, `…/customers` | the owner's saved products / customers (+ default catalogue browser) | `components/Managers.tsx` |
| `…/settings` | business profile, bank/UPI, logo/signature, defaults, numbering | `components/SettingsForm.tsx` |
| `/admin/invoices/catalog` | staff edit the default HSN/SAC + GST catalogue | `CatalogAdmin` |
| `/i/[token]` (`?print=1`) | public read-only bill, "Download PDF", no login | `src/app/i/[token]/page.tsx` |

Route files are 6-line wrappers: `engineGate()` / `adminGate()` (`pages/gate.tsx`) + a shared page component in `pages/`.
Below Ignite the Engine pages show `pages/Locked.tsx` (real sample bill + upgrade) and no data.

## Tables (migration `066_invoicing.sql`; all `inv_*`, never touch legacy)
- **inv_owners** — one business profile per owner: `business_name, gstin, pan, gst_registered, state_code` (GST 2-digit), `address, phone, email, website`, bank (`bank_holder/name/branch/account/ifsc`), `upi_id`, `logo`/`signature` (data URLs, resized in the browser), `default_terms/notes`, `default_due_days`, `round_off`, `numbering` JSON `{prefix:{doc_type:"TX"…}, pad, fy:"long"|"short"}`. Created on first use by `getProfile()`: entrepreneurs are prefilled from `eb_vendor_list`; admin starts with Sky Brand's original invoice details.
- **inv_customers** — per owner: name, gstin, pan, mobile, email, `state_code`, `billing_address`, `shipping_address`, `is_deleted`. Upserted when a bill is saved (match by id → GSTIN → mobile+name).
- **inv_products** — per owner products/services (`hsn_sac, unit, rate, gst_rate, cess_rate, is_service, catalog_id, times_used`). Every billed item is remembered (autocomplete, most-used first). Rates are editable per owner; `catalog_id` = copied from the default catalogue.
- **inv_catalog** — global defaults, **703 items / 29 categories** (seed `088_invoicing_catalog.sql`): `slug` (unique), `name, category, hsn_sac, gst_rate, cess_rate, unit, is_service, keywords, rate_as_of, verify` (1 = not sure, "verify with your CA"), `is_active`. Staff edit in Admin → Invoices → Catalogue. Users "use" an item (`adoptCatalogItemAction`) or just pick it on a line and override the rate.
- **inv_invoices** — one row per bill/note: `owner_role, owner_id, doc_type, status draft|issued|cancelled, invoice_no (NULL while draft), fy, seq, invoice_date, due_date`, customer snapshot (`customer_*`, `billing_address`, `shipping_address`), `place_of_supply`, `seller_state_code`, `is_intra` (1 = CGST+SGST, 0 = IGST), `reverse_charge`, money columns (`subtotal` = Σ qty×rate of items, `discount_total`, `charges_total`, `taxable_total`, `cgst/sgst/igst/cess_total`, `round_off`, `grand_total`), `payment_method`, `payment_status pending|partial|paid`, `paid_amount` (= Σ inv_payments once issued), `notes, terms, template, design_override`, `seller_snapshot` (profile frozen at save), `ref_invoice_id/ref_reason` (credit/refund notes), `is_returned`, `is_deleted/deleted_at` (trash), `issued_at`, `source ui|api`. `UNIQUE(owner_role, owner_id, invoice_no)`.
- **inv_invoice_items** — lines: `kind item|charge` (charges = shipping/packing/other, taxed like lines), `name, description, hsn_sac, qty, unit, rate, disc_type pct|amt, disc_value, gst_rate, cess_rate` + computed `gross, discount, taxable, cgst, sgst, igst, cess, total`, `product_id, catalog_id`.
- **inv_payments** — receipts against an issued bill (`amount, method, paid_on, reference, note`).
- **inv_designs** — one row per owner: `template` + `settings` JSON (`Design` in `types.ts`).
- **inv_audit** — `action` (issued, edited, cancelled, trashed, restored, payment_added/removed, shared, returned, duplicated…), `actor_role/actor_id`, `summary`, `detail` JSON (reason, before/after totals).
- **inv_share_tokens** — unguessable 32-hex token per share link (`is_revoked`, `views`, `last_viewed_at`).
- **inv_counters** — `(owner, doc_type, fy) → last_no`. Incremented **inside the issuing transaction** (`allocateNumber`) → no duplicates.
- **inv_api_keys** — for P2's API: only the SHA-256 `key_hash` + `key_prefix`, `scopes`, `is_revoked`, `last_used_at`.

## Rules baked in
- **Types:** `tax_invoice (TX)`, `bill_of_supply (BS)`, `receipt_voucher (RV)`, `refund_voucher (RF)`, `credit_note (CN)`, `kacha (KB)` — `DOC_TYPES` in `types.ts` (`gst:false` = no tax at all).
- **Numbering:** `TX/2026-27/001` = prefix / financial year (1 Apr–31 Mar of the bill date) / running number, per owner + type + FY, prefix and digits configurable. Max 16 characters for GST types (checked on issue).
- **GST:** intra-state (`profile.stateCode === placeOfSupply`) → CGST + SGST (UTGST for UTs without legislature, `sgstLabel`); otherwise IGST; export (96) always IGST. Reverse charge: tax shown but left out of the grand total. GSTIN is validated for real (format, state code, mod-36 check character, PAN holder letter) in `gst.ts`; a valid GSTIN auto-sets the customer's state and place of supply. No external GST lookup.
- **Immutability:** drafts are free (autosaved to the browser and, every 6 s, to the DB). Issued bills change only through `saveInvoice(…, {id, reason})` (reason ≥ 3 chars, same FY and type, audit row with before/after) — or a **credit note** (`createCreditNote` drafts one that mirrors the bill). Cancel keeps the number. Trash/restore is a soft delete. Payments recompute `paid_amount`/`payment_status`.
- **Rates note:** the catalogue follows the Sept 2025 GST reform (mostly 0/5/18/40%); the UI always says *"Rates are reference only — confirm with your CA"* and flags `verify` items.

## Code map
| File | Role |
|---|---|
| `types.ts` | the whole contract: `Owner`, `DocType`/`DOC_TYPES`, `InvoiceInput`, `LineInput`, `Totals`, `OwnerProfile`, `InvoiceRow`, `InvoiceFull`, `InvoiceListItem`, `InvoiceFilters`, `Design`, `DocData` … (pure) |
| `money.ts` | pure maths: `calcLine`, `calcTotals`, `r2`, `amountInWords` (Indian system), `financialYear`, `formatInvoiceNo`, `paymentStatusFor`, `formatMoney` |
| `gst.ts` | pure: `GST_STATES`, `validateGstin`, `validatePan`, `stateFromGstinPrefix`, `isIntraState`, `sgstLabel` |
| `schema.ts` | zod: `invoiceInputSchema` (friendly messages + `path`), `profileSchema`, `productSchema`, `catalogSchema`, `paymentSchema`, `designSchema` |
| `templates.ts` | pure: `TEMPLATES`, `resolveDesign({template, saved, override, isAdmin})`, `presetDesign`, `templatesFor(isAdmin)` |
| `owner.ts` | `engineInvoicing()`, `adminInvoicing()` (pages), `resolveOwner()` (actions/route handlers — owner from the **session**, throws when the plan is below Ignite) |
| `queries.ts` | reads, all filtered by owner: `getProfile`, `getInvoice`, `getInvoiceByToken`, `listInvoices(owner, filters)`, `listCustomers/Products/Catalog`, `searchProducts`, `searchCustomers`, `getSavedDesign`, `getEffectiveDesign`, `listAudit`, `peekNextNumber` |
| `service.ts` | writes: `saveInvoice(access, raw, {id?, issue?, draft?, reason?, source?})` → `{ok,id,invoiceNo,status}` or `{ok:false,error,path}`, `addPayment`, `removePayment`, `setTrashed`, `cancelInvoice`, `setReturned`, `duplicateInvoice`, `createCreditNote`, `ensureShareToken`, `revokeShare`, `saveProfile`, `saveDesign`, product/customer/catalog rows |
| `actions.ts` | `"use server"` wrappers of the service (+ `searchProductsAction`, `emailInvoiceAction`) |
| `render.ts` | `docPropsFor(owner, full)` → `{data, design, qr, skyFonts}` for `<InvoiceDoc>`; `nextNumbers()` |
| `doc/` | `InvoiceDoc` (all designs), `SkyClassic`, `css.ts`, `qr.ts` (local UPI QR via `qrcode`), `build.ts` (`docFromFull`), `sample.ts`, `skyFonts.ts` |

**For P2 / staff panels:** build on `listInvoices(owner, filters)` (paged list with `overdue`), `getInvoice`, and `saveInvoice(access, body, {source: "api"})`. API handlers must authenticate the key from `inv_api_keys` and build an `InvoicingAccess` (`{owner, actor, allowed:true, plan, name}`) — never trust an owner from the request. To add **vendor/retailer** bill generators: extend `resolveOwner()` + add `…Invoicing()` page helper (owner `('vendor', id)`), reuse `pages/*` with their `invoicingBase()`; nothing else is owner-specific.

## Designs
`TEMPLATES` (presets of one renderer, token-driven): **modern, minimal, classic, bold colour, GST detailed, compact, A5 half-sheet, thermal 80 mm** + **`sky-classic`** (admin only; `templatesFor(false)` and `resolveDesign` and `saveDesign` all refuse it for others). Tokens: colours, Google body/heading fonts (loaded through a `<link>` only for the selected two), corner radius, paper, column show/hide, show logo/signature/bank/UPI QR/terms/notes/words/tax summary, header & footer text, watermark. Logo/signature are uploaded in the browser (resized, ≤ 400 KB data URL). Owner default = `inv_designs`; per-bill override = the **Design for this bill** select (`inv_invoices.template`, `design_override` JSON for API use).

### `sky-classic` — the owner's exact admin design
Ported 1:1 from the legacy PHP page (`SkyClassic.tsx` + `SKY_CSS`): 45rem × 63rem page, navy/cyan gradient header, corner-cut address pill, grid rows, bank block, terms, signature, same CSS values. Differences, all deliberate:
1. **Label:** `IGST` only for inter-state; intra-state shows `CGST` + `SGST` (UTGST) rows — the one requested change.
2. Legacy bugs fixed, not reproduced: totals are computed, amount in words works, no SQL, tax is not always IGST, long item lists continue on extra pages (≤ 4 rows keep the original one-page layout; the footer is bottom-anchored), the invoice date no longer renders reversed.
3. Cosmetic: `span2/span3` tags → `span-2/span-3`; FontAwesome icons → Lucide; title follows the bill type; price/amount text shrinks to stay inside the fixed legacy columns; header logo is the Sky mark + wordmark (or the uploaded logo) because `logo.png`/`lb.png` are not in the repo (`public/media/invoice/watermark.svg` is the 10 % watermark).
4. **Fonts:** the font-family names `Samsung Sharp Sans` / `SamsungOne` are kept; **Poppins** (Google `<link>`) is the fallback. To use the owner's files, drop `samsungsharpsans.otf` and `SamsungOne-400.ttf` into `public/fonts/invoice/` — `skyFontFilesPresent()` detects them and `@font-face` rules switch on automatically.

## Output
- **Print/PDF:** the bill page `/i/[token]?print=1` opens the browser print dialog (`@page` size per paper, `print-color-adjust: exact`, vector text; sky-classic zooms to A4 width). "Download PDF" everywhere = `shareInvoiceAction` (token) → that URL. No PDF library, no server rendering.
- **Share:** `/i/[token]` read-only (revocable, view counter). WhatsApp = `wa.me` deep link with the public URL; email = `emailInvoiceAction` → `features/email/emailjs.ts sendEmail` (development prints to the server console).
- **UPI QR:** generated locally with `qrcode` from `upi://pay?pa=…&am=<balance>` (only when the owner has a UPI id and a balance is due). PNG export of the preview is not built (print-to-PDF covers it).

## Plan gate
`planAtLeast(plan, "ignite")` (`owner.ts` → `planAllowsInvoicing`). Admin always allowed. The Engine nav item is added in `EngineShell`; the Admin item "Invoices" is in `AdminNav`.

## Bills from orders ("Create from orders") — migration `071_invoicing_orders.sql`
- **Where:** a card on `/engine/invoices/new` and `/admin/invoices/new` opens `components/OrderPicker.tsx` (a Sheet). Order detail (`/engine/orders/[code]`) has an **Invoice** button (→ `/new?orders=ID`) or a **Billed · TX/…** link; `/engine/orders` rows show a **Billed** badge (`billedMap()` in `orders.ts`).
- **Which orders:** entrepreneur = `order_list` rows containing at least one of their products (`order_items.product_id → product_list.eb_vendor_id`; covers storefront + marketplace; only *their* items are billed). Admin = marketplace + storefront orders (filter can add the MLM shop / everything). Other owner types have none yet (`scope()` in `orders.ts`).
- **Picker:** search (code/customer/mobile), status, date range, **Not yet billed / Billed / All**, multi-select. Actions: **One bill from N** (same customer; opens `/new?orders=1,2[&incl=0]` pre-filled and editable), **One bill each** (bulk runner: sequential `billOrderAction`, per-row ✔/✖ with link, "Bill again" confirm), **All unbilled** (every matching unbilled order except cancelled/returned, issue now or save as drafts).
- **Pre-fill (`buildBillFromOrders`):** customer name/phone/email/address from the order, state guessed from the address (`stateFromAddress`: state name → city → PIN circle), items with GST from `product_list.tax`, else the owner's saved product, else the catalogue (name match) — which also supplies HSN/unit. Order prices are treated as GST-inclusive by default (base = price ÷ (1+GST); toggle in the picker). Shipping (`sky_order_shipping`) becomes a charge line; an order-level discount (items + shipping − total) is spread over the lines. Paid orders → payment status paid with the mapped method. Cancelled orders are refused; returned orders carry a warning and the bill gets the *returned* flag.
- **Linking:** `inv_invoice_orders (invoice_id, owner, order_id)`, unique per `(invoice_id, order_id)`. `saveInvoice(…, {orderIds, confirmRebill})` checks ownership and refuses an order already on an active (draft/issued, not trashed) bill with `path:"rebill"` until the owner confirms. Drafts keep their links (autosave sends `orderIds`); `ordersOfInvoice()` restores them on resume.

## Customers v2 (migration 071)
`inv_customers` gained `business_name, tags, credit_limit, payment_terms_days, birthday, anniversary, preferred_template, source (bill|manual|import|order|lead)`; `inv_customer_addresses` holds extra shipping addresses.
- `/…/invoices/customers` — list (search, tag chips, outstanding per customer), **Add**, multi-select **Merge**, a duplicates banner (same GSTIN/mobile/name → one-click merge), **Import CSV** (matches GSTIN → mobile → email; invalid GSTIN is blanked with a note), **Export CSV** (`customers/export` route handler), **Add from orders & enquiries** (`promoteCustomers`: people behind the owner's orders and `sky_store_enquiries` become saved customers), `/engine/customers` redirects here.
- `/…/invoices/customers/[id]` — `CustomerForm` edits every field (GSTIN/PAN validation, several addresses, tags, credit limit, payment terms, birthday/anniversary, preferred design) next to bills, payments, orders, billed/received/**outstanding** and a **New bill** button. Picking a customer on a bill applies their payment terms (due date) and preferred design.
- Service: `saveCustomerFull`, `mergeCustomers` (moves bills + addresses, fills blanks, soft-deletes the rest), `importCustomers`, `promoteCustomers`; queries: `listCustomers` (with `outstanding`), `customerDuplicates`, `customerTags`, `getCustomerFull`, `getCustomerActivity`.
