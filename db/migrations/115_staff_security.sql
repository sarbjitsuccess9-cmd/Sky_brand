-- Staff & partner-staff platform v2 (STF), part 3: retention + backups, 2-step sign-in, break-glass, dual-control exports, audit seals,
-- onboarding/KYC, leave, roster, training, access reviews, notices. Additive and idempotent.

-- ── Retention + backup ───────────────────────────────────────────────────────────────────────────────────────────────────────────
-- Which table each class covers lives in code (src/features/staffv2/retention.ts) so the SQL can never be edited from the UI; the DB holds the knobs.
CREATE TABLE IF NOT EXISTS sky_retention_classes (
  class_key     VARCHAR(30)  NOT NULL PRIMARY KEY,
  days          SMALLINT     NOT NULL DEFAULT 30,
  enabled       TINYINT(1)   NOT NULL DEFAULT 0,
  backup_first  TINYINT(1)   NOT NULL DEFAULT 1,
  last_run_at   DATETIME     NULL,
  last_rows     INT          NULL,
  updated_by    INT          NULL,
  updated_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_retention_runs (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  mode         ENUM('dry','live') NOT NULL,
  trigger_kind ENUM('manual','job') NOT NULL DEFAULT 'manual',
  by_staff     INT          NULL,
  result       MEDIUMTEXT   NULL,                     -- JSON per class: { rows, backup_id, bytes, error }
  started_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  finished_at  DATETIME     NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_backups (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  class_key    VARCHAR(30)  NOT NULL,
  kind         ENUM('pre_purge','manual') NOT NULL DEFAULT 'pre_purge',
  file_name    VARCHAR(160) NOT NULL,                 -- inside the private backup folder, never a public path
  bytes        BIGINT       NOT NULL DEFAULT 0,
  row_count    INT          NOT NULL DEFAULT 0,
  tables_json  VARCHAR(600) NULL,
  sha256       CHAR(64)     NULL,
  run_id       INT          NULL,
  created_by   INT          NULL,
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at   DATETIME     NULL,                     -- the backup itself is purged after this (setting backup_keep_days)
  deleted_at   DATETIME     NULL,
  downloads    INT          NOT NULL DEFAULT 0,
  KEY idx_backup_class (class_key, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Dual control: a sensitive export/download needs a second person to approve first (when setting dual_control = 1).
CREATE TABLE IF NOT EXISTS sky_export_requests (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  kind         VARCHAR(30)  NOT NULL,                 -- backup_download | staff_export
  ref          VARCHAR(60)  NULL,
  reason       VARCHAR(400) NOT NULL,
  requested_by INT          NOT NULL,
  status       ENUM('pending','approved','rejected','used','expired') NOT NULL DEFAULT 'pending',
  decided_by   INT          NULL,
  decided_at   DATETIME     NULL,
  expires_at   DATETIME     NULL,
  used_at      DATETIME     NULL,
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_exp_status (status, kind),
  KEY idx_exp_by (requested_by)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── Security ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sky_staff_totp (
  user_id       INT          NOT NULL PRIMARY KEY,
  secret_enc    VARCHAR(300) NOT NULL,                -- AES-GCM (src/features/funding/crypto.ts); never shown again after set-up
  enabled       TINYINT(1)   NOT NULL DEFAULT 0,
  last_step     BIGINT       NOT NULL DEFAULT 0,      -- last accepted 30-second step: a code cannot be used twice
  recovery_json VARCHAR(600) NULL,                    -- sha256 of one-time recovery codes
  confirmed_at  DATETIME     NULL,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_break_glass (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  user_id      INT          NOT NULL,
  reason       VARCHAR(400) NOT NULL,
  started_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at   DATETIME     NOT NULL,
  ended_at     DATETIME     NULL,
  ip           VARCHAR(45)  NULL,
  KEY idx_bg_user (user_id, expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Tamper evidence for sky_audit_log: sealed ranges chained by hash. Editing or deleting a sealed row breaks every later seal.
CREATE TABLE IF NOT EXISTS sky_audit_seals (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  from_id      BIGINT       NOT NULL,
  to_id        BIGINT       NOT NULL,
  row_count    INT          NOT NULL,
  rows_hash    CHAR(64)     NOT NULL,
  prev_hash    CHAR(64)     NOT NULL,
  seal_hash    CHAR(64)     NOT NULL,
  sealed_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_seal_from (from_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── Staff lifecycle ────────────────────────────────────────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sky_onboarding_items (
  item_key     VARCHAR(30)  NOT NULL PRIMARY KEY,
  label        VARCHAR(160) NOT NULL,
  needs_doc    TINYINT(1)   NOT NULL DEFAULT 0,       -- a document must be attached (KYC)
  required     TINYINT(1)   NOT NULL DEFAULT 1,
  sort_order   INT          NOT NULL DEFAULT 0,
  is_active    TINYINT(1)   NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_staff_onboarding (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  user_id      INT          NOT NULL,
  item_key     VARCHAR(30)  NOT NULL,
  done         TINYINT(1)   NOT NULL DEFAULT 0,
  done_at      DATETIME     NULL,
  done_by      INT          NULL,
  note         VARCHAR(300) NULL,
  doc_file     VARCHAR(160) NULL,                     -- private storage (storage/private/staff-kyc), served only through a permission-checked route
  doc_name     VARCHAR(160) NULL,
  UNIQUE KEY uq_onb (user_id, item_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_staff_leave (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  user_id      INT          NOT NULL,
  kind         ENUM('casual','sick','earned','unpaid','other') NOT NULL DEFAULT 'casual',
  from_date    DATE         NOT NULL,
  to_date      DATE         NOT NULL,
  reason       VARCHAR(300) NULL,
  status       ENUM('pending','approved','rejected','cancelled') NOT NULL DEFAULT 'pending',
  approver_id  INT          NULL,
  decided_at   DATETIME     NULL,
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_leave_user (user_id, from_date),
  KEY idx_leave_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Shift roster: a row for a date overrides that person's weekly hours for the day.
CREATE TABLE IF NOT EXISTS sky_staff_shifts (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  user_id      INT          NOT NULL,
  shift_date   DATE         NOT NULL,
  start_min    SMALLINT     NOT NULL,
  end_min      SMALLINT     NOT NULL,
  office_id    INT          NULL,
  note         VARCHAR(120) NULL,
  created_by   INT          NULL,
  UNIQUE KEY uq_shift (user_id, shift_date, start_min)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_training_modules (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  mod_key      VARCHAR(40)  NOT NULL,
  title        VARCHAR(160) NOT NULL,
  body         TEXT         NULL,
  quiz_json    TEXT         NULL,                     -- [{q, options:[…], answer:index}]
  pass_mark    TINYINT      NOT NULL DEFAULT 70,
  required_for VARCHAR(160) NULL,                     -- csv of position keys; empty = everyone
  is_active    TINYINT(1)   NOT NULL DEFAULT 1,
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_train_key (mod_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_training_records (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  user_id      INT          NOT NULL,
  module_id    INT          NOT NULL,
  score        TINYINT      NULL,
  passed       TINYINT(1)   NOT NULL DEFAULT 0,
  attempts     SMALLINT     NOT NULL DEFAULT 1,
  taken_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_train_rec (user_id, module_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_access_reviews (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  title        VARCHAR(160) NOT NULL,
  status       ENUM('open','closed') NOT NULL DEFAULT 'open',
  created_by   INT          NULL,
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  closed_at    DATETIME     NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_access_review_items (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  review_id    INT          NOT NULL,
  user_id      INT          NOT NULL,
  snapshot     VARCHAR(1200) NULL,                    -- role, position, exceptions and last sign-in as they were when the review opened
  decision     ENUM('pending','keep','reduce','revoke') NOT NULL DEFAULT 'pending',
  note         VARCHAR(300) NULL,
  decided_by   INT          NULL,
  decided_at   DATETIME     NULL,
  KEY idx_ari_review (review_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_staff_notices (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  title        VARCHAR(160) NOT NULL,
  body         TEXT         NOT NULL,
  position_ids VARCHAR(120) NULL,                     -- csv; empty = everyone
  office_id    INT          NULL,
  pinned       TINYINT(1)   NOT NULL DEFAULT 0,
  starts_at    DATETIME     NULL,
  expires_at   DATETIME     NULL,
  created_by   INT          NULL,
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_staff_notice_reads (
  notice_id    INT          NOT NULL,
  user_id      INT          NOT NULL,
  read_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (notice_id, user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
