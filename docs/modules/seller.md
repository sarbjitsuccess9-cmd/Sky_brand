# Seller Hub (`/seller`)

Back office for **B2B vendors** (`vendor_list`, role `vendor`, PHP `vendor_b2b/`) and **retail sellers**
(`b_vendor_list`, role `retailer`, PHP `vendor_retail/`). Entrepreneurs (`eb_vendor_list`) keep using `/engine`.

## Identity & ownership
- `src/features/seller/identity.ts` → `getSeller()` (wraps `requireRole(SELLER_ROLES)`), returns `{ role, id, name, email, shop, avatar, mobile }`.
- Products: vendor → `product_list.vendor_id` (legacy), retailer → `product_list.b_vendor_id` (migration 044).
  Use `sellerProductFilter(seller, alias?)` for the WHERE fragment and `ownerColumn(seller)` in UPDATEs.
- "My orders" = orders that contain at least one of the seller's products (`order_items → product_list`).
  A seller can change an order's status only when every item in it is theirs (mixed orders are handled by Sky ops).
- Seller Hub tables are keyed by `(seller_role, seller_id)`.

## Shell & design
- `src/app/seller/layout.tsx` → `SellerShell` (`src/features/seller/shell/`): floating glass top nav (no sidebar), "More" menu,
  mobile tab bar + sheet, **Ctrl/⌘+K command palette**, dark/light (`LiquidToggle`, saved in `localStorage["sky-seller-theme"]`,
  `.dark` on `#seller-root`), notifications bell + scrolling ticker, avatar menu, and `<RunningAds />` (Ads module) in a sticky right column on xl.
- Navigation list: `src/features/seller/shell/nav.ts` (drives nav, More menu, mobile sheet and the palette). Add a page = add a route + one line.
- Tokens: `src/app/seller/seller.css` — Phoenix-style `--phoenix-*` variables scoped to `.seller-root` (light) / `.seller-root.dark`,
  kit classes in `@layer components` (`ph-card`, `ph-btn-*`, `ph-badge-*`, `ph-input`, `ph-table`, `.glass`, `.glass-strong`).
- Kit: `src/features/seller/ui/kit.tsx` (Card, Stat, Sparkline, Badge, Btn/LinkBtn, PageHeader, EmptyState, Table, Field, Meter, Thumb),
  `ui/client.tsx` (SubmitBtn, useActionToast), `ui/AreaChart.tsx`, `ui/charts.tsx` (BarList, Donut, Columns). Results: `result.ts` (`ok`/`fail`).

## Routes (shell + commerce)
| Route | What |
|---|---|
| `/seller` | Revenue/orders/inventory/rating cards, 30-day chart, "needs you today", recent orders, revenue by product, product grid |
| `/seller/orders`, `/seller/orders/[code]` | Status tabs, search, paging · detail with items, timeline, next-step actions (tracking no. to ship; cancel restocks), returns |
| `/seller/products`, `/new`, `/[id]` | Catalogue with filters + live switch · form (photos, price/MRP/cost → discount & profit, stock, GST, live/free-delivery toggles) · per-product regions and courier rules |
| `/seller/inventory` | Stock levels, low/out filters, inline stock editor, stock value |
| `/seller/customers` | Buyers grouped by email: orders, spend, repeat badge |
| `/seller/reviews` | Rating breakdown, filters, public replies |
| `/seller/returns` | requested → approved → picked up → refunded (restocks) / rejected |
| `/seller/analytics` | 7/30/90-day revenue, weekday columns, category & payment donuts, product conversion, orders by status |
| `/seller/shipping` | Store rules (default courier charge, free-over, ETA, low-stock slider, return window), city/state courier rules, store-wide regions |
| `/seller/settings` | Profile (legacy columns only), store rules, payouts (retailer: bank/UPI), password |

## Tables (migration `044_seller_core.sql`)
- `product_list.b_vendor_id` (new column) + indexes.
- `seller_profiles` — store rules per seller.
- `seller_notifications` — feed for the bell/ticker. Insert with `notifySeller(seller, { kind, title, body?, link? })` (`notifications.ts`).
  Kinds coloured in the UI: order, stock, warning, msme, return, danger, lead, ad, info.
- `seller_shipping_rates` — `product_id NULL` = store-wide; `state/city NULL` = default. Most specific wins: product+city → product default → store+city → store default (`seller_profiles`).
- `seller_product_regions` — no rows = visible everywhere; `product_id NULL` = store-wide default.
- `seller_returns`, `seller_review_replies`.

## Actions
`products/actions.ts` (saveProduct, toggleProduct, deleteProduct, adjustStock, saveRegions, saveRates) ·
`orders/actions.ts` (advanceOrder) · `returns/actions.ts` (createReturn, updateReturn) · `reviews/actions.ts` (replyReview) ·
`settings/actions.ts` (saveStoreRules, saveProfile, saveBank, changePassword) · `shell/actions.ts` (markNotificationsRead).
All validate with zod and filter by the session's seller.

## Demo data
`db/seeds/065_demo_seller.sql` (only with `SEED_DEMO=1`): vendor 501 `b2b@kraftbulk.in` and retailer 501 `retail@urbanthread.in`
(password `demo1234`), 16 products, 70 orders, reviews, returns, courier rules, regions, notifications. It also adds `shop_type_list` id 1
because `vendor_list.shop_type_id` has a foreign key to it.

## Not wired yet
- Checkout now applies `seller_shipping_rates` / `seller_product_regions` (see shop.md → Product channels, checkout rules & returns).
- Buyers open returns from `/account/orders/[code]`; they land in `/seller/returns` with `requested_by = buyer`.

## Growth half (ads, leads, growth, design studio, compliance)
See [seller-growth.md](seller-growth.md). Staff handle CA requests and compliance documents in Admin → Seller desk (`/admin/seller-desk`).

## Product channel (B2B sellers)
`/seller/products/new|[id]`: B2B sellers choose **B2B · bulk** (MOQ required; stock must cover it) or **MLM special** (kind, commission > 0 and below the price, optional joining bonus). Saved to `sky_product_channels` (`listed_by_role='vendor'`); MLM terms are `approved = 0` until staff approve, and re-approval is needed when the commission or bonus changes. Retail sellers' products are always retail.
