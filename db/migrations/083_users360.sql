-- Customer-360 / support console, sessions & views tracking (workstream CS). Members are keyed (user_role, user_id) like everywhere
-- else: customer=client_list.id · entrepreneur=eb_vendor_list.id · vendor=vendor_list.id · retailer=b_vendor_list.id ·
-- network=m_vendor_list.id · franchise=f_distributor_list.id · admin=users.id. Legacy tables are never altered.

-- One row per visit (30 minutes of quiet starts a new one). No IP is stored, only a salted hash.
CREATE TABLE IF NOT EXISTS sky_sessions (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  sid          CHAR(24)     NOT NULL,                 -- cookie value (sky_sid)
  user_role    VARCHAR(20)  NULL,                      -- filled once the visitor signs in (also back-filled on the open session)
  user_id      INT UNSIGNED NULL,
  first_seen   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_seen    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  device       VARCHAR(12)  NOT NULL DEFAULT 'desktop', -- mobile | tablet | desktop | app
  browser      VARCHAR(40)  NULL,
  os           VARCHAR(40)  NULL,
  ip_hash      CHAR(16)     NULL,
  country      VARCHAR(2)   NULL,
  region       VARCHAR(80)  NULL,
  city         VARCHAR(80)  NULL,
  referrer     VARCHAR(255) NULL,                      -- host only
  landing      VARCHAR(255) NULL,
  utm_source   VARCHAR(80)  NULL,
  utm_medium   VARCHAR(80)  NULL,
  utm_campaign VARCHAR(80)  NULL,
  page_count   INT UNSIGNED NOT NULL DEFAULT 0,
  total_ms     INT UNSIGNED NOT NULL DEFAULT 0,
  UNIQUE KEY uq_sky_sessions_sid (sid),
  KEY idx_sky_sessions_user (user_role, user_id, last_seen),
  KEY idx_sky_sessions_seen (last_seen),
  KEY idx_sky_sessions_first (first_seen)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_page_views (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  session_id   BIGINT UNSIGNED NOT NULL,
  user_role    VARCHAR(20)  NULL,
  user_id      INT UNSIGNED NULL,
  path         VARCHAR(255) NOT NULL,                  -- no query string
  entity_type  VARCHAR(20)  NULL,                      -- product | store | webinar | course | blog | category …
  entity_id    VARCHAR(80)  NULL,                      -- id or slug taken from the path
  viewed_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  duration_ms  INT UNSIGNED NOT NULL DEFAULT 0,
  KEY idx_pv_session (session_id, viewed_at),
  KEY idx_pv_time (viewed_at),
  KEY idx_pv_user (user_role, user_id, viewed_at),
  KEY idx_pv_entity (entity_type, entity_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Internal notes and tags staff attach to any account (never shown to the member).
CREATE TABLE IF NOT EXISTS sky_user_notes (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_role   VARCHAR(20)  NOT NULL,
  user_id     INT UNSIGNED NOT NULL,
  kind        ENUM('note','tag') NOT NULL DEFAULT 'note',
  body        VARCHAR(2000) NOT NULL,
  pinned      TINYINT(1)   NOT NULL DEFAULT 0,
  staff_id    INT UNSIGNED NOT NULL,
  staff_name  VARCHAR(120) NOT NULL DEFAULT '',
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_user_notes (user_role, user_id, kind, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- What staff did to an account that the legacy tables cannot say: why suspended, anonymised, merged.
CREATE TABLE IF NOT EXISTS sky_user_state (
  user_role        VARCHAR(20)  NOT NULL,
  user_id          INT UNSIGNED NOT NULL,
  suspended_at     DATETIME     NULL,
  suspended_by     INT UNSIGNED NULL,
  suspend_reason   VARCHAR(300) NULL,
  anonymised_at    DATETIME     NULL,
  anonymised_by    INT UNSIGNED NULL,
  merged_into_role VARCHAR(20)  NULL,
  merged_into_id   INT UNSIGNED NULL,
  updated_at       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_role, user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Force-logout: any sign-in token issued before `revoked_before` stops working (checked in getSession()).
CREATE TABLE IF NOT EXISTS sky_session_revocations (
  user_role      VARCHAR(20)  NOT NULL,
  user_id        INT UNSIGNED NOT NULL,
  revoked_before DATETIME     NOT NULL,
  reason         VARCHAR(300) NULL,
  staff_id       INT UNSIGNED NULL,
  created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_role, user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Every admin action on a person and every sensitive reveal. (Local until RB's sky_audit_log takes over — see users360 bridge.)
CREATE TABLE IF NOT EXISTS sky_user_admin_log (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  staff_id     INT UNSIGNED NOT NULL,
  staff_name   VARCHAR(120) NOT NULL DEFAULT '',
  action       VARCHAR(40)  NOT NULL,                  -- reveal | note | plan | trial | suspend | reactivate | logout | reset | notify | wallet | stock | export | anonymise | merge | view_chat | view_doc
  target_role  VARCHAR(20)  NOT NULL,
  target_id    INT UNSIGNED NOT NULL,
  field        VARCHAR(60)  NULL,                      -- for reveals: which value (aadhaar, pan, bank_account, phone, email, chat_original …)
  reason       VARCHAR(300) NULL,
  detail       TEXT         NULL,                      -- JSON before/after, never the revealed value itself
  ip           VARCHAR(45)  NULL,
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_ual_target (target_role, target_id, id),
  KEY idx_ual_staff (staff_id, id),
  KEY idx_ual_action (action, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_wallet_adjustments (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_role   VARCHAR(20)  NOT NULL,
  user_id     INT UNSIGNED NOT NULL,
  wallet      VARCHAR(20)  NOT NULL DEFAULT 'mlm',
  amount      DECIMAL(14,2) NOT NULL,                  -- + credit / − debit
  reason      VARCHAR(300) NOT NULL,
  ref         VARCHAR(40)  NULL,                       -- e.g. mlm_ledger:123
  staff_id    INT UNSIGNED NOT NULL,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_wallet_adj (user_role, user_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Duplicate accounts are only recorded (nothing is moved or deleted).
CREATE TABLE IF NOT EXISTS sky_user_merges (
  id             INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  primary_role   VARCHAR(20)  NOT NULL,
  primary_id     INT UNSIGNED NOT NULL,
  duplicate_role VARCHAR(20)  NOT NULL,
  duplicate_id   INT UNSIGNED NOT NULL,
  reason         VARCHAR(300) NULL,
  staff_id       INT UNSIGNED NOT NULL,
  created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_user_merge (duplicate_role, duplicate_id),
  KEY idx_user_merge_primary (primary_role, primary_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Stock changes made by staff from the 360 page (sales and returns are read from order_items / seller_returns).
CREATE TABLE IF NOT EXISTS sky_stock_movements (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  product_id  INT UNSIGNED NOT NULL,
  owner_role  VARCHAR(20)  NOT NULL,
  owner_id    INT UNSIGNED NOT NULL,
  kind        ENUM('adjust','restock','damage','correction') NOT NULL DEFAULT 'adjust',
  qty_delta   INT          NOT NULL,
  stock_after INT          NULL,
  reason      VARCHAR(300) NULL,
  staff_id    INT UNSIGNED NULL,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_stock_mv_product (product_id, id),
  KEY idx_stock_mv_owner (owner_role, owner_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
