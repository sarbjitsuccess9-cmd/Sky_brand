# Future ventures, automation intake, guided support console (`src/features/ventures`)

Three things in one feature folder. Migrations `091_ventures.sql`, `092_guides_automation.sql`; seed `105_ventures_guides.sql` (all additive, `INSERT IGNORE` / `NOT EXISTS`, safe to re-run).

| What | Routes | Staff |
|---|---|---|
| Future-ventures portfolio (12 ideas: drone delivery, dark factory, cold chain, micro-fulfilment, EV fleet, AI back office, AI customer care, vertical farm, cloud kitchen, 3D print, solar, unmanned store) | `/future`, `/future/[slug]`, `/future/mine`, `/future/request/[token]` | `/admin/ventures` |
| Old-business automation intake (questionnaire, score, brief, routing) | `/automate-my-business`, `/automate-my-business/brief/[token]` | `/admin/ventures?tab=briefs`, `/admin/ventures/briefs/[id]` |
| Guided support console (scripts + questionnaires so agents need no training) | none public | `/admin/support/guide` (use), `/admin/ventures?tab=guides` and `/admin/ventures/guides/[id]` (edit) |

Also: Engine `/engine/future` (same ideas inside the back office), `FutureTeaser` banner on `/` and `/you`, sitemap entries (`/future`, `/automate-my-business`, each published idea).

## Honest copy (rules, do not weaken)
Every idea carries a status label: **Concept** (an idea we study, nothing built), **Roadmap** (planned, not live), **Available to plan** (we can scope it with you). `HONEST_NOTE` in `lib.ts` is shown on every list and detail page. No earnings promises: the "return" section explains *how to think* about return without numbers; capability bands and timelines are planning ranges. Licence notes are hedged ("verify locally") and say they are not legal advice. Videos are labelled placeholders that point at existing `/media/video/*` files; replace the `src` in the editor when real footage exists.

## Price privacy (the main rule)
Plan bands (Rs 5 to 30 lakh) live in `sky_venture_plans.price_min/price_max`. Public queries never select those columns. `getPlanPrices(ventureId)` is only called when `approvedVentureIds()` contains the idea (an approved `sky_venture_requests` row for this visitor cookie or signed-in member) or the viewer is admin staff. A visitor who has not asked, or whose request is pending/declined, sees a lock ("Price on request. Shown after our team approves your request"). The private status page `/future/request/[token]` (40-hex token, no login needed) also shows prices once approved. Test: `curl /future/drone-delivery | grep price_min` must be empty.

## Visitor flow
1. Browse `/future`; heart ideas (`togglePickAction`) or tick them in the "Which of these make you curious?" picker (`savePicksAction` then `/future/mine`). Identity is the httpOnly cookie `sky_vid` (set in server actions only) and, when signed in, the member (`owner_role/owner_id`). Picks: `sky_venture_picks`.
2. `/future/mine` is the personalised landing: only the visitor's picks, related ideas, one request form.
3. `requestDetailsAction`: flag `ventures_requests`, honeypot field `website`, 5/hour/IP. Creates an **enquiry** (`createEnquiry`, category `venture`, `autoOffer:false`, so partners never get it automatically; staff decide) which creates the **CRM lead** (source `venture_enquiry`), then `sky_venture_requests` (+ `_items`), `emitEvent("venture.requested")`, `notifyStaff` (topic `leads`). It ends with a server `redirect()` to the status page (a client push races the re-render that swaps the form for "already asked").
4. Staff approve (below). Partners that later receive the enquiry see first name only (enquiry engine privacy).

## Admin (`/admin/ventures`, module `ventures`; roles `sales_leads` and `operations` seeded with view/edit/export)
Tabs: **Ideas** (filters, publish toggle, add idea), **Requests** (approve and unlock prices / decline with reason / reopen / assign specialist and pipeline stage; CSV export), **Automation briefs** (filters; detail page with answers, score, linked lead and enquiry), **Guided scripts**, **Setup** (categories, brief routing rules, automation questionnaire).
Idea editor `/admin/ventures/[id]` is text-based: stages `Title | What happens | Who | With what | level | Duration`, infra `kind | Name | Detail | Qty`, plans `Name | Best for | Summary | min lakh | max lakh | includes;…`, media `kind | src | poster | caption`, capability/roi/faq/team lines `A | B`. Saving replaces children in one transaction; a save without edits round-trips identical (checked). Every write calls `requirePermission("ventures", …)` and `audit()` (`venture.*`, `ventures.export`). Approve also notifies a signed-in requester, logs a lead activity and emits `venture.request_approved`.
CSV: `/admin/ventures/export?kind=requests|briefs` (`ventures:export`, audited).

