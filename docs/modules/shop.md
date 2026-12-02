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
