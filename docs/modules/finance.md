# Finance books — billing, returns, ITR, balance sheet (workstream FB)

One bookkeeping engine serves **Sky Brand's own books** (`/admin/finance`) and **entrepreneurs on plans priced up to ₹8,999** (`/engine/books`). Code: `src/features/books/*`. DB: migration `090_finance_books.sql`, seed `104_finance_books.sql` (additive, `INSERT IGNORE`; no legacy column touched).

Everything tax-related is an **estimate — verify with a CA**. The sentence is a config row (`disclaimer`) shown on every estimate, report and calendar.

## Owner model
`(owner_role, owner_id)`: Sky Brand = `('admin', 0)`; entrepreneur = `('entrepreneur', eb_vendor_list.id)`. Every `sky_books_*` row carries it. The owner is **always derived from the session** (`src/features/books/owner.ts`), never from a form field.

| Helper | Use |
|---|---|
| `engineBooks()` | `/engine/books` pages. Returns `allowed:false` + `lockedWhy` (`plan` / `flag`) → upgrade screen, never data |
| `adminBooks(need)` | `/admin/finance` pages — `requirePermission("finance", need)` |
| `resolveBooks(need)` | server actions (staff: permission check; entrepreneur: eligibility) |
| `booksContext(need)` | route handlers (returns `null` instead of redirecting) |

### Who gets books (eligibility)
`planEligibility(plan)`: the plan exists in `subscription_plans` (`plan_type='eb_vendor'`, active), is **not** `contact_only` (`sky_plan_details`), `plan_price <= sky_books_config.max_plan_price` (**8999**) and `planRank >= 1`.
Spark → Summit pass. Titan (16,999), Empire (contact-only) and Enterprise (99,999) see a "talk to the finance team" screen. Admin can change the ceiling in `/admin/finance/rates`. Flag `books_member` (scope engine, seeded on) switches it off for all members.

## Tables (migration 090)
`sky_books_config` (key/value: `max_plan_price`, `reminder_days`, `disclaimer`) · `settings` (tax profile, `lock_date`, entry counter, `company_id` for admin) · `coa_template` (70 accounts, scope all/admin/member) · `accounts` (per owner copy; `sys_key` is how code finds them) · `parties` · `banks` (each backed by an asset account) · `journal` + `lines` (double entry; `post_key` unique per owner = idempotent auto-posting) · `entries` (day-book rows) · `bills` · `returns` · `tds` · `rates` (dated) · `due_rules` · `deadlines` · `filings` + `filing_items` + `filing_events` + `checklists` + `files` · `statements` (saved snapshots) · `fy_close`.

Journal rules: entries are **never edited** — a mistake is reversed (`reverseJournal`). `lock_date` blocks posting on/before a date (auto-posting and year close bypass with `skipLock`). `is_closing` entries are excluded from P&L. `fy` = start year (2026 = FY 2026-27).

## Routes
Both trees share `BooksRouter` (`src/features/books/BooksRouter.tsx`), so every page below exists under `/engine/books/<x>` and `/admin/finance/<x>`.

| Path | What |
|---|---|
| `/` overview | KPIs, income-vs-expense chart, upcoming due dates, setup prompts (opening balances, unposted bills, unbilled orders) |
| `entries` | Day book: income / expense (GST split, ITC), customer receipt, supplier payment, transfer, capital, drawings. `?new=<kind>` |
| `bills` | Supplier bills, pay, TDS section, ageing totals |
| `parties`, `parties/[id]` | Customers/suppliers with ledger (invoicing customers are mirrored on first auto-post) |
| `banks` | Bank / cash / UPI / wallet accounts with live balances |
| `returns` | Register: books returns + invoicing credit notes + marketplace `seller_returns` ("Add to books"); settle (refund / adjust) |
| `gst` | GST summary (output, input, GSTR-3B working table by month) + set-off entry + embedded GSTR-1/3B sheets from invoicing reports |
| `tds` | TDS deducted by us (deposit with challan) / deducted from us (credit); rates from the dated table |
| `calendar` | Returns calendar: GST monthly/quarterly, TDS, advance tax, ITR, ROC; mark filed / not applicable; "Start filing" |
| `filings`, `filings/[id]` | ITR manager + other returns: status pipeline, document checklist with upload, filed acknowledgement upload, history, Sky CA hand-off |
| `tax` (`?filing=`, `?fy=`) | Old vs new regime + presumptive 44AD/44ADA calculator, advance-tax schedule; saves onto a filing |
| `reports` (`?r=`) | pnl, bs, cf, tb, ledger, daybook, gst, parties, aging; Excel/CSV; print = "Save as PDF"; `?r=saved` snapshots |
| `accounts` (`?tab=`) | chart · opening balances · journal (with reverse) · manual entry |
| `close` | Financial-year close / reopen + lock date |
| `settings` | Tax profile (PAN, GSTIN, filing frequency, TDS, audit, presumptive, regime) |
| **admin only** `revenue` | Platform revenue by purpose and plan from `sky_payments` (wallet top-ups / creator funds shown separately as held, not revenue) |
| `payouts` | Payout liabilities (pro payouts, MLM withdrawals, creator earnings, ad refunds, staff commissions) |
| `refunds` | Refunds & returns register (payments refunded, ad-balance refunds, shop returns) |
| `oversight` | Every client's filings with status filters + docmgmt tax cases (for CA partners) |
| `rates` | `max_plan_price`, reminder days, disclaimer, dated rates table + add-a-rate form |

