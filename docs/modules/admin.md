# Admin — Sky Brand staff console

Staff-only panel for running the marketplace and the Business Engine. Login: `/admin/login` (dev account
`admin@skybrand.in` / `admin1234`, a `users` row with `user_type = 'admin'`).

## Files
| Path | What |
|---|---|
| `src/app/admin/login/page.tsx` | Sign-in (uses `adminLoginAction` from `features/auth/actions`). Outside the protected layout. |
| `src/app/admin/(panel)/layout.tsx` | Shell: permission-filtered sidebar, Ctrl/Cmd+K palette, bell, breadcrumbs, view-only banner. Enforces the module permission of the current path (`routeModule` in `modules.ts`, path from the `x-sky-path` header set by `src/proxy.ts`), blocks suspended staff, forces a password change when flagged. |
| `src/app/admin/(panel)/**/page.tsx` | One thin page per screen (list below). |
| `src/features/admin/queries.ts` | All admin reads (SQL). |
| `src/features/admin/actions.ts` | All admin writes. Each starts with `requirePermission(module, action)`, validates, writes, `revalidatePath("/admin", "layout")`, returns `{ ok, message, ts }`. |
| `src/features/admin/types.ts` | `ActionResult`, allowed enums (plans, doc/lead/meeting statuses, banner zones). |
| `src/features/admin/components/ActionForm.tsx` | `ActionForm` (submits through a transition, toasts the result, keeps typed values on errors), `SubmitButton`, `ConfirmButton` (two-click delete), `AutoSubmitSelect` (GET filters). |
| `src/features/admin/components/AdminUI.tsx` | `PageHeader`, `Panel`, `StatCard`, `Table`/`th`/`td`, `Pager`, `LinkTabs`, `Thumb`. |
| `src/features/admin/components/Charts.tsx` | SVG `AreaBarChart` (GMV line + order bars) and `StackedBars` (weekly sign-ups). |
| `src/features/admin/components/*Forms.tsx`, `ProductControls.tsx`, `EntrepreneurActions.tsx`, `DocumentReview.tsx`, `OrderStatusForm.tsx`, `AdminNav.tsx` | Client forms/controls per screen. |

## Screens → tables → actions
| Route | Tables | Actions |
|---|---|---|
| `/admin` | widget registry (`widgets.ts`) over order_list, eb_vendor_list, client_list, vendor_list, b_vendor_list, m_vendor_list, sky_payments, user_registrations, partner_leads, eb_messages, sky_chat_threads, sky_requests … | `saveMyWidgets` (hide/show cards per staff). KPI strip with 30-vs-30-day deltas + sparklines, needs-attention queue, system health, charts, activity, staff activity |
| `/admin/entrepreneurs` (+ `?q&plan&trial&verified&status&page`) | eb_vendor_list (+ products/revenue/site subqueries) | — |
| `/admin/entrepreneurs/[id]` | eb_vendor_list, user_websites, product_list, order_items, user_registrations, user_modules, user_advisors | `setEntrepreneurFlag` (verify/feature/activate), `changeEntrepreneurPlan` (plan, trial vs paid, end date), `extendTrial` (+N months) — the last two message the entrepreneur |
| `/admin/documents` (`?status=`) | user_registrations, registration_types | `updateRegistration` — approve/complete/reject (note required)/pending, registration number; sets `approved_at`; posts an `eb_messages` note |
| `/admin/products` (`?q&category&source&status&flag&page`) | product_list, product_image, category_list | `toggleProductFlag` (status/is_featured/is_trending/is_spotlight), `updateProductQuick` (price/MRP/stock), `deleteProduct` (soft: `delete_flag=1`), `createHouseProduct` (vendor_id & eb_vendor_id NULL, upload via `saveUpload`) |
| `/admin/orders` (`?status&source&q&page`), `/admin/orders/[id]` | order_list, order_items, order_status_log, order_tracking | `updateOrderStatus` — only moves allowed by `NEXT_STATUS`; writes `order_status_log.status` as the **numeric code string** (`"3"`), tracking id → `order_tracking`; COD delivered → paid |
| `/admin/banners` | banners | `saveBanner` (create/edit, image upload), `deleteBanner` |
| `/admin/categories` | category_list (`eb_vendor_id IS NULL`, `vendor_id = 0`) | `saveCategory`, `deleteCategory` (soft; blocked while products use it) |
| `/admin/business-types` | business_modules, user_modules | `toggleModuleFlag` (is_active/is_featured), `updateModule` |
| `/admin/plans` | subscription_plans, settings (`free_trial_months`, `trial_plan`) | `savePlan` (features = one per line → JSON array), `saveTrialSettings` |
| `/admin/meetings` (`?status=`) | eb_meetings, operations_advisors | `updateMeeting` (status, advisor, time; confirm/cancel messages the entrepreneur) |
| `/admin/messages` (`?u=<eb_vendor_list.id>`) | eb_messages | `replyMessage` (sender `team`, `staff_id = users.id`); opening a thread marks the entrepreneur's messages read |
| `/admin/leads` (`?interest&status&q`) | partner_leads | `updateLeadStatus` |
| `/admin/tutorials` | tutorials | `saveTutorial` (unique slug, thumbnail upload), `deleteTutorial` |
| `/admin/settings` | settings (always backtick `` `key` ``) | `saveSetting` (upsert), `deleteSetting` (core keys protected) |
| `/admin/newsletter` | newsletter_subscribers | `setSubscriberStatus` |


