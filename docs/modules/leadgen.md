# Lead generator & marketing hub

Routes: `/engine/leadgen` (entrepreneurs) · `/seller/leadgen` (B2B + retail sellers) · `/engine/growth` (platform connections, campaigns, funding) ·
CSV `/engine/leadgen/export`, `/seller/leadgen/export`. One page component serves both shells: `src/features/leadgen/components/LeadgenPage.tsx`
(`skin` = "engine" | "seller"; drawers always use the Engine look because `Sheet` is portaled outside the Seller Hub CSS variables).

## Access (`access.ts`)
`free` first month after registration (`leadgen_accounts.free_until`) → `plan` entrepreneur on Summit+ (`planAtLeast`) → `credits` bought impressions → `locked`.
Locked: Get leads + Leads tabs are replaced by upgrade / buy-pack prompts. **Ad history, Platforms and Buy leads are always open.**

## Tabs
Get leads (brand domain picker, Google / SEO / social "Start with an agent", your agent requests + rating) · Ad history (Amazon Ads, Meta, YouTube/Google Ads tracker)
· Leads (impression summary per platform, detail drawer, status, CSV) · Buy leads (impression packs) · Platforms (sellers only; entrepreneurs use Engine → Growth).

## Tables (db/migrations/054_leadgen.sql, seed 074_leadgen.sql, demo seed 084_demo_leadgen.sql)
| Table | Purpose |
|---|---|
| `sky_platforms` | Selling/ads platforms. `domains` = hosts a store link must be on (`*` = any); `legacy_code` links to PHP `marketplace_integrations.code` |
| `sky_platform_connections` | (user_role, user_id, platform): `connected` + `store_url`, or `setup_requested` (representative helps open a store). Entrepreneur connections are mirrored into legacy `user_marketplace` |
| `leadgen_accounts` | free_until, bought `credits`, `credits_used` (staff decrement as impressions run) |
| `leadgen_packs` / `leadgen_pack_orders` | Impression packs and purchases (status pending → paid via payments purpose `lead_pack`, refId = order id) |
| `sky_domains` | `name.skybrand.in` (type sky) or own domain (pending_dns). Availability also checks `user_websites.subdomain` and a reserved list (`config.ts`) |
| `ad_platform_accounts` | Ad account per platform; `has_profile=0` → agents create it (₹150 + 18% GST, payments purpose `agent_setup`, refId = `sky_service_requests.id`) |
| `ad_platform_stats` | Daily impressions/reach/clicks/spend/conversions/sales per account (CSV/manual import now, `source` ready for API sync). ACOS = spend / sales |
| `leadgen_leads` | Leads: platform, campaign, contact, city, interest, status (new/contacted/qualified/won/lost), notes |
| `sky_service_requests` | Work for staff: kind (platform_id, leadgen_setup, documentation, supplier_sourcing, website, ad_profile, other), plan_at_request, `free_by_plan`, price, payment_status, status, assigned_agent, staff_notes, rated. Shared with other features |

`isFreeByPlan(kind, role, plan)` (`config.ts` → `SERVICES`) decides what is free; sellers count as Ignite. Ratings go to `sky_ratings` (target_type `agent`, target_id = request id).

## Staff side (not built here)
Staff currently work these tables directly: add leads (`leadgen_leads`), set `sky_service_requests.status/assigned_agent/staff_notes`, extend `leadgen_accounts.free_until`, bump `credits_used`, import `ad_platform_stats` (source `agent`).

## Admin-generated leads
Sky staff can send leads to members in every plan (tab **Leads from Sky**): see `docs/modules/leadgen-admin.md`.
