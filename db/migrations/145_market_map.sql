-- Sky market chart (M): admin-mapped chart. Keyframes the admin draws in /admin/market?tab=map, and the persisted
-- "what users see" series (the real index run through a slew-rate limiter, so users' line never jumps).
-- Additive and idempotent. Real ticks (sky_market_ticks) are never touched by mapping.

-- point = a node of the path (time -> value, eased towards the next node) · hold = flat range · pause = freeze the user line over a range
CREATE TABLE IF NOT EXISTS sky_market_keyframes (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  series      VARCHAR(80)  NOT NULL DEFAULT 'index',
  kind        VARCHAR(8)   NOT NULL DEFAULT 'point',      -- point | hold | pause
  at_time     DATETIME     NOT NULL,                       -- platform clock, whole hours
  until_time  DATETIME     NULL,                           -- hold / pause only (exclusive end)
  value       DOUBLE       NULL,                           -- index level (null for pause)
  ease        VARCHAR(8)   NOT NULL DEFAULT 'smooth',      -- smooth | linear | step (how the path leaves this node)
  note        VARCHAR(160) NULL,
  status      VARCHAR(8)   NOT NULL DEFAULT 'active',      -- active | cleared (soft delete keeps the history)
  created_by  INT          NULL,
  updated_by  INT          NULL,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  cleared_at  DATETIME     NULL,
  KEY idx_market_kf (series, status, at_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The line users see, one row per hour. Written once per hour and then frozen: editing the map only re-draws
-- hours from the first changed keyframe onward, so history users already saw is never silently rewritten.
CREATE TABLE IF NOT EXISTS sky_market_display (
  series     VARCHAR(80) NOT NULL DEFAULT 'index',
  bucket_at  DATETIME    NOT NULL,
  value      DOUBLE      NOT NULL,
  src        VARCHAR(6)  NOT NULL DEFAULT 'real',          -- real | map | hold | pause
  is_seed    TINYINT(1)  NOT NULL DEFAULT 0,
  PRIMARY KEY (series, bucket_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Display rules (all editable at /admin/market?tab=map): map on/off, max change per hour and per 24 h, tiny natural wobble.
INSERT IGNORE INTO sky_market_settings (skey, svalue) VALUES
  ('map_enabled', '1'), ('map_max_step_pct', '1.2'), ('map_max_day_pct', '15'), ('map_noise_pct', '0.25');
