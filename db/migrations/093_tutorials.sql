-- TV: guided tours, step-by-step tutorials and the "?" help drawer for every panel. Additive only.
-- Text is English in the plain columns; other languages (hi, …) live in the `i18n` JSON: {"hi":{"title":"…","summary":"…"}}.
-- Docs: docs/modules/tutorials.md

-- One row per tutorial / tour / tip. `route` decides where it shows: '/engine/pdf' (exact page), '/engine/billing/*' (that page and below),
-- '' (the whole panel). `audience` is a comma list of session roles ('all' = everybody who can see the panel).
CREATE TABLE IF NOT EXISTS sky_tours (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  slug           VARCHAR(80)  NOT NULL,
  kind           ENUM('tour','tip') NOT NULL DEFAULT 'tour',
  panel          VARCHAR(20)  NOT NULL DEFAULT 'engine',
  route          VARCHAR(200) NOT NULL DEFAULT '',
  audience       VARCHAR(160) NOT NULL DEFAULT 'all',
  title          VARCHAR(160) NOT NULL,
  summary        VARCHAR(400) NOT NULL DEFAULT '',
  i18n           MEDIUMTEXT   NULL,
  character_pose VARCHAR(20)  NOT NULL DEFAULT 'wave',
  est_minutes    TINYINT UNSIGNED NOT NULL DEFAULT 1,
  auto_offer     TINYINT(1)   NOT NULL DEFAULT 0,
  next_slug      VARCHAR(80)  NULL,
  learn_href     VARCHAR(200) NULL,
  video_url      VARCHAR(300) NULL,
  cover_image    VARCHAR(300) NULL,
  status         ENUM('draft','published') NOT NULL DEFAULT 'draft',
  sort_order     INT          NOT NULL DEFAULT 100,
  created_by     INT          NULL,
  updated_by     INT          NULL,
  created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_sky_tours_slug (slug),
  KEY idx_sky_tours_panel (panel, status, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Steps. `selector` = CSS selector of the thing to spotlight (empty = a centred card); `route` = open this page first (multi-page tours).
CREATE TABLE IF NOT EXISTS sky_tour_steps (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  tour_id        INT          NOT NULL,
  sort_order     INT          NOT NULL DEFAULT 100,
  title          VARCHAR(160) NOT NULL,
  body           TEXT         NOT NULL,
  checklist      TEXT         NULL,
  i18n           MEDIUMTEXT   NULL,
  selector       VARCHAR(255) NULL,
  route          VARCHAR(200) NULL,
  placement      ENUM('auto','top','bottom','left','right') NOT NULL DEFAULT 'auto',
  character_pose VARCHAR(20)  NULL,
  character_mood VARCHAR(20)  NULL,
  image          VARCHAR(300) NULL,
  video_url      VARCHAR(300) NULL,
  cta_label      VARCHAR(80)  NULL,
  cta_href       VARCHAR(200) NULL,
  KEY idx_sky_tour_steps_tour (tour_id, sort_order),
  CONSTRAINT fk_sky_tour_steps_tour FOREIGN KEY (tour_id) REFERENCES sky_tours (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Where each signed-in person is in each tour (resume / skip / replay). Guests keep theirs in the browser only.
CREATE TABLE IF NOT EXISTS sky_tour_progress (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  user_role    VARCHAR(20) NOT NULL,
  user_id      INT         NOT NULL,
  tour_id      INT         NOT NULL,
  status       ENUM('started','completed','skipped','dismissed') NOT NULL DEFAULT 'started',
  step_index   SMALLINT    NOT NULL DEFAULT 0,
  max_step     SMALLINT    NOT NULL DEFAULT 0,
  runs         INT         NOT NULL DEFAULT 1,
  started_at   DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  completed_at DATETIME    NULL,
  UNIQUE KEY uq_sky_tour_progress (user_role, user_id, tour_id),
  KEY idx_sky_tour_progress_tour (tour_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Analytics log: view, offer, start, step, complete, skip, exit, replay, helpful, unhelpful. No personal data beyond role + id.
CREATE TABLE IF NOT EXISTS sky_tour_events (
  id         BIGINT AUTO_INCREMENT PRIMARY KEY,
  tour_id    INT         NOT NULL,
  event      VARCHAR(16) NOT NULL,
  step_index SMALLINT    NULL,
  user_role  VARCHAR(20) NULL,
  user_id    INT         NULL,
  lang       VARCHAR(8)  NULL,
  created_at DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_sky_tour_events_tour (tour_id, event, created_at),
  KEY idx_sky_tour_events_when (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
