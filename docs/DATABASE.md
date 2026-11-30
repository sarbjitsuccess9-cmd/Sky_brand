# Database

Source of truth for the legacy schema: `db/original/mvogms_db.sql` (the PHP system's dump).
The app adds to it with `db/migrations/*.sql` and fills data with `db/seeds/*.sql`.
`npm run db:migrate` applies new files in order and records them in `sky_migrations`.

## Who is who
| Person | Table | Notes |
|---|---|---|
| Entrepreneur (Business Engine user) | `eb_vendor_list` | `subscription_plan` + `subscription_start_date/end_date`; trial rows have `subscription_id LIKE 'TRIAL%'`. `google_id` added. |
| Shopper | `client_list` | `google_id` added. |
| Sky staff | `users` (`user_type='admin'`) | Admin panel. |
| Legacy MLM vendors | `vendor_list`, `m_vendor_list`, `b_vendor_list`, `f_distributor_list` | Not used by the new app. Don't modify. |

## Tables by feature
| Feature | Tables |
|---|---|
| Catalogue | `category_list` (+`eb_vendor_id`, `sort_order`), `product_list` (+`eb_vendor_id`), `product_image`, `product_reviews`, `product_variants`, `product_attributes` |
| Home content | `banners` (zones hero/spotlight/advert), `homepage_features`, `settings` |
| Orders | `order_list`, `order_items`, `order_status_log`, `order_tracking`, `payments` |
| Business types (wizard) | `business_modules` (112 types, grouped by `category`) |
| Entrepreneur setup | `user_modules` (chosen platforms/types), `user_business_profiles`, `user_websites` (storefront: `subdomain` = slug, `settings` JSON, `template_id`), `website_templates` |
| Documents | `registration_types`, `user_registrations` |
| Team & help | `operations_advisors`, `user_advisors`, `eb_meetings`*, `eb_messages`* |
| Growth | `marketplace_integrations`, `user_marketplace`, `ad_campaigns`, `funding_options`, `user_funding` |
| Engine extras | `eb_ideas`* (idea vault/pipeline), `eb_suppliers`*, `eb_purchase_orders`* |
| Plans | `subscription_plans` (plan_type `eb_vendor`; `plan_id` matches `eb_vendor_list.subscription_plan`) |
| Learning | `tutorials`* |
| Newsletter | `newsletter_subscribers` |

\* = added by `db/migrations/001_sky_app_core.sql`.

## Conventions & gotchas
- `product_list.price` / `reg_price` / `stock` / `rating` are **VARCHAR** in the original schema → use `CAST(... AS DECIMAL)` in SQL and `toNumber()` in TS.
- `product_list.vendor_id` has a FK to legacy `vendor_list`; entrepreneur products use `eb_vendor_id` instead (FK to `eb_vendor_list`, cascade delete).
- `category_list.vendor_id` is NOT NULL → marketplace categories use `vendor_id = 0, eb_vendor_id = NULL`; an entrepreneur's own category sets `eb_vendor_id`.
- `category_list.status` defaults to 0 (hidden) — set `status = 1` when creating.
- Order status codes (`order_list.status`): 0 pending · 1 confirmed · 2 packed · 3 shipped · 4 delivered · 5 cancelled · 6 returned. Constants live in `src/features/orders/status.ts`.
- `order_list.source_user_id` = eb_vendor_list.id of the storefront the order came from (NULL = Sky house stock). Per-item ownership comes from `order_items.product_id → product_list.eb_vendor_id`.
- `order_list.user_type` / `order_type` / `source` default to MLM values from the old system; the app writes `customer` / `retail` / `storefront|marketplace`.
- `order_items`, `order_tracking`, `highl_produ` had no AUTO_INCREMENT in the dump — fixed by migration 002.
- `settings.key` is a reserved word — always quote it: `` `key` ``.
- `eb_messages.staff_id` = `operations_advisors.id` of the advisor speaking (NULL = "Sky team"). Admin replies are signed by the entrepreneur's primary advisor (`user_advisors`).
- `order_status_log.status` stores the numeric status code as a string (`"3"`), not the label.
- The dump had two orphan `cart_list` rows; migration 001 removes them. The new app keeps the shopper cart in the browser (localStorage) and validates prices at checkout.

## Adding a schema change
1. Create `db/migrations/0NN_short_name.sql` (next number). Use plain `ALTER TABLE ... ADD COLUMN` (MySQL 8 + MariaDB compatible).
2. `npm run db:migrate`.
3. Document the table/column here and in the feature's `docs/modules/*.md`.
