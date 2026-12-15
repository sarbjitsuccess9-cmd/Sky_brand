# Admin-generated leads in every lead generator (workstream LG)

Sky staff bring leads in (one, pasted, or CSV), choose who may see them, and members handle them inside the **existing lead generator**
(`/engine/leadgen?tab=sky`, `/seller/leadgen?tab=sky`). Open on **every plan** — the "Leads from Sky" tab is not gated by the free month / Summit / credits rule.

| What | Where |
|---|---|
| Admin pages | `/admin/leadgen` (Batches, Audience sets, Delivery log, Analytics, Daily limits & members), `/admin/leadgen/new`, `/admin/leadgen/[id]`, CSV `/admin/leadgen/export?kind=leads\|log` |
| Engine | `src/features/leadgen/admin/core.ts` (create/send/distribute/claim/decline/sweep), `audience.ts` (targeting + remembered sets), `queries.ts`, `actions.ts` (`"use server"`, admin), `types.ts` (client-safe) |
| Admin UI | `admin/components/` — `BatchComposer`, `Targeting` (live count), `LeadFields` (single + CSV), `BatchTools`, `SetupForms` |
| Member side | `sky/queries.ts`, `sky/actions.ts`, `components/SkyLeadsClient.tsx`; tab wired in `components/LeadgenPage.tsx` |
| Tables (migration 110, seed 108) | `sky_lg_batches, sky_lg_leads, sky_lg_offers, sky_lg_log, sky_lg_audiences, sky_lg_audience_members, sky_lg_caps, sky_lg_member_settings` |
| Permissions | module `leads` (view / edit / delete / export) — same as the CRM |
| Switch | `flag("leadgen_admin_leads")` (default on): off = nothing is sent, members don't see the tab |
| Job | `leadgen.batches` (every 10 min, `automation/jobs.ts` → `runBatchSweep`) |
| Events | `leadgen.batch_sent`, `leadgen.offers_sent`, `leadgen.lead_claimed`, `leadgen.lead_converted` |
| Notifications | `notify()` topic `leads`, link `…/leadgen?tab=sky` — one message per member per batch run (dedupe per day); reminders by staff |

## Flow
1. **Batch** (`createBatch` + `addLeads`): title, assignment mode, contact policy, expiry, caps on/off, optional category / city matching, optional schedule.
   A lead needs a name, a phone or e-mail, and a need or category. Bad CSV rows are skipped with a reason; repeats inside a batch are dropped.
   Single lead fields and CSV (`name,phone,email,city,state,category,need,budget,brief,notes,assign_to`) can be used together. More leads can be added later; on a live batch they go straight to the same audience.
2. **Audience** (`Targeting`): *everyone matching* the filters (member type, plan tier, business category, business type, state, city) · *the last user set* · a *saved set* · *only people I pick*. Hand-picked members are always included in filter mode. Live "N members will receive this".
   Every send **freezes the exact member set** (`sky_lg_audiences` + `_members`) — that is "the last user set". Save it by name from the batch page, pin/delete in *Audience sets*.
   B2B sellers have no state/city on file, so state/city filters skip them (category = shop type, type = b_type).
3. **Hand-out mode**: `claim` (first come, up to N members per lead; the rest are *withdrawn*) · `round_robin` (one member at a time: fewest leads today, then longest wait; decline or no accept within `accept_hours` → next member) · `fixed` (named member per lead via `assign_to` = `entrepreneur:201` or e-mail, else the first hand-picked member; ignores caps).
4. **Caps**: `sky_lg_caps` leads per member per day by tier (spark 2, ignite 3, ascend 5, summit 8, titan 12, empire 20, vendor 3, retailer 3 — editable in *Daily limits & members*); per-member override / pause in `sky_lg_member_settings`. Offers made today count. Capped members get the rest on the next sweep (`distributeBatch` is idempotent — the job and *Continue with same audience* top up).
5. **Schedule / expiry**: `send_at` (server time) → status `scheduled`, the job sends it. Leads expire `expiry_hours` after sending; the job expires leads/offers and marks a batch `done` when nothing is open.
6. **Re-send**: *Re-send to another audience / the last set* (`retargetBatch`) swaps the audience and delivers to anyone who doesn't already hold the lead; *Remind unanswered* nudges members with waiting offers.
7. **Member inbox** (tab "Leads from Sky", badge = waiting count): waiting cards (claim/accept, or not for me / decline with reason), claimed cards with contact and the **status pipeline** (new → contacted → qualified → won / lost, saved through the existing `updateLeadAction` on `leadgen_leads`), earlier (passed / expired / taken). A claim creates the member's `leadgen_leads` row (`platform = 'sky'`, shown as "Sent by Sky" in the old Leads tab) so exports and impression summaries keep working. Marking it *won* records the conversion (`noteStatusChange`).
8. **CRM**: when `track_crm` is on, the first claim mirrors the lead into the Sky CRM (`sky_leads`, source `leadgen_batch`, tag `leadgen-batch`, no owner, response clock cleared so it never raises SLA alerts) and logs claim / won on its timeline.

## Privacy (docs/modules/privacy.md)
* Before a claim a member sees **first name, need, category, city/state, budget band and the "note for members"** — `skyOffers()` never selects phone, e-mail, full name or the internal note for unclaimed offers (flags `has_phone/has_email` only).
* Policy per batch: `on_claim` (phone / e-mail open on claim or accept) or `masked` (even after a claim the member sees a masked name and no contact; **Introduce us** tells Sky staff, who connect the call — logged as `intro_requested`).
* Members never see each other; claim races are decided inside a transaction (`SELECT … FOR UPDATE` on the lead).
* Admin CSV exports contain full contact details: `requirePermission("leads","export")` + audit.

## Delivery log, audit, analytics
`sky_lg_log` records every `offered / notified / skipped_cap / skipped_paused / claimed / declined / expired / withdrawn / full / reminded / resend / converted / intro_requested / scheduled / sent / paused / resumed / cancelled` with member, lead, batch and staff. Filter + CSV in *Delivery log*. Staff actions are also written to the audit trail (`leadgen.*`, module `leads`).
*Analytics* (7/30/90 days): sent → claimed → won per day, per lead category, member plan tier, member type, batch, plus top converting members and average time to claim.

## Gotchas
* Test rows only: nothing in `sky_lg_*` is seeded; delete a batch only while it has no offers (otherwise cancel — the log is kept).
* `distributeBatch` reads the frozen audience, not the filters, so members who join later don't receive an old batch unless you re-send with new filters.
* Dates are server/DB time; the scheduler must run (`/api/automation/run`).
