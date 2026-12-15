# Keywords + Advertising (workstream KA)

Two staff-managed systems with one migration (`db/migrations/086_keywords_ads.sql`) and one seed (`db/seeds/101_keywords_ads.sql`, INSERT IGNORE, safe to re-run).

* **Keyword manager** — the central bank of search terms, where each one should rank, rank history and what visitors search. Feeds the SEO module without changing it.
* **Sky Ads** — paid placements for people who want to advertise *on* Sky Brand (entrepreneurs, B2B and retail sellers, outside businesses). Pre-paid wallet, review queue, serving engine, tracking, billing, refunds, fraud flags. It sits **beside** the two older systems and reuses them: Seller Hub CPC ads (`seller_ad_campaigns`) are served in matching places and keep their own billing; Visibility highlights (`sky_highlights`) are native boosts, and Sky Ads never double-shows something that already holds a live highlight in the same place.

Apply only these files to a dev DB with `npm run db:migrate`. If you apply `101_*.sql` by hand use `mysql --default-character-set=utf8mb4` (the seed has `—`, `→`, `₹`).

## Routes

| Route | What | Permission |
|---|---|---|
| `/admin/keywords` | tabs: bank · clusters · pages & clashes · rank tracker · what people search · import & export | `keywords` view / edit / delete / export |
| `/admin/keywords/[id]` | one keyword: rank chart + history, mapped pages, edit | same |
| `/admin/keywords/export?kind=keywords\|targets\|ranks\|search` | CSV (audited `keyword.export`) | `keywords:export` |
| `/admin/ads` | tabs: overview (+kill switches) · review queue · campaigns (Sky Ads / Seller Hub click ads) · advertisers · money · inventory & prices · reports · fraud · enquiries · settings | `ads` view / edit / delete / export |
| `/admin/ads/campaigns/[id]` | creative preview, review panel, 14-day chart, history, edit on the advertiser's behalf | same |
| `/admin/ads/advertisers/[id]` | wallet, record offline money, goodwill credit, campaigns, refunds, statement, edit/suspend/trusted, create campaign for them | same |
| `/admin/ads/export?kind=campaigns\|report\|topups\|advertisers` | CSV (audited `ads.export`) | `ads:export` |
| `/engine/ads` (+`/receipt/[id]`) | advertiser portal for entrepreneurs | entrepreneur session |
| `/seller/ads/sky` (+`/receipt/[id]`) | same portal in the Seller Hub (B2B + retail) | seller session |
| `/advertise` | public "Advertise with us": how it works, live rate card, enquiry form | public |
| `/api/ads/serve`, `/api/ads/track`, `/ads/go/[ref]` | serving, view beacon, click redirect (robots-disallowed) | public, bot-filtered |

Delete and "approve refund / take money off / suspend advertiser" need the `delete` level on `ads` (money moving out is the strongest right).

## Keyword tables (086)

`sky_keyword_clusters`, `sky_keywords` (unique `term_norm,language`; status idea/target/active/paused/retired; intent; priority 1–5; difficulty; `monthly_volume`; `cluster_id`; `owner_staff_id`), `sky_keyword_targets` (keyword → page/blog/product/category/city/store/other path, `is_primary`; a keyword with two primary pages = **cannibalisation**, shown as "Pages clashing"), `sky_keyword_ranks` (one reading per keyword/engine/day; position 0 = "100+"), `sky_keyword_dismissed` (searches staff ignored).

Code: `src/features/keywords/{types,csv,queries,actions,seo}.ts`, `components/KeywordForms.tsx`.

* Search-log mining reads existing `sky_search_log` (query text only, never who). "Suggest keywords from top searches" adds the most-searched uncovered phrases as `idea` keywords; "Send to SEO question bank" inserts into `sky_seo_questions` (source `keywords`).
* CSV import: keywords (`keyword,volume,intent,…`) and ranks (`keyword,date,position`, optional create-missing). Exports escape spreadsheet formulas.
* **SEO hook:** `keywordsForPath(path)` (`keywords/seo.ts`) returns the primary, target/active keywords mapped to a path; `blog/[slug]` `generateMetadata` already merges it into `buildMetadata({keywords})`. Never throws (returns [] if tables are missing). Other pages can call the same helper.
* Rank chart uses `LineSeriesChart` with `101 - position` and a formatter so #1 is on top (no Charts.tsx change).

