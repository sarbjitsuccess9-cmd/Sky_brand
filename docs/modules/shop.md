# Shop module — catalogue, product, cart, checkout, account, tracking, support

Customer-facing commerce on the mvogms schema. Guests can browse, save, check out (COD) and track; shoppers
(`client_list`, role `customer`) also get order history, cancel, reviews and profile.

## Routes
| Route | File | What it does |
|---|---|---|
| `/shop` | `src/app/(site)/shop/page.tsx` | Listing. Query params: `q`, `cat`, `b2b=1`, `deals=1`, `sort` (popular/rating/new/discount/price_asc/price_desc), `min`, `max`, `page` (30 per page). |
| `/shop/category/[id-slug]` | `shop/category/[slug]/page.tsx` | Magazine category page: hero (stats, sort pills, product mosaic), sub-category chips (`?sub=` → `product_list.sub_id`, legacy `sub_category`) or popular-tag chips, trust strip, deals carousel + countdown, trending, top stores in the category, liquid-glass budget slider + Deals/Bulk toggles (`CategoryQuickFilters` → `?max=&deals=1&b2b=1`), full listing, "start selling" band with matching business types, other categories. |
| `/stores` | `stores/page.tsx` | Directory of every live storefront (`listLiveStores`) with search, design and city filters, plus the gallery of all storefront designs. |
| `/shop/deals` | `shop/deals/page.tsx` | Rush-hour page: countdown to midnight, deal of the day, under-₹1,000 rail, full discount listing. |
| `/shop/p/[id-slug]` | `shop/p/[slug]/page.tsx` | Product page: gallery (zoom / swipe), buy box, pincode ETA, seller card → `/store/<slug>`, specs, reviews + write review, more from seller, related. Increments `total_views`/`today_views`. |
| `/cart` | `cart/page.tsx` | Browser cart re-priced live from MySQL, coupon, free-shipping bar, recommendations. |
| `/checkout` | `checkout/page.tsx` | Address, delivery slot, payment (COD always; Razorpay only when `RAZORPAY_KEY_ID/SECRET` are set). Prefills from `client_list` when signed in. |
| `/checkout/success?code=` | `checkout/success/page.tsx` | Confirmation + confetti, clears the cart. Details only shown to the same browser (`sky_last_order` cookie) or the owner. |
| `/account` | `account/page.tsx` | Customer dashboard: stats + order list (entrepreneurs → `/engine`, admins → `/admin`). |
| `/account/orders/[code]` | `account/orders/[code]/page.tsx` | Status timeline, items, delivery, payment, cancel (status 0/1). |
| `/account/wishlist` | `account/wishlist/page.tsx` | Wishlist from localStorage ids (works for guests). |
| `/account/profile` | `account/profile/page.tsx` | Name, mobile, gender, default address, password change. |
| `/track` | `track/page.tsx` | Public tracking with order code + checkout email or phone. |
| `/support` | `support/page.tsx` | FAQ accordions (anchors `#orders #shipping #returns #payments #business #terms #privacy #contact`) + contact form. |

## Code
- `src/features/catalog/queries.ts` — category extras: `listSubcategories`, `topTagsInCategory`, `categoryStats`, `topSellersInCategory`; `ProductFilters.subId`.
- `src/features/catalog/components/CategoryQuickFilters.tsx` — client; uses `LiquidSlider` / `LiquidToggle` from `components/ui/LiquidGlass`.
- `src/features/shop/queries.ts` — rating summary, related / more-from-seller, `productsByIds`, `hasPurchased`, `hasReviewed`, `recordView`, `dealStats`.
- `src/features/shop/actions.ts` — `submitReviewAction`, `wishlistProductsAction`, `supportContactAction`, `updateProfileAction`, `changePasswordAction`.
- `src/features/shop/params.ts` — URL ⇄ filters (`toFilters`, `shopHref`, `SORTS`, `PRICE_BANDS`, `PAGE_SIZE`).
- `src/features/shop/components/` — `Listing` (`ShopListing`, `CategoryStrip`), `FilterPanel`, `ShopToolbar` (sort + phone filter sheet), `ShopHero`, `ProductGallery`, `BuyBox` (incl. sticky phone bar), `ReviewForm`, `CartView`, `OrderSummary`, `useRepricedCart`, `CheckoutForm`, `Celebrate`, `AccountNav`, `WishlistView`, `ProfileForms`, `TrackForm`, `SupportForm`, `india.ts` (states).
- `src/features/orders/pricing.ts` — **the only place money is calculated**: `priceCart(items, coupon, conn?, lock?)` reads live price/stock, caps quantities, applies coupons (`COUPONS`: `SKYFIRST` = 10% up to ₹500) and shipping (`settings.free_shipping_over`, `settings.flat_shipping`).
- `src/features/orders/actions.ts` — `repriceCartAction`, `placeOrderAction`, `verifyRazorpayAction`, `cancelOrderAction`, `trackOrderAction`.
- `src/features/orders/queries.ts` — `getOrderByCode`, `getOrderItems`, `getStatusLog`, `listCustomerOrders`, `customerOrderStats`.
- `src/features/orders/razorpay.ts` — create order (REST, basic auth) + HMAC signature check.
- `src/features/orders/components/StatusTimeline.tsx` — 5-step timeline (cancelled/returned state), reads `order_status_log`.

