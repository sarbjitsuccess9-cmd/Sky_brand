-- Visibility, ranking, highlights, ads and reviews. Additive only (no legacy table is touched).
-- Docs: docs/modules/visibility.md. Code: src/features/visibility, src/features/reviews.

-- Explicit highlights: admin-made, bought as an ad (source ad_campaign), plan perks (source plan) or automatic.
CREATE TABLE IF NOT EXISTS sky_highlights (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  target_type  ENUM('brand','product','course','service','webinar','category','page') NOT NULL,
  target_role  VARCHAR(20)  NOT NULL DEFAULT '',            -- brand only: entrepreneur | vendor | retailer | sky (target_id 0)
  target_id    INT          NOT NULL DEFAULT 0,             -- brand: eb_vendor_list / vendor_list / b_vendor_list id; product: product_list.id; course: tutorials.id; service: consultants.id; webinar: sky_events.id; category: category_list.id
  scope        ENUM('global','category','state','city','country','page-slot') NOT NULL DEFAULT 'global',
  scope_value  VARCHAR(120) NOT NULL DEFAULT '',            -- category id / state / city / country / slot name, matching `scope`
  slot         VARCHAR(40)  NOT NULL DEFAULT '',            -- home_hero | home_rail | category_top | search_top | product_related | course_rail | webinar_rail ('' = every slot)
  weight       SMALLINT     NOT NULL DEFAULT 50,            -- 1..100, higher shows first
  label        VARCHAR(30)  NOT NULL DEFAULT 'Featured',    -- Sponsored | Featured | Sky Brand
  note         VARCHAR(255) NULL,
  starts_at    DATETIME     NULL,
  ends_at      DATETIME     NULL,
  is_active    TINYINT(1)   NOT NULL DEFAULT 1,
  created_by   INT          NULL,                           -- users.id of staff
  source       ENUM('admin','plan','ad_campaign','auto') NOT NULL DEFAULT 'admin',
  owner_role   VARCHAR(20)  NULL,                           -- who paid (ad_campaign)
  owner_id     INT          NULL,
  promotion_id INT          NULL,                           -- sky_promotions.id
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_hl_active (is_active, target_type, target_id),
  KEY idx_hl_window (is_active, starts_at, ends_at),
  KEY idx_hl_promo (promotion_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Impressions and clicks per highlight per day (written by /api/visibility/track).
CREATE TABLE IF NOT EXISTS sky_highlight_stats (
  highlight_id INT NOT NULL,
  day          DATE NOT NULL,
  impressions  INT NOT NULL DEFAULT 0,
  clicks       INT NOT NULL DEFAULT 0,
  PRIMARY KEY (highlight_id, day)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Editable ranking policy: weights, tier order and sizes, Sky-own boost, plan perks. One row per setting (JSON or scalar text).
CREATE TABLE IF NOT EXISTS sky_rank_settings (
  setting_key   VARCHAR(60)  NOT NULL PRIMARY KEY,
  setting_value TEXT         NOT NULL,
  description   VARCHAR(255) NULL,
  updated_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Price list for ad placements (rupees per day per slot). Location scope multipliers live in sky_rank_settings.scope_multipliers.
CREATE TABLE IF NOT EXISTS sky_promo_prices (
  slot          VARCHAR(40)   NOT NULL PRIMARY KEY,
  label         VARCHAR(80)   NOT NULL,
  description   VARCHAR(255)  NULL,
  price_per_day DECIMAL(10,2) NOT NULL DEFAULT 0,
  min_days      SMALLINT      NOT NULL DEFAULT 3,
  max_days      SMALLINT      NOT NULL DEFAULT 90,
  weight        SMALLINT      NOT NULL DEFAULT 70,           -- highlight weight a purchase in this slot gets
  target_types  VARCHAR(80)   NOT NULL DEFAULT 'brand,product,course', -- which targets may buy it
  is_active     TINYINT(1)    NOT NULL DEFAULT 1,
  sort_order    SMALLINT      NOT NULL DEFAULT 0,
  updated_at    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One row per placement bought. Paid through src/features/payments (purpose 'promotion'); fulfilment creates sky_highlights rows.
CREATE TABLE IF NOT EXISTS sky_promotions (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  owner_role     VARCHAR(20)   NOT NULL,                      -- entrepreneur | vendor | retailer
  owner_id       INT           NOT NULL,
  target_type    ENUM('brand','product','course') NOT NULL,
  target_id      INT           NOT NULL DEFAULT 0,
  slot           VARCHAR(40)   NOT NULL,
  scope          ENUM('global','category','state','city','country') NOT NULL DEFAULT 'global',
  scope_value    VARCHAR(120)  NOT NULL DEFAULT '',
  days           SMALLINT      NOT NULL,
  free_days      SMALLINT      NOT NULL DEFAULT 0,             -- covered by the plan's monthly free highlight days
  price_per_day  DECIMAL(10,2) NOT NULL DEFAULT 0,
  amount         DECIMAL(10,2) NOT NULL DEFAULT 0,             -- before GST, after free days
  gst_percent    DECIMAL(5,2)  NOT NULL DEFAULT 18,
  weight         SMALLINT      NOT NULL DEFAULT 70,
  status         ENUM('pending_payment','active','expired','cancelled') NOT NULL DEFAULT 'pending_payment',
  payment_id     INT           NULL,
  starts_at      DATETIME      NULL,
  ends_at        DATETIME      NULL,
  highlight_id   INT           NULL,
  created_at     DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_promo_owner (owner_role, owner_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Views / impressions / clicks de-duplication (visitor hash + bucket). Rows older than 45 days are purged by the tracker.
CREATE TABLE IF NOT EXISTS sky_view_hits (
  kind      VARCHAR(12) NOT NULL,                              -- view | imp | clk
  scope_key VARCHAR(40) NOT NULL,                              -- e.g. course:12, brand:entrepreneur:201, hl:7
  visitor   CHAR(16)    NOT NULL,
  bucket    VARCHAR(16) NOT NULL,                              -- day (YYYY-MM-DD) or hour (YYYY-MM-DDTHH)
  created_at DATETIME   NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (kind, scope_key, visitor, bucket),
  KEY idx_hits_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Sales / uses counters (refreshed in bulk, at most every 30 minutes) so ranking never scans order_items per row.
CREATE TABLE IF NOT EXISTS sky_rank_stats (
  target_type VARCHAR(20) NOT NULL,                            -- product | course | consultant | webinar
  target_id   INT         NOT NULL,
  sales_30d   INT         NOT NULL DEFAULT 0,
  sales_total INT         NOT NULL DEFAULT 0,
  uses_total  INT         NOT NULL DEFAULT 0,                  -- enrolments / bookings / RSVPs
  refreshed_at DATETIME   NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (target_type, target_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Reviews of anything: product | business | course | service | webinar | consultant.
-- (Another workstream may have created this table first; the ALTERs below make both shapes identical.)
CREATE TABLE IF NOT EXISTS sky_reviews (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  target_type   VARCHAR(20)  NOT NULL,
  target_role   VARCHAR(20)  NOT NULL DEFAULT '',              -- business reviews: entrepreneur | vendor | retailer | sky
  target_id     INT          NOT NULL,
  reviewer_role VARCHAR(20)  NOT NULL,
  reviewer_id   INT          NOT NULL,
  reviewer_name VARCHAR(120) NOT NULL DEFAULT '',
  ref_type      VARCHAR(20)  NULL,                             -- order | enrolment | booking | request | event
  ref_id        INT          NULL,
  verified      TINYINT(1)   NOT NULL DEFAULT 0,
  rating        TINYINT      NOT NULL,
  title         VARCHAR(160) NULL,
  body          TEXT         NULL,
  photos        TEXT         NULL,                             -- JSON array of image paths
  status        VARCHAR(12)  NOT NULL DEFAULT 'published',     -- pending | published | hidden
  reply_body    TEXT         NULL,
  reply_at      DATETIME     NULL,
  reply_by_role VARCHAR(20)  NULL,
  reply_by_id   INT          NULL,
  helpful_count INT          NOT NULL DEFAULT 0,
  report_count  INT          NOT NULL DEFAULT 0,
  hidden_reason VARCHAR(200) NULL,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_review_once (target_type, target_role, target_id, reviewer_role, reviewer_id),
  KEY idx_review_target (target_type, target_id, status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE sky_reviews
  MODIFY COLUMN target_type VARCHAR(20) NOT NULL,
  MODIFY COLUMN status VARCHAR(12) NOT NULL DEFAULT 'published',
  ADD COLUMN IF NOT EXISTS target_role   VARCHAR(20)  NOT NULL DEFAULT '' AFTER target_type,
  ADD COLUMN IF NOT EXISTS reviewer_name VARCHAR(120) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS ref_type      VARCHAR(20)  NULL,
  ADD COLUMN IF NOT EXISTS ref_id        INT          NULL,
  ADD COLUMN IF NOT EXISTS verified      TINYINT(1)   NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS title         VARCHAR(160) NULL,
  ADD COLUMN IF NOT EXISTS body          TEXT         NULL,
  ADD COLUMN IF NOT EXISTS photos        TEXT         NULL,
  ADD COLUMN IF NOT EXISTS reply_body    TEXT         NULL,
  ADD COLUMN IF NOT EXISTS reply_at      DATETIME     NULL,
  ADD COLUMN IF NOT EXISTS reply_by_role VARCHAR(20)  NULL,
  ADD COLUMN IF NOT EXISTS reply_by_id   INT          NULL,
  ADD COLUMN IF NOT EXISTS helpful_count INT          NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS report_count  INT          NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS hidden_reason VARCHAR(200) NULL,
  ADD INDEX IF NOT EXISTS idx_review_target (target_type, target_id, status, created_at);

CREATE TABLE IF NOT EXISTS sky_review_votes (
  review_id  INT         NOT NULL,
  voter_role VARCHAR(20) NOT NULL,
  voter_id   INT         NOT NULL,
  created_at DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (review_id, voter_role, voter_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_review_reports (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  review_id     INT          NOT NULL,
  reporter_role VARCHAR(20)  NOT NULL,
  reporter_id   INT          NOT NULL,
  reason        VARCHAR(255) NOT NULL DEFAULT '',
  status        VARCHAR(12)  NOT NULL DEFAULT 'open',          -- open | dismissed | actioned
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_report_once (review_id, reporter_role, reporter_id),
  KEY idx_report_status (status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Cached rating aggregate per target. `bayes` = (prior_mean × prior_weight + sum) / (prior_weight + count) — see sky_rank_settings.
CREATE TABLE IF NOT EXISTS sky_rating_summary (
  target_type  VARCHAR(20)  NOT NULL,
  target_role  VARCHAR(20)  NOT NULL DEFAULT '',
  target_id    INT          NOT NULL,
  rating_avg   DECIMAL(4,3) NOT NULL DEFAULT 0,
  rating_count INT          NOT NULL DEFAULT 0,
  c1 INT NOT NULL DEFAULT 0, c2 INT NOT NULL DEFAULT 0, c3 INT NOT NULL DEFAULT 0, c4 INT NOT NULL DEFAULT 0, c5 INT NOT NULL DEFAULT 0,
  bayes        DECIMAL(4,3) NOT NULL DEFAULT 0,
  updated_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (target_type, target_role, target_id),
  KEY idx_summary_bayes (target_type, bayes)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
