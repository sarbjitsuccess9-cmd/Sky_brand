# Seller Hub — growth half (ads, leads, growth, design studio, compliance)

These are the growth sections of the Seller Hub for B2B vendors (`vendor_list`) and retail sellers (`b_vendor_list`). The shell, overview, products, orders and settings are documented in `seller.md`.

Every page and action starts with `getSeller()` from `src/features/seller/identity.ts`. Seller-owned rows are keyed by `(seller_role, seller_id)`, and product lookups go through `sellerProductFilter()`.

- **Schema:** `db/migrations/045_seller_growth.sql`.
- **Reference content:** `db/seeds/066_seller_content.sql`. It holds learn items, Sky Brand posts, events, pulse questions and open buyer requests. It runs on live databases too and only uses `INSERT IGNORE` into these new tables.

| Route | Code | Tables |
|---|---|---|
| `/seller/ads` | `features/seller/ads/*` | `seller_ad_campaigns`, `seller_ad_stats_daily` |
| `/seller/ads/go/[id]` (click tracker) | `ads/serve.ts` → `recordClick` | same |
| `/seller/leads` (Inbox, `?tab=finder` for the Lead Finder) | `features/seller/leads/*` | `seller_leads`, `seller_lead_messages`, `buyer_requests` |
| `/seller/growth` | `features/seller/growth/*` | `seller_learn_items`, `seller_posts`, `seller_post_likes`, `sky_events`, `sky_event_rsvps`, `seller_pulse_questions`, `seller_pulse_answers` |
| `/seller/design` | `features/seller/design/*` | `seller_designs` (+ `product_image`, optionally `product_list.image_path`) |
| `/seller/compliance` | `features/seller/compliance/*` | `seller_documents`, `ca_requests`, `seller_turnover_entries` (+ `b_vendor_list.gst_number` for retailers) |

## Ads
- **Model:** cost per click (CPC). Banner costs ₹4, slider ₹5 and video ₹7 per click.
- **Daily cap:** a campaign stops serving once today's spend in `seller_ad_stats_daily` reaches its daily cap.
- **Budget:** when spend reaches the budget, the campaign is marked `ended` and the seller gets a notification.
- **Video ads:** they pick a stock clip from `AD_VIDEOS`, because uploads are images only.
- **Showing ads on any page:**
  1. `getServableAds({ placement, limit })` from `ads/serve.ts`
  2. `recordImpressions(ids)`
  3. Link each ad to `ad.href`, which points at `/seller/ads/go/[id]`.
- **Ad sales:** orders that contain the advertised product, placed between the start and end dates, excluding statuses 5 and 6.
- **`RunningAds`:** the server component `ads/components/RunningAds.tsx`, mounted at the top right of the layout. It mixes:
  - Sky Brand promos
  - other sellers' `seller_corner` ads (impressions are counted)
  - the seller's own live ads
  - a muted looping video bubble

## Leads
- **Inbox:** grouped by product. The lead is chosen with `?lead=` and the stage filter with `?status=`.
- **Actions:**
  - `replyLeadAction` moves a lead from new to contacted.
  - `setLeadStatusAction` changes the stage and quote, and logs a system message.
  - `addLeadAction` records manual, WhatsApp or referral leads.
- **Lead Finder:** `sendQuoteAction` turns a buyer request into a lead with status `quoted`. A seller can quote on each request only once, enforced by `uq_lead_request`. After quoting, the seller is redirected to the conversation.

## Growth
- Tips, best practices and video tutorials come from `seller_learn_items`.
- **Pulse:** one answer per question per month. Answers that signal trouble send a nudge notification pointing to the right tool (`NUDGES` in `growth/actions.ts`).
- **RSVPs** send a notification. Sellers can post photos, wins and tips, like posts, and remove their own posts.

## Design studio
- A client-side canvas editor exporting 1080×1080. Mockups are drawn as vectors: poster, t-shirt, mug, box, tote and bottle. A product photo can be used as the background.
- Sellers can add text, logos and badges and drag them into place.
- `saveDesignAction` uploads the PNG and records it in `seller_designs`.
  - If a product is chosen, it also adds the image to `product_image`.
  - If "main photo" is ticked, it also sets `product_list.image_path`.

## Compliance
- Document vault with format checks for GSTIN, PAN, Udyam, FSSAI and IEC, plus expiry warnings.
- Quick GSTIN edit card.
- "Hire a CA" requests: only one open request per service.
- **MSME manager:** turnover for the financial year (April–March) is delivered Sky Brand orders of the seller's products plus sales logged from elsewhere. It is compared against ₹40 lakh (`GST_THRESHOLD`).
  - Above 75% of the limit it shows a warning; above 100% it shows a danger message.
  - The message explains that GST becomes mandatory for most goods sellers above that limit, so MSME/Udyam alone is no longer enough.

## Not built yet (admin side)
- Staff screens to verify documents, assign CA requests, add buyer requests and events, and reply as the buyer in lead threads.
- Until those exist, staff edit the tables directly.