## Tables
Reads: `product_list`, `category_list`, `product_image`, `product_reviews`, `eb_vendor_list`, `user_websites`, `settings`, `client_list`.
Writes:
- `order_list` — `code` = `SKY-<2600+id>`, `client_id` (NULL for guests), `user_type='customer'`, `order_type='retail'`, `source` = `storefront` when every item belongs to one entrepreneur (then `source_user_id` = that `eb_vendor_list.id`) else `marketplace`, `payment_method` `cod`/`razorpay`, `payment_status` `pending`/`paid`, `notes` = slot · coupon · shipping, `status` 0. Razorpay columns filled on verify.
- `order_items` (one row per line, `product_data` = `{"eb_vendor_id":…}`), `order_status_log` (`status` stored as the numeric code string, e.g. `'0'`, `'5'`), `payments` (Razorpay only), `product_list.stock` (decremented in the order transaction, restocked on cancel), `product_reviews` (`verified_purchase` = has a non-cancelled order), `client_list` (profile, password, contact/address filled on first order), `partner_leads` (`interest='support'`).

## Rules / gotchas
- Never trust browser prices: the cart in localStorage is display-only; `placeOrderAction` re-prices inside a transaction with `SELECT … FOR UPDATE` and aborts if stock changed.
- Express slot adds ₹99 at order time (added in `placeOrderAction`, shown as an extra line in `OrderSummary`).
- No migrations were needed.


## Product channels, checkout rules & returns (round 2)
- **Channels** (`sky_product_channels`, migration 050; helpers in `src/features/catalog/channels.ts`): `retail`, `b2b` (MOQ) or `mlm_special` (kit/combo/single/service; commission mandatory, joining bonus optional, `approved=0` until staff approve it in Admin → MLM). No row = `b2b` when tags contain wholesale/b2b/private label, else `retail`. Visibility (`VISIBLE_IN`): marketplace (home, shop, categories, search) = retail + approved mlm_special; `/shop?b2b=1` = b2b only (MOQ badge); MLM shop = mlm_special; MLM repurchase = b2b. `listProducts({ view })` defaults to the marketplace view, and to every channel for a store (`ebVendorId`) or Engine/Admin (`includeHidden`).
- **Seller of a product**: `SELLER_*_SQL` in channels.ts — retailer `b_vendor_id`, entrepreneur `eb_vendor_id`, vendor `vendor_id`, else Sky.
- **Listing**: Seller Hub (B2B sellers) picks B2B + MOQ or MLM special; Engine (entrepreneurs) picks Retail or B2B + MOQ. Retail sellers are always retail.
- **Checkout pricing** (`orders/pricing.ts`, address-aware via `priceCart(items, coupon, conn, lock, dest)`): one parcel per Seller Hub seller on their `seller_shipping_rates` (product+city → product+state → product default → store+city → store+state → store default → `seller_profiles`; highest charge in a parcel; free over `free_over`; `delivery_free` products ship free); Sky and entrepreneur products share one parcel on the site rule. `seller_product_regions` blocks undeliverable items (message + Remove); MOQ blocks below-minimum quantities (message + "Make it N"). The order saves one `sky_order_shipping` row per parcel and notifies Seller Hub sellers (`seller_notifications`).
- **Deliver to someone else**: `order_list.recipient_*` = receiver, `customer_*` = buyer, `is_self_order = 0`.
- **Returns**: buyers return delivered items from `/account/orders/[code]` inside each seller's `return_window_days` (site setting `return_window_days`, default 7, for Sky products) → `seller_returns` (`requested_by='buyer'`, `client_id`, `photos` JSON; migration 052) + seller notification. Status shows on the order page and `/track`.
- Cart lines hold up to 9,999 units (bulk); stock still caps them at checkout.

