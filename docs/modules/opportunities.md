# Opportunities, hiring, HR desk and no-code roles (`src/features/opportunities`, `src/features/admin/roles`)

Round 8 workstream H. Two halves that share one admin area:
1. **Opportunities** — public job/internship/freelance/gig listings (Sky's own and entrepreneurs'), apply with a CV, a candidate "my applications" view, an Engine hiring pipeline per job, and the Sky HR desk (screening for companies that "Hire through Sky").
2. **No-code roles** — role templates, per-role landing page / scope / panel, login types ("doors") and people-by-invite, so a new kind of staff role works end to end without code.

Migrations `db/migrations/125_opportunities.sql`, `126_role_templates.sql`; seed `db/seeds/125_hiring_roles.sql`. (Do not confuse `sky_opportunities` with `sky_jobs`, the automation scheduler's table.)

## 1. Routes
| Who | Route | Notes |
|---|---|---|
| Public | `/opportunities` | ISR (120 s). Hero, client-side filter island (type, category, city/remote, company, search; URL updated with `replaceState`). JSON-LD `CollectionPage`. Also in the footer and `sitemap/pages` |
| Public | `/opportunities/[slug]` | ISR. JSON-LD `JobPosting` (not for the open-application "talent pool"; remote jobs carry `TELECOMMUTE` + `applicantLocationRequirements`). Apply form (`ApplyBox`) is a client island that prefills from `/api/me`, never `cookies()` |
| Candidate | `/opportunities/mine` | dynamic, signed-in members (shopper, entrepreneur, seller, …; not staff). Status bar, messages, interviews, history, withdraw |
| Guest | `/opportunities/track`, `/opportunities/track/[token]` | private link e-mailed after applying. `track` asks for an e-mail and always answers the same sentence (no account enumeration) |
| File | `GET /api/hiring/resume/[id]` | see §5 |
| Engine | `/engine/hiring`, `/new`, `/[id]` (board), `/[id]/edit`, `/[id]/a/[appId]` (candidate) | nav item "Hiring" in `EngineShell` |
| Admin | `/admin/hiring` (tabs `queue`, `mine`, `all`, `jobs`, `direct`, `closed`, `reports`, `settings`; `?job=` filter), `/admin/hiring/jobs/new`, `/jobs/[id]`, `/applications/[id]` | module `hiring` |
| Admin roles | `/admin/roles` (+ `/[id]` "Experience" panel), `/admin/roles/templates`, `/panels`, `/login-types`, `/people` | module `staff` (read) — edits need `staff:edit` |
| Door | `/staff/[slug]` (public sign-in page), `/admin/door/[slug]` (post-login router) | see §8 |

`robots.ts` disallows `/opportunities/mine`, `/opportunities/track`, `/staff/`; those pages are also `noindex`.

## 2. Tables (all new, nothing legacy touched)
`sky_opportunities` (the postings; `owner_kind` `sky|entrepreneur`, `owner_id`, `hire_mode` `sky|direct`, `status` `draft|pending|open|paused|closed|rejected`, slug with random suffix, pay, location, skills, `is_featured`, `posted_at`, `moderation_note`), `sky_job_applications` (candidate snapshot, `stage`, `visible_to_company`, `shared_at`, `hr_owner`, scores, `token_hash`, `resume_path`, `applicant_role/id` or NULL for guests), `sky_application_events` (history; `to_candidate`, `to_company` flags decide who sees each line), `sky_application_notes` (`scope` `sky|company`), `sky_application_messages` (`sender` `candidate|company|sky_hr`), `sky_interviews`, `sky_hiring_settings` (`skey`/`svalue`).

Role side: `sky_role_templates` (JSON permission sets), `sky_panels` (JSON module lists), `sky_role_meta` (role → landing route, scope kind, panel, template), `sky_login_types` + `sky_login_type_roles`, `sky_staff_teams`, `sky_staff_scopes` (person → office/city/team).

Memo tags added to `MEMO_TABLES`: `sky_opportunities`, `sky_hiring_settings`. Public lists/details use `memo()`; all per-person/company reads are uncached.

## 3. Hiring model
Stages: `applied → sky_screening → shortlisted → company_hr → interview → offer → hired`, plus `rejected` and `withdrawn`. The stage machine is the pure function `allowedMoves(app, job, actor)` in `core.ts`; `moveStage` is the only writer.

- **Direct** (`hire_mode=direct`): the company sees every applicant at once (`visible_to_company=1`) and runs the pipeline. Sky staff with `hiring:view` can read direct-hire candidates in the "Direct hires" tab (oversight, privacy requests) but cannot move them.
- **Hire through Sky** (`hire_mode=sky`, and every Sky-owned posting): applicants have `visible_to_company=0`. Sky HR assigns, screens, writes a private note and, on **Shortlist**, hands the candidate over (`visible_to_company=1`, `shared_at=NOW()`, plus an optional "Sky HR summary" event visible only to the company). From there the company runs the rounds. For Sky's own postings Sky HR also plays the company.
- Interview times are IST wall-clock strings (`datetime-local`, parsed/printed with `Asia/Kolkata`); rejecting or withdrawing cancels scheduled interviews.
- Company notes (`scope=company`) are never visible to Sky or the candidate; Sky notes (`scope=sky`) never to the company or the candidate. The company only sees messages from `shared_at` on. Pre-hand-over events have `to_company=0`.
- Notifications use the existing `notify()` with topic `general` (no new topic): candidate on every move/message/interview; company on new applicant (direct), hand-over, candidate messages, withdrawals; HR (assignee or all `hiring:edit` staff) on new screening work. Guests get e-mail with their private link.

## 4. Posting rules (Engine)
- Moderation is on by default: a new posting is `pending` until staff approve in `/admin/hiring?tab=jobs` (approve / send back with reason / pause / close / feature). Editing title, summary, description, requirements or perks of an **open** post sends it back to `pending` (it leaves the public list until re-approved); `hire_mode` is locked once the post has applicants. Sky's own postings are staff-created and go live directly.
- Live-post limit per plan (pending + open + paused count; drafts and closed are free): Spark 1, Ignite 3, Ascend 8, Summit 20, Titan 40, Empire 100. "Hire through Sky" needs Ignite or above (`sky_screening_min_plan`). All editable at `/admin/hiring?tab=settings` (`sky_hiring_settings`: `moderate_posts`, `limit_<plan>`, `sky_screening_min_plan`, `sla_screening_hours`).
- Plan gating uses `planAtLeast` from `features/home/planRank`.

## 5. Apply flow and CV handling
`applyAction` (`actions.ts`): honeypot field, rate limits (per IP and per e-mail), one application per person per job, consent checkbox, CV optional but validated (extension pdf/doc/docx **and** magic bytes, 5 MB). Files are stored under `privateRoot()/hiring/resumes/<jobId>/<random>.<ext>`, never under `public/`.
`GET /api/hiring/resume/[id]` serves a CV only to: the candidate themself (member session), the owning company after hand-over (or from the start for direct hires), Sky staff with `hiring:view` within their scope (audited). Everyone else gets 404. Headers: `attachment`, `nosniff`, `no-store`, CSP sandbox.
Guests: a random token is e-mailed; only its sha256 is stored (`token_hash`). Re-applying or requesting the link again rotates it. Anyone holding the link can see that one application (stated on screen).
Privacy: `eraseCandidateAction` (`hiring:delete`) deletes the row, events, notes, messages, interviews and the CV file.

## 6. Isolation (what was tested)
Every company query joins `j.owner_kind='entrepreneur' AND j.owner_id=<session id>` and `a.visible_to_company=1`; a posting or candidate that is not yours (or not yet handed over) is a 404, including the CV URL. Verified with three entrepreneur accounts, a shopper, a guest, the Owner and a custom-role HR user (see the report in the workstream hand-off).

## 7. Sky HR desk (`/admin/hiring`)
Queue = Sky-screened applicants in `applied`/`sky_screening`, oldest first with the screening promise (`sla_screening_hours`), "Mine", all candidates, postings, direct-hire oversight, closed, **Reports** (applications, funnel, average time to first HR action, time to hire, SLA breaches, per HR person, per company — Sky-screened work only) and **Settings**. Permissions: `view` read, `edit` act, `delete` erase candidates, `export` is reserved (there is no report download yet). **Scope**: a person whose role scope is office/city/team sees only candidates of postings in that city/office/team (remote postings are open to all cities). Scope is enforced **only inside the hiring desk**; other admin modules ignore it.

## 8. No-code roles
- **Registry (for developers)**: one line in `ADMIN_MODULES` and one in `ADMIN_NAV` (`src/features/admin/modules.ts`) — the role editor, panel picker, templates and landing-page choices (`LANDING_CHOICES`) all read the registry. Server actions call `requirePermission("<module>", "<action>")`.
- **Templates** (`sky_role_templates`): data only — HR (Sky hiring desk), Processing unit team, Group/Team lead, Franchise manager, Stock handler, Loan agent, Documentation agent, Support, Content editor, Finance. "Create this role" copies one into `sky_admin_roles` + `sky_admin_role_perms` + `sky_role_meta`; any role can be saved back as a template. The escalation rule holds: you can only hand out access you hold. No accounts or passwords are seeded.
- **Role meta** (`/admin/roles/[id]` → Experience): landing route (the page the person lands on when the role has no dashboard view; applied in `admin/(panel)/layout.tsx`), scope kind, and panel.
- **Panels** (`sky_panels`): a module pick-list. `loadAccessFor` (rbac.ts) zeroes permissions for modules outside the person's panel (Owners and break-glass are exempt), so the nav, the route guard and `requirePermission` all agree. A role's panel is its own `panel_id`, else the panel of an active login type that lists the role.
- **Login types** (`/staff/<slug>`): a branded sign-in page that reuses the normal staff login (same password check, 2-step, hours, rate limits; `ADMIN_ALLOWED_IPS` honoured), then routes through `/admin/door/<slug>`: allowed role → the type's landing route; other role → a plain message, they keep their own role's access (a door grants nothing). The door URL is public and sits outside `ADMIN_LOGIN_PATH`, which is flagged in the UI.
- **People & invites**: `inviteWithRoleAction` creates the `users` row (random unusable hash) + `sky_staff_profiles` (`invited`) + scope, then calls `createStaffInvite(uid, "invite", { by })` from `admin/staff/invite.ts` (workstream S). The person gets the set-password e-mail; the admin also sees the link once. Teams (`sky_staff_teams`) and per-person scope can be edited in the same page.

## 9. Known limits
- Scope is enforced only in the hiring desk.
- Editing text of an open posting takes it offline until re-approved (by design; turn moderation off in Settings to disable).
- Interview times have no time-zone picker (IST).
- Candidate CVs cannot be re-uploaded after applying; candidates message instead.
- E-mail goes through the shared `sendMail` (dev: logged, prod: SMTP settings); no calendar invites.