## Automation intake
`/automate-my-business`: sector, then questions by group (processes, pain, volume, systems, goal), then contact. Questions come from `sky_automation_questions` (sector `''` = asked of everyone; `show_if` "key=value"). `submitBriefAction` re-validates every answer against the real options and **recomputes the score on the server** (option points; multi-select counts the top three; tiers `strong >= 70`, `good >= 40`, else `start`). Routing: first active `sky_automation_routes` row whose `min_score` and `sectors` match gives the team; a route with `pro_offer = 1` lets the enquiry auto-offer to partners, otherwise staff handle it. Stores `sky_automation_briefs` (answers, readable brief JSON, score, route, enquiry and lead ids), private page by token, `emitEvent("automation.brief_submitted")`, `notifyStaff`. Rate limit 4/hour/IP; flag `automate_intake`. The score is a conversation starter and says so.

## Guided support console
`/admin/support/guide` (needs `support` view/edit; flag `guide_console`). Agent picks the call topic (search box, `/` focuses it), gets the opening words, fills the caller card, answers the scripted questions (words to say, hints, live validation, `show_if` branching), sees warnings, objection handling, FAQ answers and copy-able snippets in the side rail (mobile: Ask/Help tabs), and ends with one button: **Save to CRM** (lead via `captureLeadSafe`, source `guided_call`), **Create enquiry** (if the guide has an `enquiry_category`), **Book call-back** (task on the lead via `sky_lead_tasks`), **Escalate** (needs only a name; notifies the escalation team) or **Save notes only**. Escalation rules per guide (`question | eq,in,gte,lte,contains | value | message`) raise a red banner while the agent types and notify staff on save. `saveRunAction` re-validates everything server-side, writes `sky_guide_runs`, emits `guide.run_saved`. A closing script and a "Was this guide helpful?" rating (`rateRunAction`) finish the call; the rating and usage show in the Guides tab (calls, % helpful, average length).
Guides are versioned: edit freely, **Save as new version** snapshots into `sky_guide_versions`, **Restore** brings one back. Seeded guides: GST registration, MSME/Udyam, trademark, loans and funding, MLM plan design, storefront setup, plan upgrade, drone delivery, dark factory, automate an old business, future-ventures first call. Question keys `customer_name/phone/city` are not repeated (the caller card has them).

## Tables
`sky_venture_categories`, `sky_ventures` (status concept|roadmap|available, JSON text columns capabilities/roi/faqs/compliance/team, `view_count`), `sky_venture_stages`, `sky_venture_infra`, `sky_venture_plans` (private prices), `sky_venture_media`, `sky_venture_picks` (unique visitor_key + venture), `sky_venture_requests` (code `VR-…`, access_token, status pending|approved|declined, pipeline, assignee), `sky_venture_request_items`; `sky_guides`, `sky_guide_questions`, `sky_guide_answers`, `sky_guide_versions`, `sky_guide_runs`; `sky_automation_questions`, `sky_automation_routes`, `sky_automation_briefs` (code `AB-…`). Seed also adds lead sources `automation_brief`, `guided_call`, enquiry category `venture`, and the flags below.

## Flags, events, permissions
Flags (`sky_feature_flags`, all on): `ventures_public` (portfolio, teasers, Engine page), `ventures_requests`, `automate_intake`, `guide_console`. Events: `venture.requested`, `venture.request_approved`, `automation.brief_submitted`, `guide.run_saved` (usable as automation triggers). Admin module key `ventures` (already in `ADMIN_MODULES`); the console uses `support`.

## Pictures
No stock images. `components/art.tsx` draws each idea from a motif (`drone`, `factory`, `cold`, `shelves`, `ev`, `ai`, `headset`, `farm`, `kitchen`, `print`, `solar`, `store`, `grid`) as SVG, plus `WorkflowDiagram` (numbered snake, coloured by manual/assisted/automated; separate desktop and mobile layouts so text stays legible at 390px) and `InfraDiagram` (layer stack: power, space, equipment, software, people). They need no files and cannot 404.

## SEO
`buildMetadata` per page, JSON-LD (breadcrumb, item list), `/future/*` indexable; filtered `/future?cat=` is `noindex`. Request status, brief, `/future/mine` and picks are private (`noindex`). Sitemap: `pagesEntries` in `src/features/seo/sitemapData.ts`.

## Files
`lib.ts` (client-safe labels, parsers, scoring, validation), `queries.ts` / `actions.ts` (public), `admin-queries.ts` / `admin-actions.ts` / `guide-actions.ts` (staff), `components/{art,Cards,Public,AutomateWizard,Console,AdminForms}.tsx`.

## Known gaps
Video slots are placeholders. No partner-facing page for ventures (requests are staff-handled). No e-mail or SMS to the requester on approval (only an in-app notification for signed-in members and the status page). Guide scripts are English only.