## Ads tables (086)

`sky_ad_slots` (inventory: key, size, formats, `price_model` cpm|cpc|flat_day, `price`, `max_ads`, `highlight_slot`), `sky_ad_advertisers` (`ref_key` = `role:id` or `ext:…`; `balance` is authoritative, `trusted`), `sky_ad_campaigns`, `sky_ad_stats_daily`, `sky_ad_freq` (per-visitor daily cap), `sky_ad_clicks` (dedupe/burst), `sky_ad_flags`, `sky_ad_ledger` (money in/out; spend is one upserted row per campaign per day), `sky_ad_topups` (`receipt_no` `SKYAD-<year>-<id>`), `sky_ad_refunds`, `sky_ad_review_log`, `sky_ad_enquiries`, `sky_ad_settings`.

Seeded slots: `home_hero` (flat ₹499/day), `home_rail`, `category_top`, `search_top`, `product_related`, `store_directory`, `blog_inline`, `webinar_list`, `panel_engine`, `panel_seller`, `panel_account`, `panel_network`.

### Money rules
* Prices are **server-set**: the campaign copies the slot's price at creation (staff may override). cpm = rate/1000 per counted view; cpc = rate per valid click; flat_day = rate once, on the first counted view of each day. A campaign stops at its budget or daily budget; an empty wallet pauses all of the advertiser's running ads (`pause_reason='balance'`) and a top-up resumes them.
* Top-up: `TopupBox` → `createTopupAction(amount)` stores a `pending_payment` top-up (server validates min/max) → `<PayButton purpose="ad_wallet" refId=<topup id>>` → payments handler `handlers/ad_wallet.ts` (`quote()` reads the stored amount for that payer; fulfil → `fulfilTopup()` in `ads/wallet.ts`, idempotent, credits the wallet, resumes ads, notifies, emits). With no Razorpay keys the payment is `offline_pending`; staff mark it paid in Support → Payments, or record money received on the advertiser page (creates a paid top-up + receipt).
* Refunds: advertiser asks for part of the unused balance; `delete`-level staff approve (the amount leaves the wallet immediately) and later mark "paid out" (the actual UPI/bank return is manual).
* Receipt page `/engine|seller/ads/(sky/)receipt/[id]` is owner-checked, printable; GST from the top-up row.

### Review & policy
Campaign flow `draft → pending → approved | rejected`, plus `paused` and `ended`. Approve requires all 6 policy checklist ticks (`POLICY_CHECKLIST`); reject requires a note. Ads may not carry phone numbers or e-mails (`containsContact()` at save time) — contact goes through the recorded chat. Editing an approved ad sends it back to review. Trusted advertisers skip review only when flag `ads_auto_approve` is on.

### Serving contract
```ts
// server
import { getAds } from "@/features/ads/serve";
const ads = await getAds("category_top", { categoryId, query, terms, state, city, viewer: {role, id}, visitor });
// client (what pages use)
<AdSlot slot="category_top" categoryId={12} query="lamp" terms="…" className="mb-6" />
```
`AdSlot` (client) calls `/api/ads/serve` so cached pages still get per-visitor targeting, renders nothing when there are no ads (no gap), always labels "Sponsored" and, once an ad has been ≥50% visible for 700ms, beacons `/api/ads/track`. Clicks go through `/ads/go/n-<id>` (Sky Ads) or `/ads/go/s-<id>` (Seller Hub campaign). Refs: `n-` = `sky_ad_campaigns`, `s-` = `seller_ad_campaigns`.

