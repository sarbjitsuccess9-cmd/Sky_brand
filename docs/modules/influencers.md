# Influencer programme (`src/features/influencers`)

Creators apply, staff approve, brands brief them, creators deliver videos, brands pay into Sky's hold, staff release payouts. No automatic bank payouts.

## Routes
| Route | Who | Notes |
|---|---|---|
| `/influencers` | public | why join, how it works, earning examples, directory (URL filters: `q platform niche language band state verified sort`), free guide cards |
| `/influencers/[slug]` | public | creator profile: channels (public links), rate card, samples, brand ratings. **No phone/email anywhere** |
| `/influencers/apply` | any logged-in role, or guest (creates a shopper account) | one application per `(owner_role, owner_id)`; samples via `saveUpload`, consent required |
| `/influencers/guidelines` | public | #ad / #paidpartnership rules |
| `/influencers/go/[code]` | public | tracked redirect for per-sale/per-lead campaigns (logs clicks, adds utm) |
| `/creator`, `/creator/campaigns/[id]`, `/creator/earnings`, `/creator/profile` | creator | inbox, accept / quote / decline, deliverable upload (link or ≤11 MB video), revision rounds, timeline, ledger, payout details, tracking stats, disputes |
| `/engine/influencers`, `/seller/influencers` (+ `/campaigns/[id]`) | entrepreneur / vendor / retailer | find creators, **brief several to compare quotes**, hire, pay, review, rate, record sales/leads, "Let Sky find creators for me", free guides. One component (`components/BrandPages.tsx`) serves both shells; `?brief=<creatorId>` opens the brief sheet |
| `/admin/influencers` | staff | tabs: applications, creators (verify / featured + weight / suspend), campaigns, disputes, payouts, manager requests, fees & settings |

## Flow and statuses
`invited → quoted → accepted → in_review ⇄ revision → approved → completed` (also `declined`, `cancelled`). Creator "Accept" takes the brand's offer; "Quote" counters (brand then accepts). Fee % is snapshotted on accept. Revision rounds limited by `max_revisions`.
**Money:** brand pays the agreed amount via `PayButton purpose="influencer_campaign"` (refId = engagement id, handler `payments/handlers/influencer_campaign.ts`, price from `quote()`; offline path = call-back + staff mark paid in Admin → Support → Payments). Ledger row `pending` at accept → `approved` when brand approved **and** funded (or no up-front fee) → `paid` when staff enter the UTR in Admin → Payouts (blocked while a dispute is open). Per-sale/per-lead earnings are created `approved` by the brand's "record sale/lead".
Disputes: either side; staff resolve (pay creator / refund brand / no change).

## Tables (`db/migrations/077_influencers.sql`, seed `093_influencers.sql`, demo `094_demo_influencers.sql`)
`sky_influencer_settings` (fee_percent, brand_gst_percent, min_budget, max_revisions, max_creators_per_brief) · `sky_influencer_options` (platform/niche/language/deliverable/band/goal/rights lists) · `sky_influencers` (creator; `status`, `is_verified`, `is_promoted`, `promo_weight`, `admin_note`, encrypted payout) · `_channels` · `_rates` · `_samples` · `_campaigns` (brief) · `_engagements` (campaign × creator) · `_deliverables` · `_events` (timeline) · `_ledger` · `_clicks` · `_conversions` · `_reviews` · `_disputes` · `_requests`.
Identity: creator = `(owner_role, owner_id)` (customer / entrepreneur / vendor / retailer / network / franchise; demo creators use role `demo`, no login); brand = `(brand_role, brand_id)`. Every creator query filters by `influencer_id` from the session, every brand query by `(brand_role, brand_id)`.

## Staff routing
"Let Sky find creators" inserts `sky_influencer_requests` and routes through the contact registry: `createRequest()` (`features/support/requests-core.ts`) with option `influencer`, role `influencer_manager`, `linked_table=sky_influencer_requests`; the registry id is stored in `routed_ref`. If routing fails the plain row stays visible in Admin → Influencers → Manager requests.

## Highlight components (`components/BecomeInfluencerBanner.tsx`)
`<BecomeInfluencerBanner variant="home|you|panel|strip|footer" href? />`. Wired: home page, `/you`, Engine dashboard, Seller overview. To add: header strip (`strip`), footer (`footer`), MLM member panel (`panel`). Featured creators (`is_promoted`, `promo_weight`) float to the top of the directory and the landing hero.
Other exports: `GuideCards`, `CreatorCard`, `PlatformBadge`.
