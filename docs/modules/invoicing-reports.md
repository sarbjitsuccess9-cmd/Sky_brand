# Invoicing — All bills, reports, recurring, API

Builds on the invoicing core (`docs/modules/invoicing.md`, migration `066_invoicing.sql`). This module adds migration
`067_invoicing_reports.sql` and lives in `src/features/invoicing/reports/`. Owner model: `(owner_role, owner_id)` — entrepreneur now,
`('admin', 0)` = company, sellers later. Plan gate: **Ignite and above** (`planAtLeast(plan, "ignite")`); lower plans see a blurred preview + upgrade (`ui/UpgradePreview.tsx`). Staff always allowed.

## Routes
| Route | What |
|---|---|
| `/engine/invoices` | **All bills**: animated KPI cards, charts, filters, table, "Who owes you" ageing, trash |
| `/engine/invoices/reports?r=gstr1\|gstr3b\|liability\|sales\|collection\|ledger` | Reports (period: FY / quarter / month / from–to) with CSV, Excel, print |
| `/engine/invoices/reports/recurring` | Recurring schedules (pause / delete) + how to run the script |
| `/admin/invoices`, `/admin/invoices/reports[/recurring]` | Same screens for the company (`admin/0`). Staff toggle **All owners** (read-only list across owners with owner name; `?all=1`) |

Pages are thin: `BillsData.tsx` / `ReportsPage.tsx` (server) → `ui/BillsDashboard.tsx` / `ui/ReportsView.tsx` (client). Filters live in the URL (`filters.ts`), so views are shareable and the back button works.

## Status chips
Derived in SQL (`sql.ts → STATUS_SQL`): `cancelled > draft > returned > paid > overdue > partial > issued`. Overdue = issued, unpaid/partial and `due_date < today`.
Money rules (`REV_SIGN_SQL`): only issued, non-returned bills count as revenue; credit/refund notes subtract (unless the original is marked returned, to avoid double-counting); drafts and cancelled never count.
Pending = Σ(total − paid) of issued, non-returned sales docs not fully paid. Ageing buckets = days since due date (bill date when none): 0–30, 31–60, 61–90, 90+.

## Filters (page and API share `filters.ts`)
`q` (customer / bill no / GSTIN / mobile) · `gstin` · `product` (any line name) · `status` (all, draft, issued, paid, partial, overdue, cancelled, returned) · `pay` (pending, partial, paid) · `ret` (returned, kept) · `docType` · `fy` (2026 = FY 2026-27) · `year` · `month` · `week` (ISO) · `from` / `to` · `min` / `max` · `customerId` · `trash=1` · `all=1` (staff) · `sort` (date, no, customer, amount, due, balance) · `dir` · `page` · `size` (5–200). Saved presets (`inv_filter_presets`) store the filter query string.

## Actions (`reports/actions.ts`, zod + owner-scoped; payment / trash / return / duplicate / credit note / share reuse `service.ts`)
`recordPayment` (partial OK) · `bulkMarkPaid` · `setReturned` · `trashBills` / `restoreBills` · `purgeBills` (trash only, `confirm: true`, UI asks to type DELETE) · `duplicateBill` / `creditNoteFor` (draft, then opens the editor) · `shareBill` (copies `/i/<token>`) · `sendReminders` (EmailJS `sendEmail`, skips paid / no email / reminded within 24 h) · `prepareReminder` + `logWhatsappReminder` (wa.me link) · `savePreset` / `deletePreset` · `quickSearch` (Ctrl/⌘+K) · `createRecurring` / `toggleRecurring` / `deleteRecurring`.

## Tables (migration 067)
`inv_filter_presets` · `inv_reminders` (log per bill/channel) · `inv_recurring` (template bill, frequency weekly/monthly/quarterly/yearly, start/end, `next_run`, `mode` draft|issue, `due_days`) · `inv_recurring_runs` (UNIQUE `(recurring_id, run_date)` → idempotent).

## Reports (`reportQueries.ts`, generic `ReportDoc` shape in `reportTypes.ts`)
GSTR-1 style summary (B2B, B2C large, B2C small state × rate, rate-wise, state-wise, HSN/SAC, credit notes, documents issued) · GSTR-3B totals (3.1, 3.2, 4 placeholder, 6.1) · tax liability by month · sales register · payment collection (by method / day / every receipt) · customer ledger (bills, payments, running balance, opening balance). Figures come from the saved bill totals. ITC isn't tracked, so 3B net tax = tax on sales. Working summaries, not filed returns.
Exports (`export.ts`, no dependency): CSV (RFC 4180 quoting, UTF-8 BOM, formula-injection guard) and Excel-compatible `.xls` (HTML tables, text columns forced to text). Print: Print button uses a print stylesheet that shows only the report.

## Recurring bills
Create from All bills → row menu → **Repeat on a schedule**. Then run (not scheduled automatically):
```bash
node --env-file-if-exists=.env.local scripts/invoicing-recurring.mjs          # create everything due up to today
node --env-file-if-exists=.env.local scripts/invoicing-recurring.mjs --dry    # preview
node --env-file-if-exists=.env.local scripts/invoicing-recurring.mjs --date=2026-12-31 --owner=entrepreneur:201
# daily cron:  5 6 * * *  cd /app && node --env-file=.env.local scripts/invoicing-recurring.mjs
```
It copies the template bill (items and totals) per due date (month-end safe, max 24 catch-up bills per schedule per run), allocates the next number from `inv_counters` when `mode = issue`, and finishes a schedule after `end_date`. Running twice never double-bills.

## REST API — `/api/invoicing/*`
Auth: session cookie, or `Authorization: Bearer <key>` (SHA-256 checked against `inv_api_keys`, scopes `read,write`). Always scoped to the caller's owner. Staff may add `?owner=entrepreneur:201` or `?owner=all` (read-only). Rate limit: 120 requests/min per owner (`src/lib/rateLimit.ts`), 429 + `Retry-After`. Success `{ "data": …, "meta"?: { page, size, total, pages } }`; errors `{ "error": { "code", "message" } }` (401 `unauthenticated`, 402 `plan_required`, 403 `forbidden`/`read_only`, 404, 422 `invalid`, 429 `rate_limited`).
| Endpoint | Method | Notes |
|---|---|---|
| `/invoices` | GET | List with all filters above + `page`, `size`; `format=csv\|xls` downloads (≤10 000 rows, `ids=1,2` for a selection) |
| `/invoices` | POST | Create draft, or issue with `"issue": true`; body = invoice input (`types.ts → InvoiceInput`) |
| `/invoices/:id` | GET | Bill with lines, payments, seller block, summary row |
| `/invoices/:id` | PATCH | `{ "action": "return"\|"unreturn"\|"trash"\|"restore"\|"cancel", "reason"? }` |
| `/invoices/:id` | DELETE | Moves to trash |
| `/payments` | GET / POST | List (`invoiceId`, `from`, `to`) · record `{ invoiceId, amount, method, paidOn, reference?, note? }` (partial OK) |
| `/customers` | GET / POST | `q`, paging · create/update |
| `/products` | GET / POST | `q`, paging · create/update |
| `/stats` | GET | `{ kpis, charts, ageing }` for the same filters |
| `/reports` | GET | `report=gstr1\|gstr3b\|liability\|sales\|collection\|ledger`, `fy`/`quarter`/`month`/`from`/`to`/`customer`, `format=json\|csv\|xls` |
Cookie-session writes also check that `Origin` matches the host.