Targeting dimensions (all optional; empty = everyone): keywords (matched against query/page terms), categories, states, cities, viewer type (guest/customer/entrepreneur/vendor/retailer/network/franchise), plan tier. A business never sees its own ads.

Bot / duplicate handling (all settings editable in Admin → Ads → Settings): bot user-agents and headless browsers are ignored; one counted view per visitor per ad per cap; repeat clicks inside `click_dedupe_minutes` and bursts over `click_burst_limit` from one network are recorded as `invalid_clicks` and **not charged**; campaigns over `ctr_flag_percent` click-through (after 200 views) and networks that click ≥8 times a day get a fraud flag (Admin → Ads → Fraud → "Scan now", or raised live). Flags: pause the ad, suspend the advertiser (delete-level) or dismiss.

Mounted `<AdSlot>`s: home (`home_hero`, `home_rail`), `/shop` (`search_top`), category page (`category_top`), product page (`product_related`), `/stores` (`store_directory`), `/webinars` (`webinar_list`), blog post (`blog_inline`), Engine home (`panel_engine`), Seller Hub home (`panel_seller`), account home (`panel_account`), network home (`panel_network`). Add another place = add a row in Admin → Ads → Inventory and drop `<AdSlot slot="…" />` into the page.

## Switches, settings, events, notifications
* Flags (`sky_feature_flags`): `advertising` (kill switch — off = nothing shown or charged anywhere), `ads_self_serve`, `ads_auto_approve`, `keyword_mining`.
* Settings (`sky_ad_settings`, UI in Admin → Ads → Settings): min/max top-up, GST %, min campaign/daily budget, click dedupe window, burst limit, CTR flag %, low-balance amount, `legacy_seller_ads` (serve Seller Hub CPC ads in matching places), `skip_highlighted`.
* Events (`emitEvent`): `ad.campaign.submitted|approved|rejected|ended`, `ad.wallet.topped_up`, `ad.refund.approved`, `ad.fraud.flagged`, `ad.enquiry.created`.
* Notification templates (`notifications/templates.ts`): `ad.submitted` (staff), `ad.approved`, `ad.rejected`, `ad.paused`, `ad.budget_used`, `ad.wallet_low`, `ad.wallet_empty`, `ad.topup`, `ad.refund`, `ad.fraud`.
* Audit actions: `ads.*` (slot, campaign approve/reject/pause/resume/end/bulk, advertiser, wallet topup/adjust, refund, flag, fraud scan, settings, switch, export) and `keyword.*`.

## Files
`src/features/ads/`: `types.ts` (client-safe constants/types) · `settings.ts` · `core.ts` (advertiser accounts, wallet ledger, charging) · `serve.ts` (getAds, impressions, clicks, fraud) · `queries.ts` · `campaigns.ts` (form validation + insert/update) · `actions.ts` (admin) · `portal-actions.ts` (advertiser) · `wallet.ts` · `components/` (`AdCard`, `AdSlot`, `CampaignForm`, `Portal`, `PortalForms`, `AdminForms`, `Receipt`, `AdvertiseForm`, `skin.ts`). Server modules start with `import "server-only"`; never import `settings.ts`/`core.ts` from a client component.

## Wiring for other workstreams
* **Pros / outside partners:** `ensureAdvertiser({ role: "pro", id })` in `ads/core.ts` + `portalBase(role)`; add `/pro/ads` by mounting `<AdsPortal owner skin base sp />` (role must be added to the portal's `owner.role` union and `ADVERTISER_ROLES` already has `pro`).
* **Automation rules** can subscribe to `ad.*` events; **Leads (LD)** already turns `ad.enquiry.created` into a lead (`source: ad_enquiry`) — `sky_ad_enquiries` can then be treated as a log only.
* **SEO** — `/admin/seo` could show keyword counts per page via `keywordsForPath`; other page types (`/in/*`, `/faq/*`, `/compare/*`) can pass `keywords: await keywordsForPath(path)` to `buildMetadata`.
* The `panel_*` banners only appear on the dashboard home pages; mount more `<AdSlot>`s deeper if wanted.
