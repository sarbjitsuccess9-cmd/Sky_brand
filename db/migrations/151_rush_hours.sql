-- Rush-hour windows (workstream O): configurable "hot" times of day when the header/hero gets a lively highlight and an offer
-- strip appears. Evaluated in the visitor's browser against IST (Asia/Kolkata) so the public pages stay cached. Additive.

CREATE TABLE IF NOT EXISTS sky_rush_windows (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  label      VARCHAR(60)  NOT NULL,
  days       VARCHAR(7)   NOT NULL DEFAULT '1111111',        -- Mon..Sun, 1 = on
  start_min  SMALLINT     NOT NULL,                          -- minutes after midnight IST
  end_min    SMALLINT     NOT NULL,                          -- exclusive; end <= start means "past midnight" is not supported (split it)
  headline   VARCHAR(120) NULL,
  offer      VARCHAR(220) NULL,
  cta_label  VARCHAR(50)  NULL,
  cta_href   VARCHAR(190) NULL,
  style      VARCHAR(10)  NOT NULL DEFAULT 'glow',           -- glow | pulse | sweep
  enabled    TINYINT(1)   NOT NULL DEFAULT 1,
  sort_order INT          NOT NULL DEFAULT 0,
  updated_by INT          NULL,
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_rush_label (label),
  KEY idx_rush_enabled (enabled, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO sky_occasion_settings (skey, svalue) VALUES ('rush_on', '1');
