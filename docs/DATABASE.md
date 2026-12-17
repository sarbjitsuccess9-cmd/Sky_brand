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

- `sky_rate_limits` (116): shared rate-limit counters, used only when `RATE_LIMIT_STORE=db` (`k` PK, `hits`, `reset_at` ms epoch). Safe to truncate any time.
- `sky_cache_bust` (117): `tag` PK, `ver` — one row per table whose writes must reach every server process (`MEMO_TABLES` in `src/lib/memo.ts`). A write through `src/lib/db.ts` bumps `ver`; each process polls this tiny table about every 2 s and drops its in-process cache entries for the tag. Safe to truncate; missing table = caches fall back to their short TTL.
- `117_perf_indexes.sql` adds secondary indexes only (named `idx_perf_*`; no column changed): `order_items(order_id)`, `order_items(product_id, order_id)`, `order_list(status, date_created | date_created | customer_email)`, `product_list(category_id|status|delete_flag, status|delete_flag|total_views, eb_vendor_id|delete_flag|status, sub_id|status|delete_flag)`, `product_image(product_id(40), image_order)`, `product_reviews(product_id, status, created_at)`, `wishlist(user_id, product_id)`, `sub_category(primary_id, status, delete_flag)`, `sky_sale_entries(product_id, status)`, sign-in e-mail lookups on `client_list/users/vendor_list/m_vendor_list`, `eb_messages` unread badges, and two admin counters. `product_image.product_id` is VARCHAR in the legacy schema: always compare it with a string (`String(id)`) or the index is skipped. `order_list.source_user_id` is VARCHAR too (and holds non-numeric values such as `MNET9002`), so comparisons with a numeric id cannot use an index; it was deliberately left alone.
- Query timing: set `PERF_LOG=1` to make `src/lib/db.ts` count/time every statement and write `.perf/db-stats.json` (slow ones — over `PERF_SLOW_MS`, default 50 — also go to stderr). Pool size: `DB_POOL` (default 20). See `docs/perf/RESULTS.md`.

## Applying migrations on a live host
* With a terminal: `npm run db:migrate` (from the app folder, with the live `DB_*` variables set).
* Without a terminal (e.g. a Git-import web app): set `AUTO_MIGRATE=1` in the host's environment variables. `npm start` (scripts/start.mjs) then runs the same migrator before the server starts; a failure is logged and the site still starts on the old schema. Back up the database before the first run after a big update.
