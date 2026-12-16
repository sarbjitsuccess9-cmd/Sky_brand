-- FV — Future ventures & modern business systems (additive; nothing legacy is touched).
-- A venture = a modern/automated way to run a business (drone delivery, dark factory, cold-chain automation …) shown at /future.
-- Prices live in `sky_venture_plans` and are only ever shown to a visitor whose "Request details & pricing" was approved by staff.

CREATE TABLE IF NOT EXISTS sky_venture_categories (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  slug       VARCHAR(60)  NOT NULL,
  name       VARCHAR(100) NOT NULL,
  blurb      VARCHAR(255) NULL,
  motif      VARCHAR(30)  NOT NULL DEFAULT 'grid',      -- art motif used when a venture has no own motif
  sort_order INT          NOT NULL DEFAULT 0,
  is_active  TINYINT(1)   NOT NULL DEFAULT 1,
  UNIQUE KEY uq_vcat_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_ventures (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  slug            VARCHAR(80)  NOT NULL,
  category_id     INT          NULL,
  name            VARCHAR(150) NOT NULL,
  tagline         VARCHAR(255) NULL,
  status          ENUM('concept','roadmap','available') NOT NULL DEFAULT 'concept',   -- honest label shown on every card
  story           TEXT NULL,                                -- why this exists (plain, emotional)
  problem         TEXT NULL,
  solution        TEXT NULL,
  replaces_slug   VARCHAR(80)  NULL,                        -- sky_business_types.slug this modernises (optional link)
  replaces_label  VARCHAR(150) NULL,                        -- "Courier & last-mile delivery"
  replaces_sector VARCHAR(60)  NULL,                        -- sky_business_sectors.slug (drives "for your kind of business")
  motif           VARCHAR(30)  NULL,                        -- generated SVG scene: drone, factory, cold, shelves, ai, ev, farm, kitchen, print, solar, store, headset
  hero_image      VARCHAR(255) NULL,
  hero_video      VARCHAR(255) NULL,                        -- placeholder clips reference /media/video/*
  hero_poster     VARCHAR(255) NULL,
  timeline_text   VARCHAR(255) NULL,                        -- "Typically 8–16 weeks from site study to first run (planning estimate)"
  capabilities    LONGTEXT NULL,                            -- [{"label":…,"band":…}]  capability bands, never earnings promises
  roi             LONGTEXT NULL,                            -- [{"title":…,"body":…}]  ROI explainer WITHOUT prices
  faqs            LONGTEXT NULL,                            -- [{"q":…,"a":…}]
  compliance      LONGTEXT NULL,                            -- ["…"]  hedged licence / rule notes ("verify locally")
  team            LONGTEXT NULL,                            -- [{"role":…,"skills":…}]
  tags            VARCHAR(255) NULL,
  is_featured     TINYINT(1)   NOT NULL DEFAULT 0,
  is_published    TINYINT(1)   NOT NULL DEFAULT 1,
  sort_order      INT          NOT NULL DEFAULT 0,
  view_count      INT UNSIGNED NOT NULL DEFAULT 0,
  seo_title       VARCHAR(160) NULL,
  seo_description VARCHAR(255) NULL,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_venture_slug (slug),
  KEY idx_venture_cat (category_id, sort_order),
  KEY idx_venture_pub (is_published, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_venture_stages (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  venture_id INT NOT NULL,
  step_no    INT NOT NULL,
  title      VARCHAR(150) NOT NULL,
  body       TEXT NULL,
  role       VARCHAR(120) NULL,                              -- who does it
  tool       VARCHAR(160) NULL,                              -- with what
  automation ENUM('manual','assisted','automated','autonomous') NOT NULL DEFAULT 'assisted',
  duration   VARCHAR(60) NULL,
  KEY idx_vstage (venture_id, step_no)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_venture_infra (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  venture_id INT NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  kind       ENUM('equipment','software','space','utility','people') NOT NULL DEFAULT 'equipment',
  name       VARCHAR(150) NOT NULL,
  detail     VARCHAR(255) NULL,
  qty        VARCHAR(60)  NULL,
  KEY idx_vinfra (venture_id, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Plans: the ₹ band is private. Only a visitor with an approved request (or staff) ever receives price_min / price_max.
CREATE TABLE IF NOT EXISTS sky_venture_plans (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  venture_id INT NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  name       VARCHAR(100) NOT NULL,
  best_for   VARCHAR(255) NULL,
  summary    VARCHAR(500) NULL,
  includes   TEXT NULL,                                      -- one per line
  price_min  BIGINT UNSIGNED NULL,                           -- INR, indicative planning band
  price_max  BIGINT UNSIGNED NULL,
  KEY idx_vplan (venture_id, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_venture_media (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  venture_id INT NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  kind       ENUM('image','video','diagram') NOT NULL DEFAULT 'image',
  src        VARCHAR(255) NOT NULL,
  poster     VARCHAR(255) NULL,
  caption    VARCHAR(255) NULL,
  KEY idx_vmedia (venture_id, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- What a visitor chose (cookie `sky_vid` = visitor_key; members are linked when they were signed in).
CREATE TABLE IF NOT EXISTS sky_venture_picks (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  visitor_key CHAR(32)    NOT NULL,
  venture_id  INT         NOT NULL,
  owner_role  VARCHAR(20) NULL,
  owner_id    INT         NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_vpick (visitor_key, venture_id),
  KEY idx_vpick_venture (venture_id),
  KEY idx_vpick_owner (owner_role, owner_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- "Request details & pricing" → one request per submission; approval unlocks the plan prices for every venture in it.
CREATE TABLE IF NOT EXISTS sky_venture_requests (
  id                INT AUTO_INCREMENT PRIMARY KEY,
  code              VARCHAR(16)  NOT NULL,
  access_token      CHAR(40)     NOT NULL,                   -- the private status/price link (/future/request/<token>)
  visitor_key       CHAR(32)     NULL,
  owner_role        VARCHAR(20)  NULL,
  owner_id          INT          NULL,
  name              VARCHAR(120) NOT NULL,
  phone             VARCHAR(30)  NULL,
  email             VARCHAR(160) NULL,
  city              VARCHAR(80)  NULL,
  state             VARCHAR(80)  NULL,
  budget_band       VARCHAR(30)  NULL,
  timeline          VARCHAR(30)  NULL,
  message           TEXT NULL,
  status            ENUM('pending','approved','declined') NOT NULL DEFAULT 'pending',
  pipeline          VARCHAR(20)  NOT NULL DEFAULT 'new',     -- new, specialist, proposal, won, lost
  assignee_staff_id INT          NULL,
  decided_by        INT          NULL,
  decided_at        DATETIME     NULL,
  decline_reason    VARCHAR(255) NULL,
  enquiry_id        INT          NULL,
  lead_id           INT          NULL,
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_vreq_code (code),
  UNIQUE KEY uq_vreq_token (access_token),
  KEY idx_vreq_status (status, created_at),
  KEY idx_vreq_owner (owner_role, owner_id),
  KEY idx_vreq_visitor (visitor_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_venture_request_items (
  request_id INT NOT NULL,
  venture_id INT NOT NULL,
  plan_id    INT NULL,
  PRIMARY KEY (request_id, venture_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
