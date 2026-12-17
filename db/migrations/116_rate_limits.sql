-- Shared rate-limit counters for running several app copies (P3 scale-readiness). Only used when RATE_LIMIT_STORE=db; otherwise unused.
-- Additive and idempotent. reset_at is a unix timestamp in milliseconds.
CREATE TABLE IF NOT EXISTS sky_rate_limits (
  k        VARCHAR(190) NOT NULL PRIMARY KEY,
  hits     INT          NOT NULL DEFAULT 0,
  reset_at BIGINT       NOT NULL,
  KEY idx_rate_reset (reset_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
