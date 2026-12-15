# Staff & partner-staff platform v2 (`src/features/staffv2`, `src/features/admin/staff/legacy.ts`)

Extends the RBAC/staff base (`admin.md`) with login hours, a position ladder, staff types, recorded staff chat, scoring, retention/backups, offices/GST and HR/security extras. Nothing here replaces RB tables; it adds to them. Migrations **113–115**, seed **110**.

## 1. Staff login ("code vs DB") — the shared helper
The PHP system's `users` table is free-form: `user_type` can be `admin`, `Admin`, `staff`, `Manager`…; `status` is a tinyint **and** `is_active` is a varchar; passwords can be bcrypt, md5 or sha1.
`admin/staff/legacy.ts` (pure, no server-only) is the **only** place that decides who is staff:
- SQL fragments: `staffRowSql(alias)` (a row that may sign in to the console: any non-customer `user_type`), `staffActiveSql`, `activeStaffSql` (status=1 **or** yes-ish `is_active`), `adminTypeSql`.
- JS twins: `isActiveLegacy`, `isAdminType`, `isStaffType`, `hashKind`, `normaliseStaff`.
- `LOGIN_REASONS` / `reasonLabel`: every failure has a code, a staff-facing label and a message for the login page (`inactive` "account inactive", `outside_hours` "outside login hours", `holiday`, `on_leave`, `ip_blocked`, `suspended`, `invite_pending`, `shift_end`, `needs_code`…). Bad credentials never say which half was wrong.
- Rule for new code: **never write `users.user_type = 'admin'` or `status = 1` again** — use the helper. All existing filters (staff list/search, notifications audience, automation registry, leads, support, keywords, docmgmt, funding) were switched.

`admin/staff/login.ts → authenticateStaff(login, password, code, ip)`: find candidates → verify password (legacy hashes accepted; rehash only with `LEGACY_PASSWORD_UPGRADE=1`) → legacy active flag → `ensureStaffProfile` (auto-creates `sky_staff_profiles`: an admin-type row becomes an Owner profile, any other type gets the **Read-only analyst** role, audited) → profile status → `evaluateGate` (hours) → TOTP if on. Every attempt is written to `sky_staff_logins` with the reason.
`node --env-file=.env.local scripts/staff-doctor.mjs <email|username|id>` diagnoses a login (row, treated-as, active flag, hash type, profile, hours) without printing hashes; `DOCTOR_PASSWORD=… ` also checks a password.
`loadAccessFor` (rbac.ts) also auto-creates the profile, so a legacy row already holding a session gets one on its next request.

## 2. Login hours (`gate.ts`, `time.ts`, `/admin/staff-hours`)
All in **IST**, minutes since midnight (`end_min ≤ 1440`; overnight shifts are two windows). `evaluateGate(uid, ip)` runs at sign-in **and on every admin request** (`getStaffAccess().gate`; `requirePermission` + the panel layout redirect to `/admin/signed-out?why=`).
Order: Owner / break-glass / `hours_enforce=0` exempt → IP allow-list (`sky_staff_ip_rules`, exact, `1.2.3.*`, CIDR; scope staff→position→default) → approved leave → holiday (`sky_holidays`, per office) → one-off pass (`sky_staff_hour_passes`) → roster (`sky_staff_shifts`) → weekly rules (`sky_staff_hours`, first scope that has rows: **staff → type → position → role → default**) → 2FA state.
`ShiftWatch` (client, in the layout) counts down to shift end: banner at ≤ `hours_warn_min` (10) and a redirect to `/admin/signed-out?why=shift_end` at 0 (server enforces anyway). Also shows the 2FA set-up and break-glass banners.

## 3. Ladder, hierarchy, approvals (`hierarchy.ts`, `/admin/positions`, `/admin/desk`)
`sky_positions` (rank 1 most senior → 7 trainee; Owner is rank 0 via `is_owner`), `sky_staff_types` (below), `sky_staff_org` (position, type, office, **reports_to**, employee code, probation, skills). `loadOrg()` → `OrgGraph`: `superior(uid)` = explicit `reports_to`, else the nearest higher position in the same office, else the first Owner (unplaced people report to an Owner); `chainUp`, `reports(uid, deep)`, `isAbove`.
- Positions page tabs: Ladder (edit rank, parent, default role, `can_approve`, `can_take_over`, `can_break_glass`, `requires_2fa`, `desk_sections`), People (place someone: position/type/office/boss/code), Staff types, Approvals, Warnings & plans, Accountability, Rules (settings).
- **Approvals:** promote / demote / suspend / reinstate / move are *requests* (`sky_staff_changes`); only someone above both the requester and the subject (or an Owner) can decide (`decideChange`). Suspension also force-signs-out.
- **Escalation / overrides:** a position with `can_take_over` can take over a chat/loan/request of someone below (`takeOverChat`), recorded with a handoff note.
- **Accountability:** a manager's standing = own score × (1 − team weight) + team average × team weight (default 30 %). Warnings, probation and PIPs (`sky_staff_warnings`) count; `staff.score_refresh` auto-raises a warning below `at_risk_score`.
- **Desk layouts:** `/admin/desk` renders the sections in the person's position `desk_sections` (org, approvals, atrisk, team, queue, loans, followups, score, notices, training) plus leave request, change request, warnings, break-glass.

