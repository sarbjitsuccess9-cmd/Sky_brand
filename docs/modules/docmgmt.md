# Documentation management (workstream LD)

A **case** is one filing / registration / return for one client (an entrepreneur or a shopper), with a checklist of papers, private files, notes, reminders and a status.
The Engine's filing form (`user_registrations`) is mirrored one-to-one, so nothing in the old flow changes.

| What | Where |
|---|---|
| Code | `src/features/docmgmt/` — `core.ts` (create/status/assign/items/files/notes/reminders/sweep), `queries.ts`, `actions.ts` (admin), `clientActions.ts` (client), `files.ts` (private storage), `types.ts`, `components/` |
| Admin | `/admin/documents` tabs: Filings (the original review queue), Cases, Types & checklists, Templates, Reminders & renewals, Reports; `/admin/documents/cases/[id]`; `/admin/documents/export` (CSV) |
| Client (Engine) | `/engine/documents` ("Where your filings stand" + start a repeat filing), `/engine/documents/cases/[code]` (step tracker, upload each paper, advisor messages, download finished papers) |
| Files | stored in `storage/private/doccases/<case>/…` (git-ignored), served only by `GET /api/docmgmt/file/[id]`: the owning client (current version), staff with `documents` view, or the professional the case is assigned to. Versions are kept; staff can see old ones. |
| Tables (087/102) | `sky_doc_types, sky_doc_checklist, sky_doc_cases (unique registration_id), sky_doc_case_items, sky_doc_files, sky_doc_notes, sky_doc_events, sky_doc_reminders, sky_doc_templates` |
| Permissions | module `documents` (view/edit/delete/export) |
| Switches | `doc_cases` (whole feature in the sweep), `doc_client_uploads` |
| Events | `document.case_created`, `document.case_status` (payload: caseId, code, from/to, type, userRole, userId) |
| Job | `docs.sweep` hourly → `runDocSweep()` |

**Status pipeline:** new → collecting (papers) → review → filing → done (+ on_hold, cancelled). When every required paper is in, a case moves to *review* and staff are told; a rejected paper sends it back to *collecting* with the reason. *Done* is refused while required papers are missing or need a fix.
**Mirror:** `mirrorRegistration(registrationId)` is called by the Engine apply action and the admin filing review; `syncRegistrations()` lazily backfills older filings (throttled). Filing pending/approved/completed/rejected ⇄ case new/filing/done/on_hold; marking a case *filing* or *done* updates the filing too. Mirror-driven changes do not send a second notification.
**Renewals & repeats:** types carry `renewal_months` or a `recurrence` (monthly/quarterly/yearly). Finishing a case sets `renewal_due_at`; the sweep queues a renewal reminder inside `remind_days_before`, opens the next case for repeating types (GST/TDS returns, ITR…), nudges clients once a week about missing papers, and flags overdue cases.
**Templates:** plain text with `{{client_name}} {{business}} {{date}} {{case_code}} {{type}}`; open a case, pick one, copy.
**E-signature:** the fields (`esign_required/status/provider/ref/signed_at`) are stored and editable but no signing provider is connected yet.
**For professionals (PR):** `assignCase(id, { kind:"pro", id }, actor)` makes a `pro` the assignee; they can then open that case's files via the file route and get a `documents` notification linking `/pro/cases`. Use `setItemStatus`, `uploadCaseFile` (actor `{ kind:"pro", id }`), `addNote`, `setCaseStatus` from `core.ts` to act on a case.