## Product details page (`/shop/p/[slug]`)
Mobile-first (≥44px targets, sticky bottom buy bar above the tab bar with safe-area padding, swipe gallery) so it works inside the Capacitor apps.
- **Components** (`src/features/catalog/components/`): `PdpGallery` (swipe strip, thumbnails, hover zoom, full-screen viewer, inline video for `.mp4/.webm/.mov` URLs, optional drag-to-spin `view360` frames), `PdpBuyBox` (price/MRP/discount/GST-included, billing-cycle label, MOQ-aware quantity, delivery check, COD/online badges, Buy now / Add / wishlist / share, sticky phone bar), `PdpClient` (`FrequentlyBought`, `RecentlyViewed` — localStorage `sky_recent_v1`), `PdpSections` (`TrustRow`, `RichDescription`, `BulkPricing`, `MlmNote`, `SellerCard`, `QuestionsList`).
- **Delivery check**: `checkDeliveryAction(productId, pincode)` → `catalog/delivery.ts`: pincode → state (India Post prefixes), then the seller's `seller_product_regions` (not delivered / selected cities / yes), `seller_shipping_rates` + `seller_profiles` (charge, free-over, ETA). Sky/entrepreneur products use the site rule. Rate-limited per IP. The city isn't known from a pincode, so city-only areas say "selected cities — confirmed at checkout".
- **Channels**: b2b shows the MOQ, a bulk price ladder (listed unit price × quantities; no invented tiers) and starts the quantity at the MOQ; mlm_special shows "Earns MLM commission" and the payout amount only to signed-in `network` members.
- **Seller card**: brand, rating, products, member since (`getSellerCard`). No phone/email anywhere; contact only via `LiveChatButton` topic `seller:<id>` (context carries the product and seller role).
- **Questions** are answered from the product's own data (delivery, returns window, GST invoice, payments, warranty, MOQ, subscription); anything else → Ask the seller. There is no public Q&A table yet.
- **Also on the page**: sale badge (`sales/queries.saleBadgesFor`), subscription label (`sales/billing`), frequently bought together (`boughtTogether`: same-order products, padded by category), more from seller (`listProducts({ sellerRole, sellerId })`), similar products, recently viewed. Variants (`has_variants` + `variant_options` JSON) are shown as informational options — the cart orders the listed product.
- **SEO**: `catalog/seo.ts` exports `productJsonLd()` and `jsonLdString()` (pure, reusable); the page renders the JSON-LD and `generateMetadata` (title, description, canonical, OG/Twitter image).
- **Reviews**: still the existing `product_reviews` display; swap in `<RatingSummary/>` / `<ReviewList/>` from `src/features/reviews` when that feature ships (its folder is empty today).

## Product page is cached (P2, ISR 60 s)
`/shop/p/[slug]` is generated once per product and shared (`export const revalidate = 60`, `generateStaticParams` returns `[]` so nothing is built at deploy). It must never read the session: the signed-in views are islands — `MemberSwap` (reviews box, MLM commission) calls the server actions in `features/reviews/liveActions.tsx`, which render the member view for the caller's own cookie. The view counter is `ContentView` → `/api/content-view`. When a product changes, call `revalidateProduct(id)` (`src/lib/publicCache.ts`) after the write (already wired in admin, Engine and Seller product actions). Full picture: `docs/perf/FRONTEND.md`.

## Sample products (Round 8)
Rows with `product_list.is_sample = 1` have `status = 2`; `listProducts({ sample: true })` is the only way to read them and `/shop/p/<id>` shows them noindex with a "Sample" banner and no buy box while `samplesVisible()`. Cart/checkout pricing requires `status = 1`, so they can never be bought. Details: modules/business.md.
