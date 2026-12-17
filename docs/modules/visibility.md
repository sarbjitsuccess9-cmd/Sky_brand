# Module: Visibility, ranking, highlights, ads & reviews

Decides what shoppers see first and lets businesses buy visibility. Code: `src/features/visibility/*`, `src/features/reviews/*`.
Admin: `/admin/visibility` (tabs Highlights · Ranking policy · Order preview · Reviews · Ads & prices). Businesses: `/engine/promote`, `/seller/promote`.

## The order (fixed, admin can re-order it)
① Highlighted / promoted (chip **Sponsored / Featured / Sky Brand**) → ② most viewed & most used → ③ top sellers → ④ new sellers. No item appears twice; one brand can take at most `max_per_brand` places per section; at most `promoted_per_page` promoted items per page; at most `sky_max_promoted` Sky-own items inside the promoted section.
Promoted = explicit highlight (`sky_highlights`) → Sky Brand own listing (toggle `sky_boost_on`) → plan "Featured" (plans ≥ `plan_feature_min`, default Summit). Everything else is ordered by score:
`plan points (Empire 140 … Spark 10) + Sky boost + w.views·ln(1+views) + w.sales·ln(1+sales) + w.uses·ln(1+uses) + w.rating·(Bayesian rating − 3) + freshness + hourly rotation`. Bayesian rating = (prior_mean·prior_weight + Σ stars)/(prior_weight + n), so one 5★ review (4.0) never beats 200×4.6 (4.58).
Sellers' plans are mapped: retail `subscription_type` basic/premium/enterprise → 1/3/5, B2B `vendor_list.plans` 1..6.

## Code
- `scoring.ts` pure engine (`buildSections`, `pickPromoted`, `organicScore`, `bayesian`, `highlightApplies`); `settings.ts` (per-request cached policy + live highlights); `candidates.ts` (SQL → `RankItem[]` for product / service (experts) / course (tutorials) / webinar); `listing.ts` → `getTieredListing({kind, category, state, city, limit, slot})` returns labelled sections; `sql.ts` → `rankedOrderBy({whereSql, params, ctx})` flat ordering (pins the capped promoted set first). `catalog/queries.ts listProducts()` uses it by default on marketplace lists (`sort` undefined or `"ranked"`; store/Engine/Admin lists keep "popular"); each card gets `promo: {label, hid}`. New `ids`, `state`, `city` filters.
- `stats.ts` refreshes `sky_rank_stats` (sales/uses) and all rating summaries at most every 30 min (claimed via `sky_rank_settings.stats_refreshed_at`); "Recalculate" button in admin.
- `track.ts` + `POST /api/visibility/track` (`{events:[{t:"view",kind,id}|{t:"imp",hid}|{t:"clk",hid}]}`): bots ignored, one count per visitor per day (views) / hour (impressions, clicks), 120 events/min/IP, `sky_vid` cookie. Product counters (`product_list.*_views`) are still bumped by the product page's `recordView`; the tracker only counts courses, experts, webinars, brands (30-day window from `sky_view_hits`). Drop `<TrackView kind="course" id=… />` on any detail page.
- Components: `HomeTiers` (home), `TieredSections` / `SectionsView` (any page: `<TieredSections kind="course" category={…} />`), `Promoted` (label + impression/click beacons around any card), `RankCard`, `PromoBoard`/`PromoBuilder` (buying), `AdminForms`.
- Reviews: `<RatingSummary target={{type,id,role?}} />`, `<ReviewList target path />` (write form, helpful, report, business reply), `<Stars/>`, `<RatingChip/>`, `<RatedBadge summary/>`, `getSummary/getSummaries`. Product page already uses them.

## Tables (migration 074, seed 091)
`sky_highlights` (target brand|product|course|service|webinar|category|page; scope global|category|state|city|country|page-slot; slot; weight; label; window; source admin|plan|ad_campaign|auto; `target_role` for brands), `sky_highlight_stats` (daily impressions/clicks), `sky_rank_settings` (key/value policy), `sky_promo_prices` (₹/day per slot), `sky_promotions` (purchases), `sky_view_hits`, `sky_rank_stats`, `sky_reviews`, `sky_review_votes`, `sky_review_reports`, `sky_rating_summary`.
Service = expert (`consultants.id`, review type `consultant`). Business = `(target_role, id)`: entrepreneur / vendor / retailer / sky. A business rating = its own reviews + every review of its products (new `sky_reviews` + legacy `product_reviews`).

## Buying a highlight
Engine/Seller → Promote: choose brand or one product (courses aren't owned by businesses yet), slot, location (everyone / category / state / city / country), days. Price = slot ₹/day × location multiplier × days, minus the plan's free days this month (`plan_free_days`); GST 18%. `createPromotionAction` stores an unpaid `sky_promotions` row (price computed server-side); free campaigns go live at once; otherwise `<PayButton purpose="promotion">` → `payments/handlers/promotion.ts` (`quote` + fulfil → `activatePromotion()` creates the `sky_highlights` row, source `ad_campaign`, label Sponsored). No Razorpay keys → offline payment: staff mark it paid in Support → Payments and the campaign goes live. Estimated reach = days × daily views × slot weight (shown before paying); impressions/clicks per campaign shown in the list.

## Reviews rules
Verified only: product/business = delivered order (status 4); course = completed enrolment; expert = booking `done`; service = request `done`; webinar = attended. One per target per reviewer; not your own business; daily limit and profanity list in the policy; flagged → moderation queue; 3 reports send a review back to the queue; the business (or staff) can reply; photos column exists but no uploader yet.

## Round 8 note
Sample listings are excluded from ranking, highlights and reviews by the `status = 2` convention (all ranking queries read `status = 1`). Testimonials and the overall rating use real reviews only (modules/business.md).
