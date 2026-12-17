-- Occasions (workstream O): a data-driven calendar of Indian + global days. Each row picks a logo variant (a code-side "motif"),
-- banner copy and a "did you know" history card. Dates are either a fixed month/day (every year) or explicit rows in
-- sky_occasion_dates (lunar festivals, listed up to 2030 and editable in /admin/occasions). Additive and idempotent.

CREATE TABLE IF NOT EXISTS sky_occasions (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  slug          VARCHAR(80)  NOT NULL,
  name          VARCHAR(120) NOT NULL,
  region        VARCHAR(8)   NOT NULL DEFAULT 'in',        -- in | global
  category      VARCHAR(16)  NOT NULL DEFAULT 'festival',  -- national | remembrance | festival | awareness
  tone          VARCHAR(8)   NOT NULL DEFAULT 'festive',   -- festive | calm | solemn (solemn = no motion, no offers, quiet banner)
  motif         VARCHAR(40)  NOT NULL,                      -- logo variant key, see src/features/occasions/art/motifs.ts
  color_a       VARCHAR(7)   NULL,                          -- optional wordmark gradient override (#rrggbb)
  color_b       VARCHAR(7)   NULL,
  fixed_month   TINYINT      NULL,                          -- same date every year ...
  fixed_day     TINYINT      NULL,
  lead_days     TINYINT      NOT NULL DEFAULT 1,            -- show this many days before the day
  tail_days     TINYINT      NOT NULL DEFAULT 0,            -- and this many days after the last day
  priority      SMALLINT     NOT NULL DEFAULT 50,           -- when several overlap the highest wins the logo
  headline      VARCHAR(160) NULL,
  subline       VARCHAR(255) NULL,
  cta_label     VARCHAR(60)  NULL,
  cta_href      VARCHAR(190) NULL,
  history_title VARCHAR(160) NULL,
  history_body  TEXT         NULL,
  logo_on       TINYINT(1)   NOT NULL DEFAULT 1,
  banner_on     TINYINT(1)   NOT NULL DEFAULT 1,
  history_on    TINYINT(1)   NOT NULL DEFAULT 1,
  app_on        TINYINT(1)   NOT NULL DEFAULT 1,            -- in-app splash + favicon / icon variant
  enabled       TINYINT(1)   NOT NULL DEFAULT 1,
  is_seed       TINYINT(1)   NOT NULL DEFAULT 0,            -- shipped with the app (admin may edit; never overwritten by a re-seed)
  sort_order    INT          NOT NULL DEFAULT 0,
  updated_by    INT          NULL,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_occasion_slug (slug),
  KEY idx_occasion_enabled (enabled, region)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One row per observance (a multi-day festival is one row with starts_on..ends_on).
CREATE TABLE IF NOT EXISTS sky_occasion_dates (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  occasion_id INT          NOT NULL,
  starts_on   DATE         NOT NULL,
  ends_on     DATE         NOT NULL,
  note        VARCHAR(160) NULL,                            -- e.g. "computed for Delhi; confirm with your local panchang"
  UNIQUE KEY uq_occasion_start (occasion_id, starts_on),
  KEY idx_occasion_range (starts_on, ends_on)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Global switches and options (k/v).
CREATE TABLE IF NOT EXISTS sky_occasion_settings (
  skey   VARCHAR(60)  NOT NULL PRIMARY KEY,
  svalue VARCHAR(500) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO sky_occasion_settings (skey, svalue) VALUES
  ('logo_on', '1'), ('banner_on', '1'), ('splash_on', '1'), ('icons_on', '1'), ('region', 'in'), ('tz_minutes', '330');
