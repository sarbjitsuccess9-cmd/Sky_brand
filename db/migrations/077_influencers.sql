-- Influencer programme: creators apply, staff approve, brands brief them, deliverables + escrow-style ledger.
-- Docs: docs/modules/influencers.md. Owner of this file: influencer fork. Never edit once applied.
-- Creator identity = (owner_role, owner_id): customer → client_list.id, entrepreneur → eb_vendor_list.id, vendor → vendor_list.id,
-- retailer → b_vendor_list.id, network → m_vendor_list.id, franchise → f_distributor_list.id. Demo creators use owner_role 'demo'.
-- Brand identity = (brand_role, brand_id): entrepreneur / vendor / retailer.

CREATE TABLE IF NOT EXISTS sky_influencer_settings (
  skey        VARCHAR(60)  NOT NULL PRIMARY KEY,
  svalue      VARCHAR(255) NOT NULL,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Reference lists: platform | niche | language | deliverable | band | goal | rights
CREATE TABLE IF NOT EXISTS sky_influencer_options (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  kind        VARCHAR(20)  NOT NULL,
  slug        VARCHAR(40)  NOT NULL,
  label       VARCHAR(80)  NOT NULL,
  sort_order  INT NOT NULL DEFAULT 0,
  is_active   TINYINT(1) NOT NULL DEFAULT 1,
  UNIQUE KEY uq_infl_opt (kind, slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS sky_influencers (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  owner_role      VARCHAR(20)  NOT NULL,
  owner_id        INT NOT NULL,
  slug            VARCHAR(90)  NOT NULL,
  display_name    VARCHAR(100) NOT NULL,
  headline        VARCHAR(160) NULL,
  bio             TEXT NULL,
  avatar_url      VARCHAR(255) NULL,
  city            VARCHAR(60)  NULL,
  state           VARCHAR(60)  NULL,
  niches          VARCHAR(255) NOT NULL DEFAULT '',   -- csv of option slugs
  languages       VARCHAR(255) NOT NULL DEFAULT '',   -- csv of option slugs
  followers_total INT NOT NULL DEFAULT 0,
  followers_band  VARCHAR(20)  NOT NULL DEFAULT 'nano',
  contact_email   VARCHAR(120) NULL,                  -- never shown publicly
  contact_phone   VARCHAR(30)  NULL,                  -- never shown publicly
  status          ENUM('pending','approved','rejected','suspended') NOT NULL DEFAULT 'pending',
  is_verified     TINYINT(1) NOT NULL DEFAULT 0,
  is_promoted     TINYINT(1) NOT NULL DEFAULT 0,
  promo_weight    INT NOT NULL DEFAULT 0,
  admin_note      VARCHAR(500) NULL,                  -- shown to the creator with the decision
  decided_by      INT NULL,
  decided_at      DATETIME NULL,
  rating_avg      DECIMAL(3,2) NOT NULL DEFAULT 0,
  rating_count    INT NOT NULL DEFAULT 0,
  campaigns_done  INT NOT NULL DEFAULT 0,
  payout_method   ENUM('upi','bank') NULL,
  payout_enc      TEXT NULL,                          -- AES-GCM (features/funding/crypto)
  payout_hint     VARCHAR(80) NULL,                   -- masked, safe to show
  consent_at      DATETIME NULL,
  applied_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_infl_owner (owner_role, owner_id),
  UNIQUE KEY uq_infl_slug (slug),
  KEY idx_infl_dir (status, is_promoted, promo_weight),
  KEY idx_infl_state (status, state)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS sky_influencer_channels (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  influencer_id  INT NOT NULL,
  platform       VARCHAR(30)  NOT NULL,
  handle         VARCHAR(80)  NOT NULL,
  url            VARCHAR(255) NOT NULL,
  followers      INT NOT NULL DEFAULT 0,
  UNIQUE KEY uq_infl_channel (influencer_id, platform),
  KEY idx_infl_channel_platform (platform)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS sky_influencer_rates (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  influencer_id  INT NOT NULL,
  deliverable    VARCHAR(30) NOT NULL,
  price          DECIMAL(10,2) NOT NULL,
  UNIQUE KEY uq_infl_rate (influencer_id, deliverable)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS sky_influencer_samples (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  influencer_id  INT NOT NULL,
  kind           ENUM('link','upload') NOT NULL DEFAULT 'link',
  title          VARCHAR(120) NULL,
  url            VARCHAR(255) NOT NULL,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_infl_sample (influencer_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- A brief from a brand. Each creator it is sent to becomes an engagement (below).
CREATE TABLE IF NOT EXISTS sky_influencer_campaigns (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  brand_role       VARCHAR(20) NOT NULL,
  brand_id         INT NOT NULL,
  brand_name       VARCHAR(120) NOT NULL,
  title            VARCHAR(140) NOT NULL,
  goal             VARCHAR(30)  NOT NULL DEFAULT 'awareness',
  product_link     VARCHAR(255) NULL,
  deliverables     VARCHAR(500) NOT NULL DEFAULT '',  -- "reel:2,story:3"
  platforms        VARCHAR(255) NOT NULL DEFAULT '',
  budget           DECIMAL(10,2) NOT NULL DEFAULT 0,   -- offer per creator
  deadline         DATE NULL,
  usage_rights     VARCHAR(30)  NOT NULL DEFAULT 'organic',
  pay_model        ENUM('fixed','per_sale','per_lead','hybrid') NOT NULL DEFAULT 'fixed',
  commission_pct   DECIMAL(5,2) NOT NULL DEFAULT 0,
  per_lead_amount  DECIMAL(10,2) NOT NULL DEFAULT 0,
  brief_text       TEXT NULL,
  brief_file_url   VARCHAR(255) NULL,
  disclosure_ack   TINYINT(1) NOT NULL DEFAULT 0,
  status           ENUM('open','closed','cancelled') NOT NULL DEFAULT 'open',
  created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_infl_camp_brand (brand_role, brand_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS sky_influencer_engagements (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  campaign_id     INT NOT NULL,
  influencer_id   INT NOT NULL,
  brand_role      VARCHAR(20) NOT NULL,               -- denormalised from the campaign so every read can filter by session id
  brand_id        INT NOT NULL,
  status          ENUM('invited','quoted','accepted','in_review','revision','approved','completed','declined','cancelled') NOT NULL DEFAULT 'invited',
  offer_amount    DECIMAL(10,2) NOT NULL DEFAULT 0,
  quote_amount    DECIMAL(10,2) NULL,
  quote_note      VARCHAR(500) NULL,
  quote_days      SMALLINT NULL,
  agreed_amount   DECIMAL(10,2) NULL,
  fee_percent     DECIMAL(5,2) NOT NULL DEFAULT 0,    -- snapshot when accepted
  declined_reason VARCHAR(300) NULL,
  funded          TINYINT(1) NOT NULL DEFAULT 0,
  payment_id      INT NULL,
  funded_at       DATETIME NULL,
  approved_at     DATETIME NULL,
  completed_at    DATETIME NULL,
  track_code      VARCHAR(16) NOT NULL,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_infl_eng (campaign_id, influencer_id),
  UNIQUE KEY uq_infl_track (track_code),
  KEY idx_infl_eng_creator (influencer_id, status),
  KEY idx_infl_eng_brand (brand_role, brand_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS sky_influencer_deliverables (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  engagement_id   INT NOT NULL,
  kind            VARCHAR(30) NOT NULL,
  platform        VARCHAR(30) NULL,
  link_url        VARCHAR(255) NULL,
  file_url        VARCHAR(255) NULL,
  caption         VARCHAR(600) NULL,
  round_no        SMALLINT NOT NULL DEFAULT 1,
  status          ENUM('submitted','approved','revision_requested') NOT NULL DEFAULT 'submitted',
  brand_feedback  VARCHAR(600) NULL,
  submitted_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_at     DATETIME NULL,
  KEY idx_infl_deliv (engagement_id, round_no)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Status timeline shown to both sides.
CREATE TABLE IF NOT EXISTS sky_influencer_events (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  engagement_id  INT NOT NULL,
  actor          VARCHAR(12) NOT NULL,                 -- brand | creator | staff | system
  kind           VARCHAR(30) NOT NULL,
  note           VARCHAR(600) NULL,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_infl_evt (engagement_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Earnings ledger. pending (earned, waiting for funding/approval) → approved (payable) → paid (staff sent it). void = cancelled.
CREATE TABLE IF NOT EXISTS sky_influencer_ledger (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  influencer_id  INT NOT NULL,
  engagement_id  INT NULL,
  kind           ENUM('fixed','sale','lead','bonus','adjustment') NOT NULL DEFAULT 'fixed',
  gross_amount   DECIMAL(10,2) NOT NULL,
  fee_amount     DECIMAL(10,2) NOT NULL DEFAULT 0,
  net_amount     DECIMAL(10,2) NOT NULL,
  status         ENUM('pending','approved','paid','void') NOT NULL DEFAULT 'pending',
  note           VARCHAR(300) NULL,
  payout_ref     VARCHAR(80) NULL,                      -- UTR / UPI ref entered by staff
  paid_by        INT NULL,
  paid_at        DATETIME NULL,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_infl_ledger (influencer_id, status),
  KEY idx_infl_ledger_eng (engagement_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Referral link clicks and brand-confirmed conversions (per-sale / per-lead campaigns).
CREATE TABLE IF NOT EXISTS sky_influencer_clicks (
  id             BIGINT AUTO_INCREMENT PRIMARY KEY,
  engagement_id  INT NOT NULL,
  ip_hash        CHAR(16) NULL,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_infl_click (engagement_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS sky_influencer_conversions (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  engagement_id  INT NOT NULL,
  kind           ENUM('sale','lead') NOT NULL,
  order_value    DECIMAL(10,2) NOT NULL DEFAULT 0,
  note           VARCHAR(200) NULL,
  ledger_id      INT NULL,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_infl_conv (engagement_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS sky_influencer_reviews (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  engagement_id  INT NOT NULL,
  influencer_id  INT NOT NULL,
  brand_role     VARCHAR(20) NOT NULL,
  brand_id       INT NOT NULL,
  rating         TINYINT NOT NULL,
  comment        VARCHAR(500) NULL,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_infl_review (engagement_id),
  KEY idx_infl_review_creator (influencer_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS sky_influencer_disputes (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  engagement_id  INT NOT NULL,
  raised_by      VARCHAR(12) NOT NULL,                  -- brand | creator
  reason         VARCHAR(600) NOT NULL,
  status         ENUM('open','resolved') NOT NULL DEFAULT 'open',
  outcome        VARCHAR(20) NULL,                      -- release_creator | refund_brand | no_action
  resolution     VARCHAR(600) NULL,
  resolved_by    INT NULL,
  resolved_at    DATETIME NULL,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_infl_dispute (status, engagement_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- "Let Sky's influencer manager find creators for me". TODO(fork G): when sky_requests / sky_contact_options exist,
-- requestManagerAction() in features/influencers/route.ts mirrors this row into sky_requests (role influencer_manager).
CREATE TABLE IF NOT EXISTS sky_influencer_requests (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  brand_role     VARCHAR(20) NOT NULL,
  brand_id       INT NOT NULL,
  brand_name     VARCHAR(120) NOT NULL,
  goal           VARCHAR(30) NULL,
  budget         DECIMAL(10,2) NULL,
  niches         VARCHAR(255) NOT NULL DEFAULT '',
  platforms      VARCHAR(255) NOT NULL DEFAULT '',
  notes          VARCHAR(1000) NULL,
  phone          VARCHAR(30) NULL,
  status         ENUM('requested','assigned','in_progress','closed') NOT NULL DEFAULT 'requested',
  routed_to      VARCHAR(40) NOT NULL DEFAULT 'influencer_manager',
  routed_ref     VARCHAR(40) NULL,                      -- sky_requests.id once routed through fork G's registry
  staff_note     VARCHAR(500) NULL,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_infl_req_brand (brand_role, brand_id),
  KEY idx_infl_req_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