## RB — Staff, roles, permissions, audit, shell, dashboard, feature switches
Migrations `080_admin_rbac`, `081_admin_audit_flags`; seed `096_admin_rbac` (live-safe: roles, role permissions, feature switches, and **every existing `users.user_type='admin'` becomes an Owner**).

**Tables:** `sky_admin_roles` (role_key, name, is_system, `is_all` = every module incl. future ones), `sky_admin_role_perms` (role_id, module, can_view/edit/delete/export), `sky_staff_profiles` (user_id → `users.id`, role_id, mobile, is_owner, status active/suspended/invited, must_reset, invite_hash (sha256, token never stored), prefs JSON), `sky_staff_overrides` (per person per module per action: 1 grant / 0 deny / NULL inherit), `sky_staff_logins` (every sign-in attempt), `sky_audit_log`, `sky_feature_flags`. Legacy `users` is never altered; an admin user with no profile row (old install / migrations not run) keeps full access.

**Permission model** (`rbac.ts`, surfaced through the unchanged contract in `access.ts`): Owner flag, then role (`is_all` or its rows), then per-person overrides; anything but view is dropped if view is off. `can(module, action)` / `requirePermission(module, action)` (redirects to `/admin/forbidden`, `/admin/login?blocked=…` for suspended, `/admin/account?reset=1` for forced reset). Module catalogue, sidebar (`ADMIN_NAV`) and `routeModule(path)` live in client-safe `modules.ts` — **add your module key and nav entry there**; `access.ts` re-exports `ADMIN_MODULES`. The layout enforces `view` for the route's module, so every page is covered even without its own call; call `requirePermission` in pages/actions anyway (edit/delete/export).
Escalation rules (`staff/actions.ts`): nobody changes their own role/overrides/status; only an Owner changes an Owner; only Super admin/Owner changes full-access roles; you can only hand out permissions you hold yourself (roles, role assignment, overrides); last active Owner cannot be demoted/suspended; delete is blocked for Owners.

**Routes:** `/admin/staff` (list, filters, add via invite link or set password, CSV export), `/admin/staff/[id]` (tabs Access = role + override matrix, Profile + set password + delete, Sign-ins, Activity; suspend/reactivate, force reset, new invite link), `/admin/roles`, `/admin/roles/[id]`, `/admin/roles/new` (matrix, copy, delete), `/admin/audit` (+ `/export` CSV; filters person/module/action/date/text), `/admin/flags`, `/admin/account` (own password, details, access summary, sign-ins), `/admin/forbidden`, `/admin/invite/[token]` (public, outside the panel), `GET /api/admin/search?q=` (palette people/order search, per-type permission checked).

**Audit:** `import { audit } from "@/features/admin/audit"` → `await audit({ action: "plan.change", module: "plans", targetType: "entrepreneur", targetId: 5, detail: "spark → ignite", before, after })` (or `audit("order.status", "order:42", "Shipped")`). Reads the session itself, stores role, ip, user-agent, never throws. Never put secrets in before/after. `auditAs(actor, input)` for events with no session. Wired into: entrepreneur flags/plan/trial, documents review, products (flag, price/stock, delete, create), order status, banners, categories, plans, trial settings, meetings, leads, tutorials, settings (key only, never the value), staff/role/flag management, staff sign-in blocks, exports.

**Feature switches:** `import { flag } from "@/features/admin/flags"; if (await flag("market_chart")) …` (8 s in-memory cache, cleared on toggle; unknown key → fallback, default false). Register new ones with `INSERT IGNORE INTO sky_feature_flags (flag_key,label,description,enabled,scope,is_system)` in your seed. Seeded: market_chart (on), ai_assistant, ai_auto_reply, new_signups, maintenance_banner, advertising, notifications_email, webhooks_out, beta_features, staff_two_step_reminder (the last few are registered but only enforced where a module reads them).

