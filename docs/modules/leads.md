# Leads CRM + enquiry engine (workstream LD)

Everyone who asks Sky something lands here as a **lead** with an owner and a response clock. Needs that a professional can serve
(GST help, trademark, agreements…) are also **enquiries**: they are shown to eligible professionals as an anonymous card, and are
assigned **only when a professional picks one**. Documentation cases are in `docmgmt.md`; the enquiry engine in depth is in `enquiries.md`.

| What | Where |
|---|---|
| Leads CRM | `src/features/leads/` (`core.ts` capture/score/assign/sweep, `queries.ts`, `actions.ts`, `components/`) |
| Admin pages | `/admin/leads` (Pipeline, All leads, Follow-ups, Reports, Rules & sources, Add & import), `/admin/leads/[id]`, `/admin/leads/export` |
| Enquiry engine | `src/features/enquiries/` — public API in `index.ts` |
| Admin enquiries | `/admin/enquiries` (list, Partners & credits, Categories & rules), `/admin/enquiries/[id]`, `/admin/enquiries/export` |
| Public form | `/enquire` (`?category=gst`, `?ref=pro:ca-name`) |
| Tables (migration 087, seed 102) | `sky_leads, sky_lead_stages, sky_lead_sources, sky_lead_tags, sky_lead_activities, sky_lead_tasks, sky_lead_scoring_rules, sky_lead_assign_rules, sky_lead_views`; `sky_enquiries, sky_enquiry_categories, sky_enquiry_offers, sky_enquiry_picks, sky_enquiry_partners, sky_enquiry_plan_quota, sky_enquiry_quota, sky_enquiry_settings, sky_enquiry_events` |
| Permissions | module `leads` (view/edit/delete/export) for both CRM and enquiries |
| Switches (`flag()`) | `lead_auto_assign`, `lead_auto_score`, `lead_sla_alerts`, `enquiry_engine`, `enquiry_auto_offer` |
| Jobs | `leads.sweep` (every 15 min: legacy sync, SLA breach alerts, follow-up reminders) and `docs.sweep` (hourly; also runs the enquiry sweep: expire offers/enquiries, re-offer) |
| Events emitted | `lead.created`, `lead.stage_changed`, `lead.assigned`, `lead.sla_breached`, `enquiry.posted`, `enquiry.offered`, `enquiry.picked`, `enquiry.released` |

## Leads CRM

* **Capture from anywhere:** `import { captureLead, captureLeadSafe } from "@/features/leads/core"` — `captureLead({ name, email, phone, source, message, city, interest, sourceRef, … })`
  dedupes by e-mail or last-10-digits of the phone within 180 days (repeat → `dup_of`, not dropped), scores it, auto-assigns an owner by rule
  (round-robin on fewest open leads, region preference) and notifies staff. `captureLeadSafe` never throws — use it inside other features' actions
  (already wired into the partner form, the support contact form and the enquiry engine).
* **Legacy sources are synced, not duplicated:** `partner_leads`, call-backs, guest chats, ad enquiries and webinar guests are pulled in by `syncLegacyLeads()` (idempotent, `source_ref`).
  Moving a lead's stage mirrors to the legacy `partner_leads.status`, so the old dashboard count still works. Deleting a synced lead leaves a tombstone so it does not come back.
