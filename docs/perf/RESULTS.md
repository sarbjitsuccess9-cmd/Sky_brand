# Performance results: measurement + database (P1)

Nothing visible changed: no design, copy, behaviour or feature edits. Only SQL, a cache layer, a pool setting and one additive migration.
Baseline method and raw numbers: [BASELINE.md](BASELINE.md). Raw runs: `ab-before-*.json`, `ab-after-*.json` (this folder).

How it was measured: production build (`npm run build`, `next start`), closed-loop load generator in `scripts/perf/`, a weighted realistic mix
(public + logged-in customer / entrepreneur / seller / network / admin). "Before" = HEAD build, "after" = HEAD + only the P1 changes, both run
interleaved against the same database on a shared 4 vCPU box (load average 3 to 10 from other work), so wall-clock numbers are noisy.
CPU per request (from `/proc`) is the noise-robust metric.

## 1. Load mix, demo data (median of 3 runs x 20 s at concurrency 50)

| metric | before | after | change |
|---|---|---|---|
| requests / second | 25.6 | 29.2 | +14% |
| latency p50 (ms) | 2149 | 1958 | -9% |
| latency p95 (ms) | 3716 | 3264 | -12% |
| latency p99 (ms) | 4281 | 4884 | noise (+14%) |
| app server CPU per request (ms) | 40.19 | 37.29 | -7% |
| MariaDB CPU per request (ms) | 11.55 | 9.57 | -17% (individual pairs -27 to -35%) |
| server RSS idle (MB) | 199 | 198 | 0 |
| server RSS peak under load (MB) | 744 | 660 | -11% |
| errors (5xx / connection) | 0 | 0 | |

Concurrency 200 (1 run): 27.5 to 31.3 req/s, p50 8.7 s to 7.2 s, app CPU/req 40.75 to 38.98 ms, DB CPU/req 12.48 to 9.92 ms, RSS peak 840 to 763 MB, 0 errors.
(p95/p99 at 200 were within noise: 18.0 to 20.3 s.)

Why the gain on demo data is modest: one Node process is CPU bound by React server rendering (home HTML is about 700 KB, about 40 ms app CPU per
request), not by the database. The database was about 12 ms of CPU per request and that fell by roughly a fifth. The big wins are where data grows (section 3).
The single-user per-page median table in the JSON/report output is within +/- 25% run to run on this box and should not be read as a signal on demo data.

## 2. SQL statements per request (demo data, PERF_LOG slow-log profile)

| page | before | after |
|---|---|---|
| home | 34 | 18 |
| shop list | 14 | 5 |
| shop category | 37 | 26 |
| product | 32 | 20 |
| search | 16 | 6.8 |
| blog | 9 | 4 |
| /future | 7 | 2 |
| /you | 17 | 10 |
| account | 10 | 3 |
| wishlist | 6 | 1 |
| engine home | 22 | 17 (rows examined 5,861 to 307) |
| engine products | 13 | 11 |
| engine orders | 14 | 12 |
| seller hub | 26 | 18 |
| seller products | 15 | 14 |
| network home | 17 | 15 |
| admin dashboard | 40 | 39 |

Also removed: two write statements (INSERT IGNORE + UPDATE) that ran on every ranked listing request, and a market refresh check on every request.

## 3. Scale test (scratch DB `skybrand_scale`: 4,352 products, 30,000 orders, 75,000 order items)

Single-user median ms, HEAD build with no new indexes vs new build with migration 117 (`scripts/perf/scale-db.sh`, `scale-probe.mjs`):

| page | before | after |
|---|---|---|
| home | 298 | 255 |
| shop list | 134 | 104 |
| shop category | 102 | 90 |
| product | 71 | 43 |
| search | 70 | 77 (noise) |
| /you | 453 | 111 |
| customer account | 245 | 45 |
| engine home | 49,975 | 146 |
| engine products | 3,096 | 153 |
| engine orders | 49,922 | 172 |
| seller hub | over 60,000 (timeout) | 280 |
| seller products | 12,624 | 236 |
| network home | 39 | 27 |
| admin dashboard | 268 | 166 |
| admin orders | 359 | 53 |

An earlier 100k-order test took 13 s for a customer account page and minutes for Engine pages without the indexes. The demo database is too small to show this, but a real catalogue and order history would have hit it.

## 4. DB pool

`DB_POOL` (default 20), `maxIdle` 5, `idleTimeout` 60 s, keepAlive on. Test at concurrency 100: pool 4 / 20 / 60 gave 34.5 / 30.5 / 35.9 req/s, all within noise (the box is CPU bound), so the default stays at 20 (enough headroom, small footprint).

## 5. Cache invalidation (admin edits show immediately)

Tested through the real admin UI (Playwright) with two server processes on one DB:

| edit | same process | other process |
|---|---|---|
| setting `support_phone` | immediate | about 3.7 s |
| category rename | immediate | about 0.9 s |

Both were reverted and verified; no test rows remain. Cross-process invalidation uses the `sky_cache_bust` table, polled at most every 2 s.

Role sweep on the after build (real browser, production build): public, customer, entrepreneur, seller, network, admin = 119 pages, 0 flagged (no 5xx, no console/page errors).
`/account/orders` as a list is a 404 on HEAD too (route does not exist), so it is not in the sweep.

