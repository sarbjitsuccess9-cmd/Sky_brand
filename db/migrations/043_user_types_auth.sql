-- Sign-in for every PHP user type (vendor_list, b_vendor_list, m_vendor_list, f_distributor_list)
-- plus password reset links. Adds columns only; legacy columns are untouched. Safe to re-run.

ALTER TABLE vendor_list        ADD COLUMN IF NOT EXISTS google_id VARCHAR(64) NULL DEFAULT NULL;
ALTER TABLE b_vendor_list      ADD COLUMN IF NOT EXISTS google_id VARCHAR(64) NULL DEFAULT NULL;
ALTER TABLE m_vendor_list      ADD COLUMN IF NOT EXISTS google_id VARCHAR(64) NULL DEFAULT NULL;
ALTER TABLE f_distributor_list ADD COLUMN IF NOT EXISTS google_id VARCHAR(64) NULL DEFAULT NULL;

CREATE INDEX IF NOT EXISTS idx_vendor_list_google        ON vendor_list (google_id);
CREATE INDEX IF NOT EXISTS idx_b_vendor_list_google      ON b_vendor_list (google_id);
CREATE INDEX IF NOT EXISTS idx_m_vendor_list_google      ON m_vendor_list (google_id);
CREATE INDEX IF NOT EXISTS idx_f_distributor_list_google ON f_distributor_list (google_id);

-- The PHP table `password_resets` (email-only) stays as it is; the new app keeps its own,
-- because one email can exist in several account tables (role + user_id identify the row).
CREATE TABLE IF NOT EXISTS sky_password_resets (
  id          INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  role        VARCHAR(20) NOT NULL,
  user_id     INT NOT NULL,
  token_hash  CHAR(64) NOT NULL,
  expires_at  DATETIME NOT NULL,
  used_at     DATETIME NULL DEFAULT NULL,
  request_ip  VARCHAR(45) NULL DEFAULT NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_token (token_hash),
  KEY idx_user (role, user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
