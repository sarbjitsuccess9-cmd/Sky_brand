-- PX: custom coupon / grant links (/c/<token>), plan grants ("Ignite for 60 days", "first 2 months free"), plan lapses (expiry + grace + downgrade).
-- Additive only. eb_vendor_list / subscription_plans / sky_plan_subscriptions are never altered.
-- Docs: docs/modules/coupons.md

CREATE TABLE IF NOT EXISTS sky_coupon_links (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  token          VARCHAR(40)  NOT NULL,
  label          VARCHAR(160) NOT NULL,
  kind           ENUM('coupon','grant','free_months') NOT NULL DEFAULT 'coupon',
  coupon_id      INT          NULL,                            -- kind = coupon: the coupon this link hands over (claim)
  grant_plan     VARCHAR(50)  NULL,                            -- grant: the plan given; free_months: NULL = member picks any sale plan, else locked to this plan
  grant_days     INT          NULL,                            -- grant: how many days the plan runs
  free_months    INT          NULL,                            -- free_months: months free before the first payment
  after_action   ENUM('revert','ask_pay') NOT NULL DEFAULT 'ask_pay',  -- when a grant ends: go back to the previous plan, or ask them to pay (lapse + renewal prompt)
  target_role    VARCHAR(20)  NOT NULL DEFAULT 'entrepreneur',
  audience       ENUM('anyone','user','segment') NOT NULL DEFAULT 'anyone',
  target_user_id INT          NULL,
  target_email   VARCHAR(190) NULL,
  target_mobile  VARCHAR(20)  NULL,
  seg_plans      VARCHAR(200) NULL,                            -- segment: current plan is one of (CSV)
  seg_states     VARCHAR(400) NULL,                            -- segment: business state is one of (CSV)
  seg_joined_days INT         NULL,                            -- segment: joined within the last N days
  uses_limit     INT          NULL,                            -- NULL = unlimited, 1 = one-off
  used_count     INT          NOT NULL DEFAULT 0,
  starts_at      DATETIME     NULL,
  expires_at     DATETIME     NULL,
  status         ENUM('active','paused','revoked') NOT NULL DEFAULT 'active',
  note           VARCHAR(400) NULL,
  created_by     INT          NULL,
  created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_link_token (token),
  KEY idx_link_status (status),
  KEY idx_link_target (target_user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_plan_grants (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  entrepreneur_id INT          NOT NULL,                       -- eb_vendor_list.id
  plan_id         VARCHAR(50)  NOT NULL,
  kind            ENUM('grant','free_months','coupon_days','admin') NOT NULL DEFAULT 'grant',
  source          ENUM('link','coupon','admin') NOT NULL DEFAULT 'admin',
  link_id         INT          NULL,
  coupon_id       INT          NULL,
  starts_on       DATE         NOT NULL,
  ends_on         DATE         NOT NULL,
  prev_plan       VARCHAR(50)  NULL,                           -- what they were on before (for revert)
  prev_sub_id     VARCHAR(80)  NULL,
  prev_start      DATE         NULL,
  prev_end        DATE         NULL,
  after_action    ENUM('revert','ask_pay') NOT NULL DEFAULT 'ask_pay',
  status          ENUM('active','ended','revoked','converted') NOT NULL DEFAULT 'active',  -- converted = they paid before it ended
  extended_days   INT          NOT NULL DEFAULT 0,
  note            VARCHAR(400) NULL,
  created_by      INT          NULL,
  created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ended_at        DATETIME     NULL,
  KEY idx_grant_user (entrepreneur_id, status),
  KEY idx_grant_end (status, ends_on),
  KEY idx_grant_link (link_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_coupon_link_uses (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  link_id     INT          NOT NULL,
  user_role   VARCHAR(20)  NOT NULL,
  user_id     INT          NOT NULL,
  grant_id    INT          NULL,
  detail      VARCHAR(300) NULL,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_link_use (link_id, user_role, user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A plan that ran out: when it ended, until when the grace runs, what the account was moved to, and whether they renewed.
CREATE TABLE IF NOT EXISTS sky_plan_lapses (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  entrepreneur_id INT          NOT NULL,
  plan_id         VARCHAR(50)  NOT NULL,                       -- the plan they had
  ended_on        DATE         NOT NULL,
  grace_until     DATE         NOT NULL,
  downgraded_to   VARCHAR(50)  NULL,
  reason          ENUM('expired','grant_ended','admin') NOT NULL DEFAULT 'expired',
  grant_id        INT          NULL,
  restored_at     DATETIME     NULL,
  restored_payment_id INT      NULL,
  created_by      INT          NULL,
  created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_lapse_user (entrepreneur_id, restored_at),
  KEY idx_lapse_date (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