* **Pipeline:** stages are editable (`sky_lead_stages`: new → contacted → qualified → proposal → won/lost); drag cards (handle on desktop, a "move" select on phones); won asks for a value, lost asks for a reason.
* **Rules:** scoring rules (field/op/value → points), assignment rules (source/interest/region → staff pool), SLA minutes per source. All editable under *Rules & sources*.
* **Everything else:** activities (call/e-mail/WhatsApp/meeting set the first-response time), follow-up tasks with reminders, tags, merge, bulk actions, CSV import (repeats tagged) and export, saved views, reports (funnel, source, owner, speed to first reply).
* Every write is `requirePermission("leads", …)` + `audit()`. Staff see full contact details (this is the Sky team's own CRM); nothing here is exposed to other businesses.

## Enquiry engine — the contract for professional partners (PR)

Design rules (enforced in code, see `anonymise.ts`):

1. **Non-owners see only the first name, the need text (phone numbers / e-mails scrubbed with `redactContacts`), category, city/state and the budget/urgency bands.** Full name, phone, e-mail and the `details` field never leave `sky_enquiries` for a partner — `listFor`/`getFor` do not select them.
2. **An enquiry is assigned only when a professional picks it** (`pick`), or when Sky staff force-assign it from `/admin/enquiries/[id]` (free, audited). There is no auto-assignment.
3. **Contact opens only after the pick, and only through the recorded business chat** (`openBusinessThread`, requester → partner). Phones and e-mails are never shown across businesses.
4. A pick costs **1 credit** from the partner's monthly quota (plan quota + extra). Releasing within the refund window (`refund_hours`, default 24) refunds it and re-offers the enquiry.

Partner identity is `{ role, id }`; the professional role is **`"pro"`** with `id = sky_pros.id`. Everything is imported from one place:

```ts
import * as Enquiries from "@/features/enquiries";   // server-only
```

| Call | What it does |
|---|---|
| `upsertPartner({ role:"pro", id, name, type, categories?, states?, cities?, planKey?, rating?, maxOpen?, active? })` | Register / refresh the partner's eligibility profile. **Call on sign-up, plan change, rating change, suspension** (`active:false`). `type` is the profession (`ca`, `lawyer`, `accountant`, `documenter`, `company_secretary`, …) and must be allowed for the category. Empty `categories/states/cities` = anywhere. `planKey` maps to `sky_enquiry_plan_quota` (free 3, basic 10, growth 30, elite 100 picks a month; admin-editable). |
| `listFor(partner, scope?)` → `PartnerCard[]` | The partner's marketplace: `scope` `"offered"` (open, pickable), `"picked"` (their cases) or `"all"`. Cards are anonymous (see above) and carry `canPick`, `blockedReason`, `credits`, `expiresAt`, `threadId`. |
| `getFor(partner, enquiryId)` → `PartnerCard \| null` | One card; `null` unless it was offered to or picked by that partner. |
| `pick(enquiryId, partner)` / `claim(...)` (alias) → `{ ok:true, threadId, credits } \| { ok:false, error }` | The claim/assign call. Transactional (`FOR UPDATE`): checks the offer, the partner's open-case limit and credits, charges the credit, marks the enquiry `assigned`, withdraws other offers when `max_picks` is reached, opens the recorded chat with the requester (when they have an account), moves the CRM lead to *qualified*, notifies the requester, emits `enquiry.picked`. Errors are plain sentences to show as-is. |
| `decline(partner, enquiryId)` | "Not for me" — the offer is marked declined and the engine can offer it to someone else. |
| `release(enquiryId, partner, reason?)` → `{ ok, refunded }` | Give a picked enquiry back (re-offered; credit refunded inside the refund window). |
| `creditsFor(partner)` → `{ period, quota, extra, used, remaining }` | This month's credits (row created from the partner's plan on first use). |
| `grantCredits(partner, n)` | Add extra credits (e.g. after the partner buys a credit pack). |
| `onAssigned(hook)` | Register a hook run after a successful pick: `({ enquiryId, code, partner, requester, category }) => Promise<{ threadId? } \| void>`. PR uses it to create its own case row / task from the enquiry; return `threadId` to override the chat. Hook errors are logged and never undo the pick. |
| `createEnquiry({ category, need, name, phone?, email?, owner?, city?, state?, budgetBand?, urgency?, source?, sourceRef? })` | Post a need from any feature (professional profile pages, venture pages, product pages). Creates the enquiry, the CRM lead, auto-offers to the best eligible partners (`offer_to`, default 5) and returns `{ ok, id, code, offered }`. `source`: `enquiry`, `pro_enquiry`, `venture_enquiry`, `product_enquiry`, `store_enquiry`. Pass `directTo: { role:"pro", id }` ("ask this CA") to offer it to that professional only; `partnerRole` (default `"pro"`) and `maxPicks` (1–5) are also accepted. |
| `offerTo(enquiryId, partner)`, `autoOffer(enquiryId, n?)`, `eligiblePartners(enquiry)`, `closeEnquiry(id, status, reason)` | Staff / engine helpers (admin UI uses them). |

Notifications to professionals go through `notify()` with link `/pro/leads` — PR owns that page. Budget keys: `under_5k, 5k_25k, 25k_1l, 1l_5l, above_5l, not_sure`; urgency keys: `now, this_week, this_month, exploring`.

**Hand-over notes for PR:** `src/features/pros/enquiryAdapter.ts` currently talks to the enquiry tables directly (marked TODO(LD)) — switch it to the calls above; do not write to `sky_enquiry_*` yourself. Pro plans → `upsertPartner({ planKey })` and `sky_enquiry_plan_quota` (admin can edit quotas at `/admin/enquiries?tab=setup`). A professional's *documentation cases* are assigned through `assignCase(caseId, { kind:"pro", id }, actor)` from `@/features/docmgmt/core`; the protected file route lets the assigned pro open that case's files.

## Gotchas
* `sky_enquiries.full_name/phone/email/details` are private — never add them to a partner-facing query.
* The enquiry codes are `ENQ-xxxxx`; lead codes are plain ids. CRM leads created from an enquiry carry `source_ref = "enquiry:<id>"`.
* The sidebar "Leads" badge still counts `partner_leads` with status new (legacy), which the sync keeps in step.
