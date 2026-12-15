# Professional partner network (role `pro`)

CAs, lawyers, documenters, accountants, assistant managers, company secretaries, auditors, motivators, franchise consultants and influencer
managers are **businesses on Sky, not staff**. They pick enquiries, work cases, quote, and get paid. They have no admin authority, no access to
any other business's data, and never see a customer's phone or e-mail.

- Session role `pro` (`src/lib/session.ts`), id = `sky_pros.id`, partner code `PRO1001…`. Login/sign-up `/login?as=pro`, `/signup?as=pro`
  (e-mail, mobile or partner code; Google too). Pros are **not** a "program" (exempt from the one-program-at-a-time rule).
- Feature flag `pro_network` (seed 103) switches sign-up and the public pages off.

## Routes
| Route | What |
|---|---|
| `/pro` | Home: counts, "get verified faster" checklist, open cases |
| `/pro/leads` | Enquiries offered to this professional (first name, need text, city, budget band only) · pick / pass |
| `/pro/cases`, `/pro/cases/[id]` | Case: checklist, stage, private notes, files for the client, quotes, suggest-next professional, hand back |
| `/pro/messages`, `/pro/notifications` | Recorded business chat (`features/messaging`), bell inbox |
| `/pro/earnings` | Wallet, ledger, payout requests (UPI/bank encrypted) |
| `/pro/plan` | Plans and extra-credit packs (pay via `features/payments`) |
| `/pro/reviews`, `/pro/profile` | Client reviews (reply), profile, services, availability, verification papers |
| `/pros`, `/pros/ask`, `/pros/[code]` | Public directory, "ask Sky to find a professional", profile card (ask / review / complaint forms) |
| `/api/pro/file/[kind]/[id]` | Private file download (`deliverable` or `kyc`), ownership or `pros` permission checked, staff KYC views audited |
| `/admin/pros` (+ `/[id]`, `/export`) | Staff tabs: Applications, All professionals, Types & categories, Plans & credits, Chains, Money & payouts, Complaints, Performance, Rules |
| `/admin/franchise`, `/admin/b2b`, `/admin/b2c` | Chain management views (see below) |

## Tables (migrations 088–089, seed 103)
`sky_pro_types` (data-driven: stages + checklist JSON, registration label), `sky_pros`, `sky_pro_kyc`, `sky_pro_availability`, `sky_pro_services`,
`sky_pro_plans`, `sky_pro_subscriptions`, `sky_pro_credit_packs`, `sky_pro_credit_orders`, `sky_pro_settings`, `sky_partner_links` (chain between types),
`sky_pro_cases`, `sky_pro_case_tasks`, `sky_pro_deliverables`, `sky_pro_quotes`, `sky_pro_reviews`, `sky_pro_complaints`, `sky_pro_ledger`
(unique `pro_id, kind, ref_type, ref_id` so bookings are idempotent), `sky_pro_payouts`, `sky_pro_referrals`.
Private files: `storage/private/pro/{kyc,deliverables}` (git-ignored; served only through the download route).

## Enquiry flow and privacy
1. A customer (or guest) submits `/pros/ask` (or a pro's profile form) -> `createEnquiry` (`src/features/pros/enquiryAdapter.ts`, a thin wrapper over LD's
   `features/enquiries` API) stores the private columns on `sky_enquiries` (full_name/phone/email/details), scrubs contacts out of `need_text`, opens
   the CRM lead and offers it to eligible verified pros (type from `sky_enquiry_categories.partner_types`, area, accepting, open-case cap), by plan
   priority, rating and workload. "Ask this professional" sends it to that pro only (`directTo`).
2. The pro sees first name, redacted need, city/state, budget band, urgency. The offer cards are read with explicit column lists in the adapter and never
   select the private ones.
3. **Pick** (`pickEnquiryAction` -> LD `pick`) spends `sky_enquiry_categories.pick_credits` (plan quota + `extra`), LD opens the recorded chat and notifies the
   client; PR then opens the case with the type's checklist (`ensureCase`). Phones/e-mails stay redacted on both sides (`privacy/redact.ts`).
4. **Staff can assign** from LD's enquiry desk: the case appears on the pro's next panel request (`syncPickedCases` runs in `currentPro()`), so no hook registration is needed.
5. Hand-back (`releaseCaseAction` -> LD `release`) follows LD's refund window settings and re-offers the enquiry.

What PR adds on top of the engine: the partner row (`upsertPartner`, kept in sync on verify/plan/rating changes), monthly credits that follow the current plan
(`creditsFor` carries unused extras into the next month), the privacy-safe offer cards, and the case. `syncPlanQuota` mirrors the PR plans into
`sky_enquiry_plan_quota` when staff save a plan. `adminActions.saveCategoryMapAction` writes `sky_enquiry_categories.partner_types`.

## Money
Client pays Sky for an accepted quote -> staff press "Client paid" (`bookQuotePayment`) -> `earning` (+fee) and `commission` (-cut%, default 10%,
per-pro override) rows in `sky_pro_ledger`. The pro requests a payout (min 500, destination encrypted AES-GCM) -> staff approve / mark paid (a `payout`
row) or decline. Plan and credit-pack prices are computed server-side only (`handlers/pro_plan.ts`, `handlers/pro_credits.ts`, purposes `pro_plan`,
`pro_credits`); with no Razorpay keys the buyer sends an offline request and staff use Admin -> Support -> Payments -> "Mark paid", which activates it.

## Admin
Module key `pros` (view/edit/delete/export). Every page `requirePermission("pros","view")`; every action `requirePermission("pros", ...)` + `audit()`.
Verification: approve a KYC paper (or tick "verify without an approved paper"), then Verify; Reject/Pause need a reason the professional sees.
Types and the chain structure (`sky_partner_links`: documenter -> CA -> lawyer ...) are editable data. Rules tab: commission %, minimum payout,
payout hold days, auto-verify, review window. CSV exports: `/admin/pros/export?kind=pros|payouts|ledger`.

### Chains (`src/features/chains`)
- `/admin/franchise` (module `network`): list/filter/export `f_distributor_list`, detail with agreement dates, papers on file (ID numbers masked to last 4),
  approve / reject / pause, and editable territory (cities, states, pincodes), royalty %, monthly target, credit limit, deposit, agreement end.
  Only status and commercial-terms columns are written, never identity or login columns.
- `/admin/b2b` (`vendor_list`), `/admin/b2c` (`b_vendor_list` and `eb_vendor_list`) (module `sellers`): search, filter, pagination, CSV, pause/activate, retail verify.
- `ChainBar` links all chains with their headcounts.

## Events and notifications
`notifyTemplate` keys `pro.*` (13, in `notifications/templates.ts`); events `pro.applied`, `pro.verified`, `enquiry.offered`, `enquiry.picked`,
`user.registered`. `PanelBell` comes with `PartnerShell`. `inboxPath("pro")` = `/pro/notifications`.

## Wiring for others
- Call `expireSubscriptions()` (`features/pros/lifecycle.ts`) from the automation scheduler (it also runs when a pro opens the panel).
- Add `pro.*` events to the automation catalog if rules should react to them.
- No client-side "my professionals" page yet: clients download deliverables via the route and review/complain on `/pros/[code]` for their own cases.
- Pre-existing, outside this module: the public site header overflows horizontally at 390px (about 19px) on every `(site)` page.
