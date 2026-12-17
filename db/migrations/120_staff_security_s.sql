-- Round 8 / workstream S — staff sign-in hardening. Additive and idempotent.

-- One-time set-password / invite / reset links for staff. Only the SHA-256 of the token is stored; a link works once and expires.
--   kind 'setup'  = first-run admin password (script or Owner)      30 min
--   kind 'reset'  = "send me a reset link" for an existing account  30 min
--   kind 'invite' = a new staff member chosen their first password  7 days
CREATE TABLE IF NOT EXISTS sky_staff_tokens (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  user_id     INT          NOT NULL,
  kind        ENUM('setup','reset','invite') NOT NULL,
  token_hash  CHAR(64)     NOT NULL,
  expires_at  DATETIME     NOT NULL,
  used_at     DATETIME     NULL,
  created_by  INT          NULL,
  created_ip  VARCHAR(45)  NULL,
  used_ip     VARCHAR(45)  NULL,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_staff_token (token_hash),
  KEY idx_staff_token_user (user_id, kind, used_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Progressive lock-out for staff sign-in. One row per key ("acct:<login>" or "ip:<address>"): failures count up, the lock grows with them,
-- and a good sign-in (or a password reset) clears the row.
CREATE TABLE IF NOT EXISTS sky_auth_lock (
  k             VARCHAR(190) NOT NULL PRIMARY KEY,
  fails         INT          NOT NULL DEFAULT 0,
  locked_until  DATETIME     NULL,
  last_fail_at  DATETIME     NULL,
  updated_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_auth_lock_until (locked_until)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Devices a staff member has signed in from (hash of IP /24 + browser). A new one triggers an e-mail alert and an audit row.
CREATE TABLE IF NOT EXISTS sky_staff_devices (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  user_id     INT          NOT NULL,
  fingerprint CHAR(64)     NOT NULL,
  first_ip    VARCHAR(45)  NULL,
  last_ip     VARCHAR(45)  NULL,
  user_agent  VARCHAR(255) NULL,
  first_seen  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_seen   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_staff_device (user_id, fingerprint)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
