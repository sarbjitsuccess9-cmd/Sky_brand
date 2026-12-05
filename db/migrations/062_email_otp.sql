-- One-time email codes (login confirmation, email change, MLM profile edits…). Only a HASH of the code is stored.
-- Docs: docs/modules/email.md. Rows are tiny and can be purged after a day: DELETE FROM sky_email_otps WHERE expires_at < NOW() - INTERVAL 1 DAY.
CREATE TABLE IF NOT EXISTS sky_email_otps (
  id          INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  purpose     VARCHAR(40)  NOT NULL,                 -- e.g. mlm_profile, email_change, login
  subject_key VARCHAR(80)  NOT NULL,                 -- who/what the code is for, e.g. "network:17"
  email       VARCHAR(150) NOT NULL,                 -- where it was sent
  code_hash   CHAR(64)     NOT NULL,                 -- HMAC-SHA256(code), never the code itself
  attempts    TINYINT      NOT NULL DEFAULT 0,       -- wrong guesses so far (locked at 5)
  expires_at  DATETIME     NOT NULL,
  used_at     DATETIME     NULL,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_email_otps_lookup (purpose, subject_key, used_at, expires_at),
  KEY idx_email_otps_rate (purpose, email, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
