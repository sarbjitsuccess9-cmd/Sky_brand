# Customer-360, support desk, sessions & insights (`src/features/users360`)

Staff find anyone on the platform, see everything about them in one place, act on it, and read how the business is trading. Migration **083**, seed **098**.

## Routes
| Route | What | Permission |
|---|---|---|
| `/admin/users` | Find anyone: user id, registered e-mail, mobile (digits), name, business, member code, order code. Searches every user type (customer, entrepreneur, B2B vendor, retailer, network, franchise, staff). Order code resolves to the buyer, the store owner, the product sellers and (network orders) the member. | `users360` view |
| `/admin/users/[role]/[id]` | The 360 page. `role` = `customer\|entrepreneur\|vendor\|retailer\|network\|franchise\|admin` (`staff` accepted). Header card with masked contact + reveal buttons, tabs, action sidebar. `?tab=` one of: overview, profile, plan, orders, payments, inventory, enquiries, chats, support, sessions, documents, wallet, funding, learning, notifications, audit, timeline. | `users360` + the role's own module |
| `/admin/users/[role]/[id]/export` | `?format=json\|csv` full data export (secrets dropped, KYC masked). Audited. | `users360` export |
| `/admin/insights` | Orders, GMV, signups, active users, plan revenue (est. MRR), category and state split, user-type split, signup cohorts (retention heat table), funnel. Range 7d / 30d / 90d / 12m, channel filter, deltas vs the previous period. | `dashboard` view |
| `/admin/support/desk` | One-screen desk for a live call or chat: find the person, see a compact card, copy a canned reply (Alt+1..9), file a request to the right team. `/` focuses search. | `support` |
| `POST /api/track` | Visit beacon (see tracking). | public |

**Inventory** = the seller's / entrepreneur's own products, stock and movements: stock pills (low = 5 or fewer, out), movements built from sold order lines, returns and staff corrections (`sky_stock_movements`), reorder rules.

## Tables (083)
`sky_sessions` (one visit: sid, who, device/browser/os, country/region, hashed IP, referrer host, landing path, page count, duration), `sky_page_views` (path, entity type/id, duration, kind), `sky_user_notes` (staff notes + tags, pin), `sky_user_state` (suspended flag + reason + by whom), `sky_session_revocations` (force-logout cut-off time per account), `sky_user_admin_log` (every staff action and every sensitive reveal: who, what, reason, target, time), `sky_wallet_adjustments`, `sky_user_merges` (duplicate records), `sky_stock_movements` (manual stock corrections).
Seed 098: settings `track_enabled`, `track_retention_days`; five more canned replies.

## Actions (`actions.ts`, all `"use server"`, all audited)
note / remove note / tag, change plan (`sky_plan`, legacy enum via `legacyPlanEnum()`; emits `plan.changed`), extend trial (`plan.extended`), suspend / reactivate (reason required), **force sign-out** (writes a revocation; `getSession()` rejects any token issued before it), password reset link, send notification (`notification.staff_sent`), wallet adjustment (network members, through MLM `adjustWallet` so it appears in the ledger as "adjustment"), record duplicate, stock correction, **reveal** (sensitive value, one KYC/ID/bank column from a whitelist, a document file, or the original text of a recorded chat message), **anonymise** (typed confirmation `ANONYMISE <id>`; refused while there are open orders or a wallet balance; legacy rows are scrubbed, never deleted).
Each action checks `requirePermission()` for `users360` plus the module it touches (`plans`, `finance`, `messages`, `products`, or the role's module). Writes go to `sky_user_admin_log` and to RB's `audit()` (`users360.<action>`). If the log write fails the action fails.

## Privacy rules kept
- Contact details are masked in the header and every list; **Reveal** asks for a reason, shows the value for 30 s, and is audited. Aadhaar, PAN, bank and key values are never rendered raw anywhere else and never logged.
- Business chat is shown as recorded (redacted body). "Show original" is a reveal. Opening a thread is logged (once per 10 min).
- Export drops secrets and masks KYC.

## Tracking (privacy by design)
`Beacon.tsx` (mounted once in the root layout) posts `{t:"pv"}` on each page and `{t:"dur"}` via `sendBeacon` on leave. Server (`track/server.ts`): skips staff, bots, `Do-Not-Track` / `Sec-GPC`, a `sky_notrack` cookie, the setting `track_enabled=0`, and `/admin /api /_next` style paths. Stores a **salted IP hash only** (no raw IP, no query string), device/browser from the user agent, country/region from CDN headers, cookie `sky_sid` (30 min idle). Page views before sign-in are attributed to the account at login. Entity (product / store / order) is read from the path. It never touches `sky_view_hits` (the visibility ranking).
Retention: `track_retention_days` (default 180, 30..730). The app purges opportunistically every ~6 h; for a fixed schedule run `node --env-file-if-exists=.env.local scripts/cs-retention.mjs [days]` daily (cron or the automation scheduler).

## Wiring done outside this folder
- `src/lib/session.ts` + `src/lib/sessionRevoke.ts`: `getSession()` returns null for a token older than the account's revocation.
- `src/app/layout.tsx`: `<TrackBeacon />`.
- `src/features/admin/modules.ts` `ADMIN_NAV`: Trading insights, Find anyone (User 360), Support desk.
- `src/features/admin/components/Charts.tsx`: `LineSeriesChart`, `StackedSeriesChart`, `HBarList`, `FunnelChart` (append-only).

## Known limits
- Hard page loads in headless browsers may not report duration; real browsers do via `pagehide`.
- Plan revenue is an estimate from current plan prices, not payment ledger.
- Wallet ledger notes from the old seed show broken characters (legacy data).