**Dashboard widgets:** `widgets.ts` registry — add one entry `{ id, title, module, size: full|wide|half|third, order, Component }`; a server component with its own data. Shown only to staff who can view `module`; each staff member can hide cards (Customise).

**Palette:** Ctrl/Cmd+K or `/`. Pages come from the permitted `ADMIN_NAV`, quick actions are in the layout, people (customer, entrepreneur, vendor, retailer, network, franchise, staff) and orders are searched by id/e-mail/mobile/name and link to `/admin/users/[role]/[id]` with role = session role name (the User 360 page, CS). Admin-wide enforced modules for older feature action files: sales→products, sellerDesk→sellers, academy/webinars→academy, appConfig→settings, mlm*/→network, reviews/visibility→ads, influencers, messaging→messages, experts, seo, support (all `edit`).

## Notes
- Sidebar badges come from `sidebarCounts()` (pending orders, pending documents, requested meetings, unread messages, new leads).
- The activity feed runs five small queries and merges them in TS — the legacy tables mix collations, so one `UNION` fails.
- Known ambiguity: `eb_messages.staff_id` holds an `operations_advisors.id` in seeds/wizard welcome messages but a `users.id` for admin replies, so the thread shows every team message as "Sky team".
- Original panel works on existing tables plus `db/migrations/001` and `003`; RB adds 080–081 (see above).

- AU (workstream): Automation & AI lives in `/admin/automation`, see docs/modules/automation.md (module key `automation`, nav item in `modules.ts`, dashboard card in `widgets.ts`).

## LD — Leads, enquiries, documentation
Leads CRM, the enquiry engine and documentation management have their own docs: `leads.md` (CRM + the claim/assign contract for professional partners), `enquiries.md`, `docmgmt.md`. Nav: Leads, Enquiries, Documents (modules `leads`, `documents`).

## KA — Keywords + Advertising
`/admin/keywords` (module `keywords`) and `/admin/ads` (module `ads`) are in the nav (`modules.ts`); the missing `/admin/notifications` (module `messages`) item was added. Full spec, tables, serving contract and wiring: [keywords-ads.md](keywords-ads.md).

> **Staff v2** (login hours, position ladder, staff types, recorded staff chat, scoring, retention/backups, offices/GST, HR & security): see `staff-v2.md`. Staff rows are recognised only through `src/features/admin/staff/legacy.ts`.

## Staff sign-in security (Round 8, workstream S)
Full write-up: `docs/SECURITY.md` (findings), `docs/ADMIN_FIRST_LOGIN.md` (first password, secret address, env vars).
- **Routes:** `/admin/setup-password?token=` (public, one-time, 30 min; `setupPasswordAction`), `POST /api/admin/touch` (idle-timeout heartbeat), `POST /api/csp-report`. The sign-in page answers at `ADMIN_LOGIN_PATH` when set (proxy rewrites it to `/admin/login`; `/admin/login` and `/admin` then 404 for signed-out visitors). Use `env.adminLoginPath` / `toStaffLogin()` (lib/session.ts) for every staff redirect, never a literal `/admin/login`.
- **Tables (migration 120):** `sky_staff_tokens` (hashed setup/reset/invite tokens), `sky_auth_lock` (progressive lockout by `acct:<email>` / `ip:<addr>`), `sky_staff_devices` (known browser + network fingerprints).
- **Code:** `staff/invite.ts` (`createStaffInvite(staffId, kind)`, `finishStaffPassword`, `staffSetupLink`), `staff/lockout.ts`, `staff/defaultCredential.ts` (starter password detection/refusal), `staff/devices.ts` (new-device audit + e-mail), `staff/login.ts` (`authenticateStaff`), `components/IdleGuard.tsx`, `lib/{clientIp,safeRedirect,origin,ipAllow,adminPath,passwordPolicy,uploadSniff}.ts`, `scripts/admin-set-password.mjs`, `scripts/security-check.mjs`.
- **Rules:** staff passwords 12+ characters; staff session = JWT bound to browser family (`uh`) + signed `sky_act` idle stamp (12 h absolute, 30 min idle); Owner/full-access need TOTP in production; the seed starter password is refused in production once another super-admin exists.

## Hiring desk, role templates, panels and login types (Round 8)
Module `hiring` (`/admin/hiring`), role templates, panels, login types (`/staff/<slug>`), landing pages and per-person scope (office/city/team) are documented in `docs/modules/opportunities.md`. Developers register a new module with one line in `ADMIN_MODULES` + one in `ADMIN_NAV` (`src/features/admin/modules.ts`); `loadAccessFor` (rbac.ts) narrows permissions to the role's panel.
