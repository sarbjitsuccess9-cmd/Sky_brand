-- Sky market chart (MK): a platform ACTIVITY index built from real orders, GMV, sign-ups, searches and visits.
-- Not a financial product. Additive and idempotent.

-- One row per tracked series: the overall index, a category, a state or an account type.
CREATE TABLE IF NOT EXISTS sky_market_series (
  series       VARCHAR(80)  NOT NULL PRIMARY KEY,          -- 'index' | 'cat:<category_list.id>' | 'state:<slug>' | 'type:<role>'
  kind         VARCHAR(16)  NOT NULL,                      -- index | category | state | type
  label        VARCHAR(160) NOT NULL,
  base_json    TEXT         NULL,                          -- frozen base per metric (what "100" means); reset by "Rebuild history"
  enabled      TINYINT(1)   NOT NULL DEFAULT 1,
  ticker       TINYINT(1)   NOT NULL DEFAULT 0,            -- shown in the ticker strip
  sort_order   INT          NOT NULL DEFAULT 0,
  source       VARCHAR(10)  NOT NULL DEFAULT 'auto',       -- seed (illustrative history only) | auto (real activity)
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_market_series_kind (kind, enabled)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Hourly ticks. `value` = smoothed index level (100 = the base period), `activity` = the raw unsmoothed level,
-- orders/gmv/signups/searches/visits = what happened in that single hour (for drill-down and export).
CREATE TABLE IF NOT EXISTS sky_market_ticks (
  id         BIGINT AUTO_INCREMENT PRIMARY KEY,
  series     VARCHAR(80)  NOT NULL,
  bucket_at  DATETIME     NOT NULL,                        -- start of the hour (platform clock)
  value      DOUBLE       NOT NULL,
  activity   DOUBLE       NOT NULL DEFAULT 0,
  orders     INT          NOT NULL DEFAULT 0,
  gmv        DOUBLE       NOT NULL DEFAULT 0,
  signups    INT          NOT NULL DEFAULT 0,
  searches   INT          NOT NULL DEFAULT 0,
  visits     INT          NOT NULL DEFAULT 0,
  is_seed    TINYINT(1)   NOT NULL DEFAULT 0,              -- 1 = illustrative starter history, not real activity
  UNIQUE KEY uq_market_tick (series, bucket_at),
  KEY idx_market_tick_time (bucket_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Index definition and display settings (weights, window, smoothing, refresh interval …).
CREATE TABLE IF NOT EXISTS sky_market_settings (
  skey        VARCHAR(60) NOT NULL PRIMARY KEY,
  svalue      TEXT        NULL,
  updated_by  INT         NULL,
  updated_at  DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Aggregation runs (also the soft lock that stops two refreshes overlapping).
CREATE TABLE IF NOT EXISTS sky_market_runs (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  started_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  finished_at  DATETIME     NULL,
  status       VARCHAR(12)  NOT NULL DEFAULT 'running',     -- running | ok | quiet | failed
  mode         VARCHAR(12)  NOT NULL DEFAULT 'hourly',      -- hourly | backfill | rebuild
  ticks        INT          NOT NULL DEFAULT 0,
  series_n     INT          NOT NULL DEFAULT 0,
  note         VARCHAR(255) NULL,
  staff_id     INT          NULL,
  KEY idx_market_runs_at (started_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