## 4. Staff types (`sky_staff_types`)
Seeded: `loan_agent` (queues: loans, commission %), `doc_agent` (documents), `care_agent` (chats, requests), `sales_agent` (leads), `accounts_agent` (requests, GST), `verify_agent` (verification, documents). Admins can add more on Positions → Staff types. Each has a default role (new roles seeded: loan_agent, documentation_agent, accounts_agent, verification_agent) and an optional **contact role** (`contact_role_key`): assigning a type syncs `staff_role_assignments`, so customers/entrepreneurs reach them through the existing privacy-safe contact registry (first name only, assigned on pick, recorded — `support.md`/`privacy.md`).
Loan agents: **Loan applications** panel on the desk — `claimLoan` takes an unassigned `sky_loan_applications` row (adds a member-visible event), then work continues in `/admin/lender-desk` (module `funding`, moved off `finance`; `funding/admin-actions.ts` now uses `requirePermission("funding","edit")`). Commission accrues in `sky_staff_commissions`.

## 5. Recorded chat (`work.ts`, `actions-work.ts`, `/admin/team-chat`)
- **Channels:** `sky_staff_channels` (dm / group / escalation) + members + `sky_staff_messages` (never edited or deleted). `ChannelView` polls every 4 s.
- **Customer chats** stay in the support module (`sky_chat_threads`); team chat adds on top: **case notes** (`sky_case_notes`, keyed by customer or chat, tags, pinned — the next agent sees every earlier note), **follow-ups** (`sky_followups`), **scheduled messages** (`sky_scheduled_messages`, sent by `staff.scheduled`), canned replies (existing), business-hours auto-reply and SLAs (existing support settings + `sla_chat_first_min`).
- **Escalation / handoff:** `raiseEscalation` creates an escalation channel with `buildHandoff()` context (who, last messages, earlier notes) to the superior; `respondEscalation` accept / take over / answer / decline / resolve. `askDownward` lets a superior ask a question. The `staff.sla_sweep` job auto-escalates chats with no first reply inside `sla_chat_first_min` (`auto_raised = 1`, once per chat).
- Closing a chat creates a one-time rating link (`/rate/[token]`, hash only stored) and notifies the member (`chatHooks.ts`).
- **Records** tab (permission staff → export): all staff conversations read-only + CSV; every open/export is audited.

## 6. Scoring (`scoring.ts`, `/admin/scoring`, `/rate/[token]`)
Metrics (`sky_score_weights`, editable on the Formula tab): response_time, resolution, csat, reopen, sla, notes, qa, attendance (each 0–100 against its target; lower-is-better ones inverted). Own score = weighted average of metrics that have data. Per-position targets (`sky_position_targets`). Reviews: customer (rating link), internal and QA (`sky_agent_reviews`). Persisted per month in `sky_agent_scores`; badges (`sky_badges` rules: min_score, top_n, min_csat, min_reviews) awarded into `sky_staff_badges`. Leaderboard, history, monthly report + CSV (`/admin/scoring/report`).

## 7. Retention & backups (`retention.ts`, `/admin/backups`, permission module `backups`)
Classes (`sky_retention_classes`, 30 days default, each switchable, days editable ≥ 7): chat_media (attachment links only), drafts, sessions (+ page views, used OTPs/resets), delivery_logs, tracking, temp_resolved. Targets are declared in code (`CLASSES`), tables missing from the DB are skipped. **Never purged** (listed in the UI, `EXCLUDED`): orders/payments/invoices/GST, loans and loan docs, KYC, audit log + seals + staff sign-in history, chat text/case notes/ratings, consents, commissions/warnings/reviews.
- `previewRetention()` = read-only counts (the dry run); `runRetention({mode})` logs to `sky_retention_runs`. Live mode first writes a **gzip NDJSON backup** (`storage/private/backups`, git-ignored, never a public path; row + sha256 in `sky_backups`), then deletes in chunks; if the backup fails nothing is deleted. Backup files expire after `backup_keep_days` (90).
- **Download:** `/admin/backups/download?t=<token>` — HMAC-signed, 10 minutes, bound to the signed-in person, needs `backups:export`, audited, download counter. With `dual_control=1` a second person must approve (`sky_export_requests`, `requestExport` / `decideExport`, one hour, single use).
- **Viewer** `/admin/backups/[id]`: read-only table view, e-mail/phone masked, audited.
- Jobs: `retention.run` nightly.

