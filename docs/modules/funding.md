# Funding & loans

One implementation shared by every panel. A member applies for a business loan, a Sky agent calls them, staff tag eligibility,
request documents, assign a lender and record the decision. Everything is in `src/features/funding/`.

## Routes
| Route | Who | Notes |
|---|---|---|
| `/engine/funding` | entrepreneur | theme `light` |
| `/seller/funding` | vendor + retailer | theme `seller` (Phoenix variables, follows dark mode) |
| `/network/funding` | network member | theme `dark`; nav link + phone tab in `MlmShell` |
| `/franchise/funding` | franchise owner | theme `light`; "Funding & loans" pill in `PartnerShell` (`fundingHref`) |
| `/admin/lender-desk` | staff | tabs: Applications (`?app=ID` = detail), Leads, Lender partners, Loan products |
| `/admin/lender-desk/export` | staff | leads CSV (`?eligibility=`); masked ID numbers only |

Pages are thin: `<FundingPage theme="..." />` (server) -> `getFundingMember()` + `getFundingView()` -> `FundingPanel` (client).

## Code
- `types.ts` statuses, labels, timeline mapping, view types. `core.ts` member identity per role, audit log `logEvent`, `notifyMember`.
- `queries.ts` member view + Lender desk reads. `actions.ts` member actions. `admin-actions.ts` staff actions (every one re-checks `requireRole("admin")`).
- `crypto.ts` AES-256-GCM (`v1.iv.tag.data`), key = sha256 of `FUNDING_ENCRYPTION_KEY` (preferred) or `SESSION_SECRET`. `decryptSensitive()` is server-only and unused by the UI; the full Aadhaar/PAN never reaches a browser or a log.
- `components/` `FundingPanel` (status, timeline, doc requests, message box, products), `ApplyWizard` (5 steps), `theme.ts`.

## Rules
- One open application per member: `sky_loan_applications.is_open` is 1 while open and NULL when finished; the unique key `(member_role, member_id, is_open)` enforces it.
- `rejected` and `not_eligible` (and `closed` with "didn't work out") set `reapply_after = today + 15 days`; the member sees the date and cannot apply before it. A member withdrawal closes without a wait.
- Pipeline: submitted -> agent_call -> eligibility_review -> eligible | not_eligible -> documents_requested -> documents_received -> approved | rejected -> disbursed | closed. Approved/disbursed need lender + amount. Uploading every requested document moves `documents_requested` to `documents_received`.
- Notifications: entrepreneurs get an `eb_messages` row from the team, B2B/retail sellers a `seller_notifications` row (`kind='funding'`, link `/seller/funding`); network and franchise have no inbox, so the Funding page message box (unread badge) is the notification.
- Uploads go through `saveUpload(file, "funding")` (public `/uploads/...` URL with a random name; swap storage.ts for private storage before production).

## Tables (migration `061_funding.sql`, seed `081_funding.sql`)
- `sky_lenders` lender partners: name, contact, phone, email, logo, notes, `is_active`; `login_email` / `password_hash` reserved for a future lender login.
- `sky_loan_products` editable, indicative loan cards (title, blurb, min/max amount and tenure, indicative rate, badge, sort, active). Seeded with working capital, inventory finance, MSME term loan.
- `sky_loan_applications` one row per application: `member_role`+`member_id` (entrepreneur eb_vendor_list, vendor vendor_list, retailer b_vendor_list, network m_vendor_list, franchise f_distributor_list); business basics; `purpose`, `amount_requested`, `tenure_months`; `turnover_json` (6 monthly figures); contact phone/email; `aadhaar_masked/last4/enc` and `pan_masked/last4/enc`; `consent_at`; `status`; `eligibility` tag; `is_open`; `assigned_agent` / `assigned_staff_id` (users.id); `lender_id`; `amount_allotted`; `decision_note`; `decided_at`; `reapply_after`.
- `sky_loan_documents` application-time uploads (`source='application'`) and agent/lender requests (`source='request'`, title/note, `requested_by`, `file_url`, status requested/uploaded/accepted/rejected, `review_note`).
- `sky_loan_messages` member <-> agent/lender/system thread; `member_read_at` / `staff_read_at` drive the unread badges.
- `sky_loan_events` audit trail; `member_visible` decides whether the member sees the entry in "What's happened so far".
- `sky_loan_leads` one lead per application with the eligibility tag and `shared_lender_id` / `shared_at` for the future lender login.