## 6. What changed

New:
- `src/lib/memo.ts`: `memo(key, ttlMs, loader, tags)`, `invalidate`, `invalidateAll`, `noteWrites`, `memoStats`. Tags are table names; `src/lib/db.ts` drops matching entries automatically after any `exec()` / committed `transaction()` that writes the table, and bumps `sky_cache_bust` so other processes hear within about 2 s. In-flight loads are shared; values are returned as clones. `MEMO_OFF=1` bypasses it. `product_list` is intentionally not a tag (written on every product view).
- `db/migrations/117_perf_indexes.sql`: all `idx_perf_*` indexes plus the `sky_cache_bust` table. Idempotent (`ADD INDEX IF NOT EXISTS`), additive, no legacy columns touched.
  - order_items(order_id), (product_id, order_id): order detail, seller/engine order lists, best-sellers
  - order_list(status, date_created), (date_created), (customer_email): admin orders, account, dashboards
  - product_list(category_id, status, delete_flag), (status, delete_flag, total_views), (eb_vendor_id, delete_flag, status), (sub_id, status, delete_flag): shop lists, category counts, engine/seller product lists
  - product_image(product_id(40), image_order): VARCHAR column, compare as string
  - product_reviews(product_id, status, created_at); wishlist(user_id, product_id); sub_category(primary_id, status, delete_flag); sky_sale_entries(product_id, status)
  - client_list email(191) + date_created; users / vendor_list / m_vendor_list email(100): login lookups
  - eb_vendor_list(registration_date); eb_messages (user_id, sender, read_at), (sender, read_at): unread badges
  - sky_automation_runs(status, created_at); sky_jobs(last_status)
- `scripts/perf/` (scenarios, bench, run, report, profile-queries, scale-db.sh, scale-probe): repeatable benchmark. Usage in BASELINE.md.

Edited:
- `src/lib/db.ts`: pool tuning, `PERF_LOG=1` per-statement stats (off by default; writes `.perf/db-stats.json`, logs statements over `PERF_SLOW_MS`, default 50), write hook for cache invalidation.
- Memoized (tags in brackets): `src/lib/settings.ts` getSettings [settings, 30 s]; `seo/social.ts` handles [sky_social_handles, 30 s]; `catalog/queries.ts` categories, banners, home features, business modules (30 s) and `getProduct` per request via `cache()`; `appConfig/queries.ts` [sky_app_config]; `admin/flags.ts` [sky_feature_flags, 8 s; `clearFlagCache()` now invalidates]; `visibility/settings.ts` rank settings / active highlights; `visibility/sql.ts` promoted pick (30 s); `home/plans.ts` [subscription_plans, sky_plan_details]; `home/queries.ts` platform stats (60 s); `coupons/grants.ts` plan on sale (15 s).
- Per-request dedupe with React `cache()`: engine `unreadTeamMessages`, admin `attentionCounts`, mlm media `segments`, seller `getProfile` / `shellCounts`.
- `visibility/stats.ts` and `market/aggregate.ts`: refresh/claim checks throttled to once per 60 s per process (previously a DB write on every request).
- `CLAUDE.md` (rule 11), `docs/DATABASE.md`, `.gitignore` (`.perf/`).

## 7. Not done, and why

- Ranking `ORDER BY` correlated subqueries (the product-card SELECT is about 75 ms at 4.3k products, linear in catalogue size; home runs it 4 times). Fixing it needs a materialized rank score column and a refresh job: a design change beyond a safe drop-in. Best follow-up, together with P2 page caching.
- `listStorefronts` and per-user rows: not cached (privacy / per-user correctness).
- Admin RBAC (`loadAccessFor`): not cached; a stale permission inside an action is a security risk.
- `order_list.source_user_id` index: the column is VARCHAR holding non-numeric ids (e.g. `MNET9002`), so a numeric compare cannot use it; legacy column left alone.
- Universal SELECT de-dupe inside `db.ts`: clone cost and stale-read risk outweighed the gain; targeted `cache()` was used instead.
- `listProducts` result caching: needs many tags and is page-cache territory (P2).
- Payment plan reads (`getSalePlan`): never cached, money path.
- Accepted lags (all invalidate immediately on admin writes through the app; the lag only applies if rows change outside it): category `product_count` up to 30 s, highlights up to 10 s, promoted pick up to 30 s.
- Multi-process deployments rely on migration 117 (`sky_cache_bust`); without it each process still invalidates itself immediately but others wait for the TTL.
- A single Node process stays CPU bound on SSR (about 40 ms per request). Beyond this the levers are P2 (page caching, smaller HTML) and P3 (multi-process / deployment). Also recommend setting MariaDB `innodb_buffer_pool_size` above the 128 MB default on the production host.

## 8. Notes for the team

- Migration is `117_perf_indexes.sql` (116 is P3's `rate_limits`). It is already applied to the dev DB `skybrand` and recorded in `sky_migrations`.
- `src/features/market/aggregate.ts` also carries P3's `withDbLock` change in the working tree; my hunk is only the 60 s `refreshIfStale` gate.