API: `GET /api/books/export?r=<report>&fy=&from=&to=&asOf=&account=&compare=&format=csv|xls` (session owner; staff need `finance.export`) · `GET /api/books/file/[id]` (owner or finance staff; files live in `storage/private/books/<filingId>/`).

## Auto-posting (`autopost.ts`)
`syncBooks(owner)` runs on the overview, the "Post now" button and the `books.sync` job. Idempotent via `post_key`:
- `inv:<id>` issued invoices (sales/services, GST out by head, round-off, credit notes → sales returns, receipt vouchers → customer advances; reverse-charge skips tax lines) · `invpay:<id>` invoice payments · reversals when a bill is cancelled/deleted or a payment removed.
- Admin: `pay:<id>` / `pay:<id>:refund` from `sky_payments` by purpose (`PURPOSE_ACCOUNT`; `ad_wallet`/`influencer_campaign` go to liabilities) and `payout:*` from paid pro payouts, MLM withdrawals, creator ledger (fee → other income), ad refunds, staff commissions.
- Member: what the entrepreneur paid Sky (plans, ads, …) as an expense, with GST credit when GST-registered.
It reads other modules' tables and never edits their code.

## Returns calendar & reminders
`sky_books_due_rules` (dated; annual rules use `month_offset` as year offset) + the owner's profile → `sky_books_deadlines` per FY (`syncDeadlines`). Periodic returns that fell due before the books were opened are skipped. Job `books.reminders` (every 12 h) notifies via `notify()` (topic `account`, `dedupe`/`once` per due date) at `reminder_days` (7,3,1,0) and when overdue; admin reminders go to staff with finance view. `emitEvent`: `books.filing.filed`, `books.filing.ack`.

## ITR manager
Filing = client name/PAN/type, FY, form (suggested by entity + presumptive), status pipeline (`collecting → preparing → review → ready → filed → verified → closed`, plus `on_hold`), due date, ack no., tax payable/paid/refund, checklist (from `sky_books_checklists`: salaried / business / presumptive / company / GST / TDS / advance tax / ROC / other), private files, filed acknowledgement. Entrepreneurs can **ask a Sky CA**: `requestCaCase` creates a docmgmt case (`ITR`, `GST_RETURN`, `TDS_RETURN`, `ROC_ANNUAL`) and links `doc_case_code`. Staff see all filings in `oversight` and can update any filing (audited); the client is notified when staff mark it filed/verified.

## Tax rates (all in DB, dated)
`sky_books_rates`: income-tax slabs (old / new, FY 2024-25 and from 2025-04-01 Budget 2025 slabs, rebate, standard deduction), surcharge, cess, 44AD/44ADA parameters, advance-tax minimum, TDS sections. For each (group, regime, band, key, lower bound) the row with the latest `effective_from <= asOf` wins (`tax.ts → ratesInForce`). `taxCalc.ts` is pure (runs in the browser while typing): slabs, 87A rebate + marginal relief, surcharge + marginal relief, 4% cess, presumptive minimums, advance-tax schedule. The server **recomputes** before saving to a filing. Not modelled: capital gains at special rates, AMT, 234A/B/C interest, relief u/s 89, most exemptions.

## Server actions (`actions.ts`, one set for admin and engine)
Sync, settings, lock date · entry create/void · bill create (default TDS rate from the section)/pay/void · party save/archive · bank/account add · opening balances · manual journal · journal reverse · return record (typed name becomes a party)/settle/void/marketplace-return add · TDS received/deposit · GST set-off · deadline status · filing create/update/item status/add item/upload/CA case/save computation · year close/reopen · save statement · admin: add rate, save config. Staff actions write `audit()` (`books.*`); `delete`-type actions need `finance.delete`.

## Scheduler
`books.sync` (60 min) and `books.reminders` (720 min) — rows in seed 104, handlers in `automation/jobs.ts` → `books/jobs.ts`.

## Wiring done outside this folder
`admin/modules.ts` (nav "Finance & books" under module `finance`; the `/admin/finance` EXTRA_ROUTE already existed) · `engine/shared/EngineShell.tsx` ("Books & tax" in Run) · `automation/jobs.ts` (two handlers).

## Known gaps / next
- Auto-posting is pull-based (on view, "Post now", hourly job); invoicing/payments code is not hooked.
- No bank-statement import / reconciliation; bank accounts cannot be archived from the UI.
- GSTR-1/3B sheets come from the invoicing reports (issued bills), not from day-book entries.
- No TDS return (24Q/26Q) file generation or Form 16 production; TDS tracker is a working register.
- PDF = browser print of the statement; Excel is the HTML-workbook format used by invoicing exports.
- Rates can be added/superseded but not deleted from the UI (history is kept on purpose).
- Fixed assets have no depreciation schedule (use a manual journal).