## 8. Offices & companies (`/admin/offices`, module `offices`)
`sky_companies` → `sky_company_gstins` (GSTIN validated with `invoicing/gst.ts`, state read from it, `invoice_prefix`, `next_invoice_no`, FY start) → `sky_offices` (company, GSTIN it invoices from, HQ). `invoiceSeries.ts → nextInvoiceNo(gstinId)` returns `PREFIX/2026-27/000042` atomically (row lock) — invoicing can call it per issuing GSTIN (not yet wired into `features/invoicing`). Tabs: Companies & GST, Offices, Org chart (tree by superior), History (searchable timeline over `sky_audit_log`).

## 9. HR & security extras (`/admin/staff-hr`, `actions-security.ts`, `seal.ts`)
- **Onboarding/KYC:** checklist (`sky_onboarding_items` / `sky_staff_onboarding`); documents go to `storage/private/staff-kyc` and open only through `/admin/staff-hr/kyc` (staff → export, audited).
- **TOTP 2FA** (`totp.ts`, RFC 6238, secret AES-GCM, recovery codes hashed, replay-safe): set up on `/admin/account` (`TotpSetup`); positions with `requires_2fa` get `twofa_grace_days` (7) then are redirected to set it up; sign-in asks for the code (`needCode`). Reset by someone above (`resetTotpFor`).
- **Sessions / forced sign-out** (`forceSignOut` → `sky_session_revocations`), leave (`sky_staff_leave`, approved by the superior, blocks login), shift roster, training modules + quiz (`sky_training_*`), access reviews (frozen snapshot, keep/reduce/revoke), notices with read receipts (`sky_staff_notices`).
- **Break-glass:** positions with `can_break_glass` can start owner-level access for `break_glass_minutes` with a mandatory reason; Owners are notified; `rbac.ts` honours the active `sky_break_glass` row; every action is audited; logged on the Security tab.
- **Masked PII:** staff list/detail show masked e-mail/mobile; "Show full details (logged)" needs staff → export and writes `staff.pii_reveal`.
- **Audit tamper evidence:** `seal.ts` chains hashes of new `sky_audit_log` rows into `sky_audit_seals` (job `audit.seal`, hourly). The Security tab verifies the whole chain and names the seal where rows changed. `audit.ts` itself is untouched; rows are never deleted.

## Tables (113–115)
`sky_companies`, `sky_company_gstins`, `sky_offices`, `sky_positions`, `sky_staff_types`, `sky_staff_org`, `sky_staff_hours`, `sky_holidays`, `sky_staff_hour_passes`, `sky_staff_ip_rules`, `sky_staffv2_settings`; `sky_staff_channels`, `…_channel_members`, `sky_staff_messages`, `sky_case_notes`, `sky_followups`, `sky_scheduled_messages`, `sky_escalations`, `sky_agent_reviews`, `sky_score_weights`, `sky_agent_scores`, `sky_badges`, `sky_staff_badges`, `sky_position_targets`, `sky_staff_warnings`, `sky_staff_changes`, `sky_staff_commissions`; `sky_retention_classes`, `sky_retention_runs`, `sky_backups`, `sky_export_requests`, `sky_staff_totp`, `sky_break_glass`, `sky_audit_seals`, `sky_onboarding_items`, `sky_staff_onboarding`, `sky_staff_leave`, `sky_staff_shifts`, `sky_training_modules`, `sky_training_records`, `sky_access_reviews`, `sky_access_review_items`, `sky_staff_notices`, `sky_staff_notice_reads`.

## Permissions
New modules (`admin/modules.ts`): `desk` (everyone non-owner gets view+edit via seed 110), `positions`, `offices`, `scoring`, `backups`, `funding` (copied from finance's grants for existing roles). Staff pages reuse `staff`. Sensitive actions: `backups:export` (download/view), `staff:export` (records, KYC, reveal PII), `backups:delete` (purge).

## Scheduler jobs (`staffv2/jobs.ts`, registered in `automation/jobs.ts`)
`staff.scheduled` (1 min), `staff.sla_sweep` (5), `staff.score_refresh` (60), `audit.seal` (60), `retention.run` (1440).

## Settings (`sky_staffv2_settings`, Positions → Rules)
`hours_enforce`, `hours_warn_min`, `sla_chat_first_min`, `sla_chat_resolve_min`, `team_weight`, `at_risk_score`, `auto_escalate`, `backup_keep_days`, `dual_control`, `break_glass_minutes`, `twofa_grace_days`, `attendance_grace_min`.

## Known gaps
Invoicing does not yet pick the series from `nextInvoiceNo`. Business-hours auto-reply and canned replies reuse the support module's own settings. Attendance is derived from sign-ins (no punch clock). Chat attachments in staff chat are text only.
