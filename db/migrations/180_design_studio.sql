-- Developer / Design Studio (Admin → Developer): every editable piece of the site's look lives here as code with a DEFAULT and a CURRENT copy.
--   default_code  = what ships with Sky Brand (never edited from the UI)
--   current_code  = the staff edit (NULL = still on the default). "Reset to default" sets it back to NULL.
-- website_templates stays the source for store designs; its config is mirrored here (kind 'template') so it can be reset and versioned.
CREATE TABLE IF NOT EXISTS sky_design_assets (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT,
  asset_key    VARCHAR(80)  NOT NULL,
  kind         VARCHAR(24)  NOT NULL COMMENT 'tokens | css | logo | auth | template | sections | custom',
  title        VARCHAR(160) NOT NULL,
  description  VARCHAR(500) NULL,
  lang         VARCHAR(8)   NOT NULL DEFAULT 'json' COMMENT 'json | css',
  default_code MEDIUMTEXT   NOT NULL,
  current_code MEDIUMTEXT   NULL,
  is_paid      TINYINT(1)   NOT NULL DEFAULT 0,
  min_plan     VARCHAR(20)  NULL COMMENT 'spark|ignite|ascend|summit|titan|empire — who may use it when is_paid',
  audience     VARCHAR(12)  NOT NULL DEFAULT 'site' COMMENT 'site | store | both',
  status       VARCHAR(10)  NOT NULL DEFAULT 'live' COMMENT 'live | draft (draft = edited but not applied)',
  version      INT UNSIGNED NOT NULL DEFAULT 1,
  updated_by   INT UNSIGNED NULL,
  updated_at   DATETIME     NULL,
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_design_key (asset_key),
  KEY idx_design_kind (kind, audience)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_design_versions (
  id        INT UNSIGNED NOT NULL AUTO_INCREMENT,
  asset_id  INT UNSIGNED NOT NULL,
  version   INT UNSIGNED NOT NULL,
  code      MEDIUMTEXT   NOT NULL,
  note      VARCHAR(200) NULL,
  saved_by  INT UNSIGNED NULL,
  saved_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_design_ver (asset_id, version)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
