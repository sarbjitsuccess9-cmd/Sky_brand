-- Lead generator & marketing hub (src/features/leadgen, docs/modules/leadgen.md).
-- Members = (user_role, user_id): entrepreneur → eb_vendor_list.id, vendor → vendor_list.id, retailer → b_vendor_list.id.

-- Selling / ads platforms we connect to (reference data, db/seeds/074_leadgen.sql).
CREATE TABLE IF NOT EXISTS sky_platforms (
  slug         VARCHAR(40)  NOT NULL PRIMARY KEY,
  name         VARCHAR(80)  NOT NULL,
  kind         ENUM('marketplace','social_shop','local','b2b','ads') NOT NULL,
  domains      VARCHAR(255) NOT NULL DEFAULT '*',      -- comma list of allowed hosts for the store link; '*' = any domain (own website)
  legacy_code  VARCHAR(20)  NULL,                      -- marketplace_integrations.code (PHP) — Engine connections are mirrored to user_marketplace
  color        VARCHAR(80)  NULL,                      -- tailwind gradient stops for the tile
  blurb        VARCHAR(200) NULL,
  sort_order   INT          NOT NULL DEFAULT 0,
  is_active    TINYINT(1)   NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A member's link to a selling platform: live with their store link, or "setup requested" (a rep helps them open one).
CREATE TABLE IF NOT EXISTS sky_platform_connections (
  id            INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_role     VARCHAR(20)  NOT NULL,
  user_id       INT          NOT NULL,
  platform      VARCHAR(40)  NOT NULL,                 -- sky_platforms.slug
  store_url     VARCHAR(255) NULL,
  status        ENUM('connected','setup_requested','disconnected') NOT NULL DEFAULT 'connected',
  contact_phone VARCHAR(20)  NULL,
  note          VARCHAR(500) NULL,
  connected_at  DATETIME     NULL,
  requested_at  DATETIME     NULL,
  updated_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_platform_conn (user_role, user_id, platform)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Lead-generator access per member: free first month, then Summit+ plan (entrepreneurs) or impression credits.
CREATE TABLE IF NOT EXISTS leadgen_accounts (
  user_role     VARCHAR(20)  NOT NULL,
  user_id       INT          NOT NULL,
  free_until    DATE         NULL,                     -- registration + 1 month (staff may extend)
  credits       INT          NOT NULL DEFAULT 0,       -- impressions bought (lead packs) and not yet used
  credits_used  INT          NOT NULL DEFAULT 0,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_role, user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Impression packs (pay-as-you-go leads) and their purchases.
CREATE TABLE IF NOT EXISTS leadgen_packs (
  id            INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  slug          VARCHAR(40)  NOT NULL UNIQUE,
  name          VARCHAR(80)  NOT NULL,
  impressions   INT          NOT NULL,
  est_leads     INT          NOT NULL DEFAULT 0,
  price         DECIMAL(10,2) NOT NULL,                -- before GST
  per_lead      DECIMAL(10,2) NULL,                    -- shown as "≈ ₹x per lead"
  is_featured   TINYINT(1)   NOT NULL DEFAULT 0,
  sort_order    INT          NOT NULL DEFAULT 0,
  is_active     TINYINT(1)   NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS leadgen_pack_orders (
  id            INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_role     VARCHAR(20)  NOT NULL,
  user_id       INT          NOT NULL,
  pack_id       INT          NOT NULL,
  impressions   INT          NOT NULL,
  amount        DECIMAL(10,2) NOT NULL,                -- before GST
  gst_percent   DECIMAL(5,2) NOT NULL DEFAULT 18.00,
  status        ENUM('pending','pay_on_call','paid','cancelled') NOT NULL DEFAULT 'pending',
  payment_id    INT          NULL,                     -- sky_payments.id
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  paid_at       DATETIME     NULL,
  KEY idx_pack_orders_member (user_role, user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Brand domains: name.skybrand.in (claimed here) or the member's own domain.
CREATE TABLE IF NOT EXISTS sky_domains (
  id            INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(63)  NOT NULL,                 -- label for *.skybrand.in, or the full own domain
  fqdn          VARCHAR(190) NOT NULL UNIQUE,
  type          ENUM('sky','own') NOT NULL,
  owner_role    VARCHAR(20)  NOT NULL,
  owner_id      INT          NOT NULL,
  status        ENUM('claimed','pending_dns','live','released') NOT NULL DEFAULT 'claimed',
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_domains_owner (owner_role, owner_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Ad accounts on Amazon Ads / Meta (Facebook, Instagram, Click-to-WhatsApp) / Google Ads (YouTube).
CREATE TABLE IF NOT EXISTS ad_platform_accounts (
  id            INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_role     VARCHAR(20)  NOT NULL,
  user_id       INT          NOT NULL,
  platform      VARCHAR(40)  NOT NULL,                 -- sky_platforms.slug with kind = 'ads'
  account_ref   VARCHAR(120) NULL,                     -- their ad account / profile id
  has_profile   TINYINT(1)   NOT NULL DEFAULT 1,       -- 0 = our agents create it (₹150 + GST)
  status        ENUM('linked','setup_requested','setup_paid','active') NOT NULL DEFAULT 'linked',
  request_id    INT          NULL,                     -- sky_service_requests.id for the paid setup
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_ad_account (user_role, user_id, platform)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Daily history per ad account (CSV/manual import now; API sync later — source tells which).
CREATE TABLE IF NOT EXISTS ad_platform_stats (
  id            INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  account_id    INT          NOT NULL,
  stat_date     DATE         NOT NULL,
  impressions   INT          NOT NULL DEFAULT 0,
  reach         INT          NOT NULL DEFAULT 0,
  clicks        INT          NOT NULL DEFAULT 0,
  spend         DECIMAL(12,2) NOT NULL DEFAULT 0,
  conversions   INT          NOT NULL DEFAULT 0,
  sales         DECIMAL(12,2) NOT NULL DEFAULT 0,      -- ACOS = spend / sales
  source        ENUM('csv','manual','api','agent') NOT NULL DEFAULT 'manual',
  UNIQUE KEY uq_ad_stat_day (account_id, stat_date),
  CONSTRAINT fk_ad_stats_account FOREIGN KEY (account_id) REFERENCES ad_platform_accounts (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Leads delivered by the lead generator (agents/campaigns) or added by the member.
CREATE TABLE IF NOT EXISTS leadgen_leads (
  id            INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_role     VARCHAR(20)  NOT NULL,
  user_id       INT          NOT NULL,
  platform      VARCHAR(40)  NOT NULL DEFAULT 'google', -- google | seo | youtube | instagram | facebook | whatsapp | amazon | manual …
  campaign      VARCHAR(160) NULL,
  name          VARCHAR(120) NOT NULL,
  phone         VARCHAR(20)  NULL,
  email         VARCHAR(160) NULL,
  city          VARCHAR(80)  NULL,
  interest      VARCHAR(255) NULL,
  status        ENUM('new','contacted','qualified','won','lost') NOT NULL DEFAULT 'new',
  notes         TEXT         NULL,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_leads_member (user_role, user_id, status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Work our staff do for members (shared with the supply-network workstream):
--   kind: platform_id | leadgen_setup | documentation | supplier_sourcing | website | ad_profile | other (VARCHAR so new kinds need no ALTER)
CREATE TABLE IF NOT EXISTS sky_service_requests (
  id              INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  requester_role  VARCHAR(20)  NOT NULL,
  requester_id    INT          NOT NULL,
  kind            VARCHAR(40)  NOT NULL,
  subject         VARCHAR(160) NULL,                   -- e.g. platform slug ('amazon', 'meta'), 'google_ads', 'seo', document name
  plan_at_request VARCHAR(50)  NULL,                   -- entrepreneur plan when asked (sellers: NULL)
  free_by_plan    TINYINT(1)   NOT NULL DEFAULT 0,
  price           DECIMAL(10,2) NULL,                  -- before GST; NULL = quoted on call
  gst_percent     DECIMAL(5,2) NOT NULL DEFAULT 18.00,
  payment_status  ENUM('not_required','pending','pay_on_call','paid') NOT NULL DEFAULT 'not_required',
  payment_id      INT          NULL,                   -- sky_payments.id
  status          ENUM('requested','in_progress','done','cancelled') NOT NULL DEFAULT 'requested',
  assigned_agent  VARCHAR(120) NULL,
  contact_phone   VARCHAR(20)  NULL,
  notes           TEXT         NULL,                   -- from the member
  staff_notes     TEXT         NULL,                   -- shown to the member
  rated           TINYINT(1)   NOT NULL DEFAULT 0,
  created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_service_req_member (requester_role, requester_id, status),
  KEY idx_service_req_status (status, kind)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
