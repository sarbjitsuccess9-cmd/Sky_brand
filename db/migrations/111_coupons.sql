-- PX: advanced coupons (percent / flat / free days / free plan upgrade) for plan purchases, renewals, shop orders, courses, webinars and ad credit.
-- Additive only. The MLM coupons (mlm_coupons) and the built-in shop code SKYFIRST keep working exactly as before.
-- Docs: docs/modules/coupons.md

CREATE TABLE IF NOT EXISTS sky_coupons (
  id                  INT AUTO_INCREMENT PRIMARY KEY,
  code                VARCHAR(40)  NOT NULL,                   -- always stored UPPER-CASE
  title               VARCHAR(160) NOT NULL,
  description         VARCHAR(500) NULL,
  kind                ENUM('percent','flat','free_days','upgrade') NOT NULL DEFAULT 'percent',
  value               DECIMAL(10,2) NOT NULL DEFAULT 0,        -- percent, rupees, or number of free days
  max_discount        DECIMAL(10,2) NULL,                      -- cap in rupees (percent coupons)
  min_amount          DECIMAL(10,2) NOT NULL DEFAULT 0,        -- minimum basket / plan price (before GST)
  upgrade_plan        VARCHAR(50)  NULL,                       -- kind = upgrade: buyer pays for the plan they chose but gets this plan
  scopes              VARCHAR(160) NOT NULL DEFAULT 'plan_purchase,renewal',  -- CSV: plan_purchase, renewal, shop_order, course, webinar, ads_credit
  plan_ids            VARCHAR(300) NULL,                       -- CSV targeting; NULL/empty = everything
  category_ids        VARCHAR(300) NULL,                       -- shop: product categories (category_list.id)
  product_ids         VARCHAR(500) NULL,                       -- shop: single products (product_list.id)
  user_types          VARCHAR(160) NULL,                       -- CSV of session roles (customer, entrepreneur, ...)
  states              VARCHAR(500) NULL,                       -- CSV of state names (delivery state / business state)
  first_purchase_only TINYINT(1)   NOT NULL DEFAULT 0,
  usage_limit         INT          NULL,                       -- total redemptions (NULL = unlimited)
  per_user_limit      INT          NOT NULL DEFAULT 1,
  used_count          INT          NOT NULL DEFAULT 0,
  starts_at           DATETIME     NULL,
  expires_at          DATETIME     NULL,
  stackable           TINYINT(1)   NOT NULL DEFAULT 0,         -- may be combined with another stackable coupon of a different stack group
  stack_group         VARCHAR(40)  NULL,
  priority            INT          NOT NULL DEFAULT 100,       -- lower first when several apply
  auto_apply          TINYINT(1)   NOT NULL DEFAULT 0,         -- campaign: applied without a code when the buyer qualifies
  claim_required      TINYINT(1)   NOT NULL DEFAULT 0,         -- only people who claimed it (admin assignment or a private link) can use it
  owner_role          VARCHAR(20)  NULL,                       -- referral / affiliate coupon: who gets the credit
  owner_id            INT          NULL,
  owner_percent       DECIMAL(5,2) NULL,                       -- commission % of the net amount, attribution only (payout is handled by the owner's programme)
  campaign            VARCHAR(80)  NULL,                       -- A/B reporting groups coupons by campaign + variant
  variant             VARCHAR(20)  NULL,
  batch_id            INT          NULL,
  status              ENUM('active','paused','archived') NOT NULL DEFAULT 'active',
  created_by          INT          NULL,
  created_at          DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at          DATETIME     NULL,
  UNIQUE KEY uq_coupon_code (code),
  KEY idx_coupon_status (status, deleted_at),
  KEY idx_coupon_campaign (campaign),
  KEY idx_coupon_owner (owner_role, owner_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_coupon_batches (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(120) NOT NULL,
  prefix      VARCHAR(20)  NULL,
  quantity    INT          NOT NULL DEFAULT 0,
  created_by  INT          NULL,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One row per use. 'reserved' = the buyer applied it and is about to pay (price is computed from it on the server);
-- 'applied' = the payment / order went through; 'void' = dropped or superseded.
CREATE TABLE IF NOT EXISTS sky_coupon_redemptions (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  coupon_id     INT          NOT NULL,
  user_role     VARCHAR(20)  NOT NULL,
  user_id       INT          NOT NULL,
  scope         VARCHAR(20)  NOT NULL,
  ref           VARCHAR(80)  NOT NULL,                         -- "<plan_id>:<cycle>", "order:123", course id ...
  status        ENUM('reserved','applied','void') NOT NULL DEFAULT 'reserved',
  source        VARCHAR(12)  NOT NULL DEFAULT 'code',          -- code | auto | link
  base_amount   DECIMAL(12,2) NOT NULL DEFAULT 0,              -- price before this coupon (before GST)
  discount      DECIMAL(12,2) NOT NULL DEFAULT 0,
  extra_days    INT          NOT NULL DEFAULT 0,
  upgrade_plan  VARCHAR(50)  NULL,
  payment_id    INT          NULL,
  order_id      INT          NULL,
  link_id       INT          NULL,
  owner_role    VARCHAR(20)  NULL,                             -- snapshot of the coupon's owner (referral attribution)
  owner_id      INT          NULL,
  commission    DECIMAL(12,2) NOT NULL DEFAULT 0,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  applied_at    DATETIME     NULL,
  UNIQUE KEY uq_redemption (coupon_id, user_role, user_id, scope, ref),
  KEY idx_red_user (user_role, user_id),
  KEY idx_red_status (status, created_at),
  KEY idx_red_payment (payment_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Every attempt (good or bad): fraud guard (rate limit per person / address), "tried vs redeemed" conversion for A/B reports.
CREATE TABLE IF NOT EXISTS sky_coupon_attempts (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  coupon_id   INT          NULL,
  code        VARCHAR(40)  NOT NULL,
  user_role   VARCHAR(20)  NULL,
  user_id     INT          NULL,
  scope       VARCHAR(20)  NULL,
  ok          TINYINT(1)   NOT NULL DEFAULT 0,
  reason      VARCHAR(160) NULL,
  ip          VARCHAR(45)  NULL,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_att_user (user_role, user_id, created_at),
  KEY idx_att_ip (ip, created_at),
  KEY idx_att_coupon (coupon_id, ok)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- People a private coupon was given to (admin assignment or a private link). claim_required coupons need a row here.
CREATE TABLE IF NOT EXISTS sky_coupon_claims (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  coupon_id   INT          NOT NULL,
  user_role   VARCHAR(20)  NOT NULL,
  user_id     INT          NOT NULL,
  source      VARCHAR(12)  NOT NULL DEFAULT 'admin',
  link_id     INT          NULL,
  created_by  INT          NULL,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_claim (coupon_id, user_role, user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
