# Programs, smart onboarding & app settings

## Programs (one at a time) — `src/features/programs`, `/programs`
A person (matched by **normalised email** or **last-10-digit phone**) is in ONE program: shopper (`client_list`), business (`eb_vendor_list`),
B2B seller (`vendor_list`), retail seller (`b_vendor_list`), network (`m_vendor_list`), franchise (`f_distributor_list`).

| Table (migration 053) | Purpose |
|---|---|
| `sky_program_memberships` | One row per account: `person_key` (lower email, or `tel:<10 digits>`), `email`, `phone_key`, `role`, `account_id`, `status` (`active` / `left` / `purged`), `joined_at`, `left_at`, `purge_after` (= `left_at` + 15 days), `recovered_by` + `note` (agent restores). Unique on (`role`, `account_id`). |

| File | Role |
|---|---|
| `programs.ts` | Labels, blurbs, homes, `normEmail/phoneKey/personKey`, `alreadyRegistered(role)` message. Pure. |
| `queries.ts` | `recordMembership()` (called by every `create*` in `src/features/accounts`), `membershipsFor()`, `markLeft/markActive`, `setAccountActive()` (the table's own on/off flag — legacy rows are never deleted). |
| `lookup.ts` | `activeProgramFor(email, mobile)`: membership rows first, then the account tables (so PHP-era accounts count too). |
| `actions.ts` | `switchProgramAction` (leave current → switch old account off, keep data 15 days, redirect to the new program's sign-up with details pre-filled via the 30-min httpOnly `sky_prefill` cookie; going **back** within 15 days switches the old account on and goes to login), `checkProgramAction` (wizard live check, rate-limited). |
| `components/ProgramsView.tsx`, `ProgramNotice.tsx` | `/programs` page UI (confirm Sheet) and the "You're already registered with the … program — please log in to continue." notice. |

Enforced in: password sign-up (`signupAction`), Google sign-up (callback → `/login?error=google_program`), and the Engine wizard (`submitWizardAction` + live check on the contact step + a banner when signed in with another program).

**15-day rule:** `node --env-file-if-exists=.env.local scripts/purge-left-programs.mjs [--dry]` deletes app-owned rows (seller_*, eb_*, bookings, enrolments — list in the script) of memberships past `purge_after` and marks them `purged`. Not scheduled: run it daily from cron / Task Scheduler. Legacy PHP rows stay (switched off); shopper orders are never deleted. Recovery = an agent (set `recovered_by`/`note`; restoring rows is manual for now).

## Business-type suggestions — `src/features/business/suggest.ts`
Client-side weighted ranking over the cached list: name (10) > keywords + `synonyms` (6) > sector (3) > description (1); exact / prefix / inside-word / typo matches (≤1–2 letters, `ph`≈`f`), all words must match. Used by the wizard idea step (dropdown + "Sounds like" chips under the idea field) and the `/business` search dropdown. `sky_business_types.synonyms` (migration 053, seeded by `073`) is merged into a card's `keywords` in `business/queries.ts`. Add words by editing that column.

## App settings (DB-controlled) — `src/features/appConfig`, Admin → App settings
Table **`sky_app_config`** (`key`, `value` JSON, `description`, `updated_by` = `users.id`, `updated_at`). Schemas/defaults/editor metadata live in `schema.ts` (invalid or missing → default). `getAppConfig()` is cached per request; `isFeatureOn("leadgen")` for flags.

| Key | Controls | Wired into |
|---|---|---|
| `announcement` | on, text, link, tone | `AnnouncementBar` in `SiteHeader` |
| `maintenance` | site, app, message, until | `(site)/layout.tsx` maintenance screen (staff pass through, see a red notice); `app` flag via the API |
| `app` | min/latest version, Play/App Store links | `GET /api/app-config` (Capacitor shell) |
| `flags` | leadgen, mlm_shop, supply, live_chat, funding, mlm_builder, upcoming_sales, gateways | `isFeatureOn()` — other features should check their flag |
| `support` | phone, email, WhatsApp, hours | header utility strip, `/support` contact card (override older `settings.support_*`) |
| `tabbar` | 3–5 tabs (href, label, icon, center) | `MobileTabBar items=` |
| `hero_slides` | home hero override (empty = built-in) | exposed in the API; the home hero can read `getAppConfig().hero_slides` |

`GET /api/app-config` returns the public subset (CORS `*`, cached 30 s). To add a setting: schema + default + `CONFIG` entry in `schema.ts`, optional seed row, read it with `getAppConfig()`.
