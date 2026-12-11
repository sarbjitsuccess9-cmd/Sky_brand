-- KA: keyword management + advertising platform ("Sky Ads"). Additive only — no legacy table or column is touched.
-- Docs: docs/modules/keywords-ads.md. Code: src/features/keywords, src/features/ads.
-- Existing systems stay as they are: seller_ad_campaigns (Seller Hub CPC ads) and sky_highlights/sky_promotions (visibility module).
-- Sky Ads adds paid placements for anyone (members and outside businesses) and serves both through one getAds().

/* ───────────────────────── Keywords ───────────────────────── */

CREATE TABLE IF NOT EXISTS sky_keyword_clusters (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(120) NOT NULL,
  topic       VARCHAR(80)  NOT NULL DEFAULT '',
  description VARCHAR(255) NULL,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_kwc_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_keywords (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  term            VARCHAR(160) NOT NULL,
  term_norm       VARCHAR(160) NOT NULL,                    -- lower-case, single spaces; unique per language
  language        VARCHAR(10)  NOT NULL DEFAULT 'en',
  intent          ENUM('informational','commercial','transactional','navigational') NOT NULL DEFAULT 'informational',
  difficulty      TINYINT UNSIGNED NULL,                    -- 0..100, from your SEO tool (manual)
  priority        TINYINT UNSIGNED NOT NULL DEFAULT 3,      -- 1 low .. 5 must-win
  monthly_volume  INT NULL,                                 -- manual / imported
  status          ENUM('idea','target','active','paused','retired') NOT NULL DEFAULT 'idea',
  cluster_id      INT NULL,
  notes           TEXT NULL,
  owner_staff_id  INT NULL,                                 -- users.id of the staff member who owns the keyword
  source          ENUM('manual','import','search_log','seo') NOT NULL DEFAULT 'manual',
  created_by      INT NULL,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_kw_term (term_norm, language),
  KEY idx_kw_status (status, priority),
  KEY idx_kw_cluster (cluster_id),
  KEY idx_kw_owner (owner_staff_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Which page / post / product / category / city page is meant to rank for the keyword. Two primary targets = cannibalisation.
CREATE TABLE IF NOT EXISTS sky_keyword_targets (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  keyword_id    INT NOT NULL,
  target_type   ENUM('page','blog','product','category','city','store','other') NOT NULL DEFAULT 'page',
  target_ref    VARCHAR(190) NOT NULL DEFAULT '',            -- what staff typed (slug, id, path)
  target_path   VARCHAR(255) NOT NULL,                       -- resolved site path, e.g. /blog/gst-basics
  target_title  VARCHAR(190) NULL,
  is_primary    TINYINT(1) NOT NULL DEFAULT 1,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_kwt (keyword_id, target_path),
  KEY idx_kwt_path (target_path)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Search position over time (manual entry or CSV import). position 0 = not in the first 100.
CREATE TABLE IF NOT EXISTS sky_keyword_ranks (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  keyword_id  INT NOT NULL,
  engine      VARCHAR(20) NOT NULL DEFAULT 'google',
  tracked_on  DATE NOT NULL,
  position    SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  url         VARCHAR(255) NULL,
  source      ENUM('manual','import') NOT NULL DEFAULT 'manual',
  created_by  INT NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_kwr (keyword_id, engine, tracked_on),
  KEY idx_kwr_day (tracked_on)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- On-site searches staff chose to ignore in the "what people search for" miner.
CREATE TABLE IF NOT EXISTS sky_keyword_dismissed (
  q_norm       VARCHAR(160) NOT NULL PRIMARY KEY,
  reason       VARCHAR(60)  NOT NULL DEFAULT 'ignored',
  dismissed_by INT NULL,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

/* ───────────────────────── Sky Ads ───────────────────────── */

-- Inventory: every place an ad can appear, with size, formats and price.
CREATE TABLE IF NOT EXISTS sky_ad_slots (
  slot_key        VARCHAR(40)  NOT NULL PRIMARY KEY,
  label           VARCHAR(100) NOT NULL,
  description     VARCHAR(255) NULL,
  location        VARCHAR(120) NOT NULL DEFAULT '',          -- where it shows (for the rate card)
  formats         VARCHAR(40)  NOT NULL DEFAULT 'image,text', -- image,video,text
  width           SMALLINT UNSIGNED NOT NULL DEFAULT 728,
  height          SMALLINT UNSIGNED NOT NULL DEFAULT 90,
  price_model     ENUM('cpm','cpc','flat_day') NOT NULL DEFAULT 'cpm',
  price           DECIMAL(10,2) NOT NULL DEFAULT 0,          -- ₹ per 1000 views | per click | per day
  max_ads         TINYINT UNSIGNED NOT NULL DEFAULT 1,       -- ads shown together
  highlight_slot  VARCHAR(40)  NOT NULL DEFAULT '',          -- matching sky_promo_prices slot (visibility module), '' = none
  is_active       TINYINT(1)   NOT NULL DEFAULT 1,
  sort_order      SMALLINT     NOT NULL DEFAULT 0,
  updated_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Advertiser accounts. Members (entrepreneur / vendor / retailer / pro …) are keyed by role+id; outside businesses are created by staff.
CREATE TABLE IF NOT EXISTS sky_ad_advertisers (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  ref_key          VARCHAR(60)  NOT NULL,                    -- "entrepreneur:12" | "ext:<id>"
  owner_role       VARCHAR(20)  NOT NULL,                    -- entrepreneur | vendor | retailer | pro | external
  owner_id         INT          NOT NULL DEFAULT 0,
  name             VARCHAR(160) NOT NULL,
  contact_name     VARCHAR(120) NULL,
  contact_email    VARCHAR(160) NULL,                        -- staff-only; never shown to other businesses
  contact_phone    VARCHAR(30)  NULL,
  gstin            VARCHAR(20)  NULL,
  status           ENUM('active','suspended') NOT NULL DEFAULT 'active',
  trusted          TINYINT(1)   NOT NULL DEFAULT 0,          -- campaigns skip review when flag ads_auto_approve is on
  balance          DECIMAL(14,4) NOT NULL DEFAULT 0,         -- pre-paid wallet (₹)
  notes            TEXT NULL,
  created_by_staff INT NULL,
  created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_adv_ref (ref_key),
  KEY idx_adv_owner (owner_role, owner_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_ad_campaigns (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  advertiser_id  INT NOT NULL,
  name           VARCHAR(160) NOT NULL,
  slot_key       VARCHAR(40)  NOT NULL,
  format         ENUM('image','video','text') NOT NULL DEFAULT 'image',
  headline       VARCHAR(120) NOT NULL DEFAULT '',
  body           VARCHAR(240) NOT NULL DEFAULT '',
  cta_label      VARCHAR(30)  NOT NULL DEFAULT 'Learn more',
  image_path     VARCHAR(255) NULL,
  video_path     VARCHAR(255) NULL,
  link_url       VARCHAR(255) NOT NULL DEFAULT '',
  target_type    ENUM('none','brand','product') NOT NULL DEFAULT 'none', -- what the ad promotes (used to avoid doubling a highlight)
  target_role    VARCHAR(20)  NOT NULL DEFAULT '',
  target_id      INT          NOT NULL DEFAULT 0,
  price_model    ENUM('cpm','cpc','flat_day') NOT NULL DEFAULT 'cpm',
  rate           DECIMAL(10,2) NOT NULL DEFAULT 0,           -- snapshot of the slot price (staff may negotiate)
  budget_total   DECIMAL(12,2) NOT NULL DEFAULT 0,
  daily_budget   DECIMAL(12,2) NOT NULL DEFAULT 0,
  start_date     DATE NOT NULL,
  end_date       DATE NULL,
  freq_cap       TINYINT UNSIGNED NOT NULL DEFAULT 3,        -- max views per visitor per day, 0 = unlimited
  targeting      TEXT NULL,                                  -- JSON {keywords,categories,states,cities,roles,plans}
  status         ENUM('draft','pending','approved','paused','rejected','ended') NOT NULL DEFAULT 'draft',
  pause_reason   VARCHAR(40) NULL,                           -- advertiser | balance | staff | fraud
  reject_reason  VARCHAR(255) NULL,
  reviewed_by    INT NULL,
  reviewed_at    DATETIME NULL,
  submitted_at   DATETIME NULL,
  impressions    BIGINT NOT NULL DEFAULT 0,
  clicks         BIGINT NOT NULL DEFAULT 0,
  spend          DECIMAL(14,4) NOT NULL DEFAULT 0,
  created_by_staff INT NULL,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_adc_serve (slot_key, status, start_date),
  KEY idx_adc_adv (advertiser_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_ad_stats_daily (
  campaign_id  INT NOT NULL,
  day          DATE NOT NULL,
  impressions  INT NOT NULL DEFAULT 0,
  clicks       INT NOT NULL DEFAULT 0,
  invalid_clicks INT NOT NULL DEFAULT 0,
  spend        DECIMAL(12,4) NOT NULL DEFAULT 0,
  flat_charged TINYINT(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (campaign_id, day),
  KEY idx_ads_day (day)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Views per visitor per campaign per day (frequency cap + duplicate impression filter). Purged after 3 days.
CREATE TABLE IF NOT EXISTS sky_ad_freq (
  campaign_id INT NOT NULL,
  visitor     CHAR(16) NOT NULL,
  day         DATE NOT NULL,
  n           SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (campaign_id, visitor, day),
  KEY idx_adf_day (day)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Every click attempt with its verdict (valid = charged). Kept 60 days for fraud review.
CREATE TABLE IF NOT EXISTS sky_ad_clicks (
  id          BIGINT AUTO_INCREMENT PRIMARY KEY,
  campaign_id INT NOT NULL,
  visitor     CHAR(16) NOT NULL,
  ip_hash     CHAR(16) NOT NULL,
  valid       TINYINT(1) NOT NULL DEFAULT 1,
  reason      VARCHAR(30) NULL,                              -- duplicate | burst | self | bot | no_balance | inactive
  charged     DECIMAL(10,4) NOT NULL DEFAULT 0,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_adk_camp (campaign_id, created_at),
  KEY idx_adk_ip (ip_hash, campaign_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_ad_flags (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  campaign_id   INT NULL,
  advertiser_id INT NULL,
  kind          VARCHAR(30) NOT NULL,                        -- click_burst | high_ctr | repeat_ip | policy | manual
  severity      ENUM('low','medium','high') NOT NULL DEFAULT 'medium',
  detail        VARCHAR(255) NOT NULL DEFAULT '',
  dedupe_key    VARCHAR(80) NOT NULL,
  status        ENUM('open','dismissed','actioned') NOT NULL DEFAULT 'open',
  resolved_by   INT NULL,
  resolved_at   DATETIME NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_adflag (dedupe_key),
  KEY idx_adflag_status (status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Money in and out of wallets. amount is signed (+ credit, − debit). Spend rows are one per campaign per day (upserted).
CREATE TABLE IF NOT EXISTS sky_ad_ledger (
  id            BIGINT AUTO_INCREMENT PRIMARY KEY,
  advertiser_id INT NOT NULL,
  kind          ENUM('topup','spend','refund','adjust','bonus') NOT NULL,
  amount        DECIMAL(14,4) NOT NULL,
  ref_type      VARCHAR(20) NOT NULL DEFAULT '',             -- topup | campaign | refund | staff
  ref_key       VARCHAR(40) NOT NULL DEFAULT '',             -- topup id | "<campaign>:<day>" | refund id | random
  note          VARCHAR(255) NULL,
  staff_id      INT NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_adl_ref (advertiser_id, ref_type, ref_key),
  KEY idx_adl_adv (advertiser_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Wallet top-ups paid through src/features/payments (purpose ad_wallet). The receipt number is assigned when paid.
CREATE TABLE IF NOT EXISTS sky_ad_topups (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  advertiser_id INT NOT NULL,
  amount        DECIMAL(12,2) NOT NULL,                      -- credited to the wallet (before GST)
  gst_percent   DECIMAL(5,2)  NOT NULL DEFAULT 18,
  status        ENUM('pending_payment','paid','cancelled') NOT NULL DEFAULT 'pending_payment',
  payment_id    INT NULL,
  receipt_no    VARCHAR(30) NULL,
  paid_at       DATETIME NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_adt_adv (advertiser_id, status),
  UNIQUE KEY uq_adt_receipt (receipt_no)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_ad_refunds (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  advertiser_id INT NOT NULL,
  amount        DECIMAL(12,2) NOT NULL,
  status        ENUM('requested','approved','paid','rejected') NOT NULL DEFAULT 'requested',
  reason        VARCHAR(255) NULL,
  staff_note    VARCHAR(255) NULL,
  requested_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  decided_by    INT NULL,
  decided_at    DATETIME NULL,
  KEY idx_adr_status (status, requested_at),
  KEY idx_adr_adv (advertiser_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Approval history with the policy checklist the reviewer ticked.
CREATE TABLE IF NOT EXISTS sky_ad_review_log (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  campaign_id  INT NOT NULL,
  staff_id     INT NULL,
  action       VARCHAR(20) NOT NULL,                         -- submitted | approved | rejected | paused | resumed | ended | edited
  note         VARCHAR(255) NULL,
  checklist    TEXT NULL,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_adrl_camp (campaign_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- "Advertise with us" enquiries from the public page (outside businesses). Staff turn them into advertiser accounts.
CREATE TABLE IF NOT EXISTS sky_ad_enquiries (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  name           VARCHAR(120) NOT NULL,
  business       VARCHAR(160) NOT NULL DEFAULT '',
  email          VARCHAR(160) NOT NULL,
  phone          VARCHAR(30)  NOT NULL DEFAULT '',
  city           VARCHAR(80)  NOT NULL DEFAULT '',
  budget_band    VARCHAR(30)  NOT NULL DEFAULT '',
  goal           VARCHAR(60)  NOT NULL DEFAULT '',
  message        TEXT NULL,
  status         ENUM('new','contacted','converted','closed') NOT NULL DEFAULT 'new',
  advertiser_id  INT NULL,
  staff_note     VARCHAR(255) NULL,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_ade_status (status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_ad_settings (
  setting_key   VARCHAR(60) NOT NULL PRIMARY KEY,
  setting_value VARCHAR(255) NOT NULL,
  description   VARCHAR(255) NULL,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
