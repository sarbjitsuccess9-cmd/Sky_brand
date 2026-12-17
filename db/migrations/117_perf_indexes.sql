-- 117 — Performance: missing indexes on hot legacy tables + the cache-bust table used by src/lib/memo.ts.
-- Additive only: no column is changed or dropped, no row is touched. Every statement is idempotent (IF NOT EXISTS).
-- Why each index exists (the query it serves) is listed in docs/perf/RESULTS.md.

-- Orders: every Engine / Seller / Admin dashboard joins order_items to order_list and to product_list.
ALTER TABLE order_items
  ADD INDEX IF NOT EXISTS idx_perf_oi_order (order_id),
  ADD INDEX IF NOT EXISTS idx_perf_oi_product (product_id, order_id);

ALTER TABLE order_list
  ADD INDEX IF NOT EXISTS idx_perf_ol_status_date (status, date_created),
  ADD INDEX IF NOT EXISTS idx_perf_ol_date (date_created),
  ADD INDEX IF NOT EXISTS idx_perf_ol_email (customer_email);

-- Catalogue: category counts in the header/mega-menu, listing filters, product page gallery, reviews, wishlist.
ALTER TABLE product_list
  ADD INDEX IF NOT EXISTS idx_perf_pl_cat_live (category_id, status, delete_flag),
  ADD INDEX IF NOT EXISTS idx_perf_pl_live (status, delete_flag, total_views),
  ADD INDEX IF NOT EXISTS idx_perf_pl_eb_live (eb_vendor_id, delete_flag, status),
  ADD INDEX IF NOT EXISTS idx_perf_pl_sub_live (sub_id, status, delete_flag);

-- product_image.product_id is VARCHAR(150) in the legacy schema (the app always compares it with a string) -> prefix index.
ALTER TABLE product_image ADD INDEX IF NOT EXISTS idx_perf_pimg_product (product_id(40), image_order);
ALTER TABLE product_reviews ADD INDEX IF NOT EXISTS idx_perf_pr_product_status (product_id, status, created_at);
ALTER TABLE wishlist ADD INDEX IF NOT EXISTS idx_perf_wl_user (user_id, product_id);
ALTER TABLE sub_category ADD INDEX IF NOT EXISTS idx_perf_sc_primary (primary_id, status, delete_flag);
ALTER TABLE sky_sale_entries ADD INDEX IF NOT EXISTS idx_perf_se_product (product_id, status);

-- Sign-in lookups by e-mail (legacy tables had no e-mail index) and admin sign-up charts.
ALTER TABLE client_list ADD INDEX IF NOT EXISTS idx_perf_cl_email (email(191)), ADD INDEX IF NOT EXISTS idx_perf_cl_created (date_created);
ALTER TABLE users ADD INDEX IF NOT EXISTS idx_perf_users_email (email(100));
ALTER TABLE vendor_list ADD INDEX IF NOT EXISTS idx_perf_vl_email (email(100));
ALTER TABLE m_vendor_list ADD INDEX IF NOT EXISTS idx_perf_mvl_email (email(100));
ALTER TABLE eb_vendor_list ADD INDEX IF NOT EXISTS idx_perf_ebv_registered (registration_date);

-- Unread-message badges on every Engine page and the admin sidebar.
ALTER TABLE eb_messages
  ADD INDEX IF NOT EXISTS idx_perf_msg_unread (user_id, sender, read_at),
  ADD INDEX IF NOT EXISTS idx_perf_msg_team (sender, read_at);

-- Admin dashboard counters over growing log tables.
ALTER TABLE sky_automation_runs ADD INDEX IF NOT EXISTS idx_perf_arun_status (status, created_at);
ALTER TABLE sky_jobs ADD INDEX IF NOT EXISTS idx_perf_jobs_status (last_status);

-- Cross-process cache invalidation for src/lib/memo.ts: invalidate(tag) bumps `ver`; every server process polls this tiny table.
CREATE TABLE IF NOT EXISTS sky_cache_bust (
  tag        VARCHAR(80) NOT NULL PRIMARY KEY,
  ver        BIGINT UNSIGNED NOT NULL DEFAULT 1,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
