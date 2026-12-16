-- FV — Guided support console (sky_guides …) and old-business automation intake (sky_automation_*). Additive only.

-- A guide = everything an agent needs for one service: what to say, what to ask, what to answer, where to send it next.
CREATE TABLE IF NOT EXISTS sky_guides (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  slug            VARCHAR(80)  NOT NULL,
  name            VARCHAR(150) NOT NULL,
  category        VARCHAR(60)  NOT NULL DEFAULT 'general',   -- registrations, money, brand, storefront, network, plans, ventures …
  summary         VARCHAR(255) NULL,
  keywords        VARCHAR(500) NULL,                         -- search words ("gst gstin tax registration")
  venture_slug    VARCHAR(80)  NULL,                         -- sky_ventures.slug when this guide is for a venture
  intro_script    TEXT NULL,                                 -- first words on the call / chat
  closing_script  TEXT NULL,
  enquiry_category VARCHAR(40) NULL,                         -- sky_enquiry_categories.cat_key used by "Send to a professional"
  lead_interest   VARCHAR(40)  NULL,
  escalate_team   VARCHAR(80)  NULL,                         -- who "Escalate" tells
  escalation      LONGTEXT NULL,                             -- [{"q":"key","op":"eq|in|gte|lte|contains","v":"…","note":"…"}]
  status          ENUM('draft','published') NOT NULL DEFAULT 'published',
  version         INT NOT NULL DEFAULT 1,
  is_active       TINYINT(1) NOT NULL DEFAULT 1,
  updated_by      INT NULL,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_guide_slug (slug),
  KEY idx_guide_cat (category, name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_guide_questions (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  guide_id   INT NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  q_key      VARCHAR(40)  NOT NULL,
  label      VARCHAR(200) NOT NULL,                          -- what we are capturing ("Business name")
  say        VARCHAR(500) NULL,                              -- the sentence to read out
  help       VARCHAR(500) NULL,                              -- hint for the agent
  type       ENUM('text','textarea','choice','multi','number','yesno','phone','email','city') NOT NULL DEFAULT 'text',
  options    TEXT NULL,                                      -- one per line: "value | Label"
  required   TINYINT(1) NOT NULL DEFAULT 0,
  rule_text  VARCHAR(160) NULL,                              -- "min=1;max=100;pattern=^[0-9]{6}$"
  show_if    VARCHAR(160) NULL,                              -- "other_key=value"
  KEY idx_gq (guide_id, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_guide_answers (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  guide_id   INT NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  kind       ENUM('faq','objection','snippet','warning') NOT NULL DEFAULT 'faq',
  title      VARCHAR(220) NOT NULL,                          -- the question, or "If they say …"
  body       TEXT NOT NULL,                                  -- the answer to give
  keywords   VARCHAR(255) NULL,
  KEY idx_ga (guide_id, kind, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_guide_versions (
  id        INT AUTO_INCREMENT PRIMARY KEY,
  guide_id  INT NOT NULL,
  version   INT NOT NULL,
  snapshot  LONGTEXT NOT NULL,                               -- whole guide (meta + questions + answers) as JSON
  note      VARCHAR(255) NULL,
  saved_by  INT NULL,
  saved_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_gv (guide_id, version)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Every call/chat an agent ran through a guide. Contact details go to the CRM lead, not here.
CREATE TABLE IF NOT EXISTS sky_guide_runs (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  guide_id      INT NOT NULL,
  version       INT NOT NULL DEFAULT 1,
  staff_id      INT NULL,
  customer_name VARCHAR(120) NULL,
  answers       LONGTEXT NULL,
  outcome       VARCHAR(30) NOT NULL DEFAULT 'saved',        -- saved, lead, enquiry, callback, escalated
  lead_id       INT NULL,
  enquiry_id    INT NULL,
  flags         VARCHAR(500) NULL,
  seconds       INT NULL,
  helpful       TINYINT NULL,                                -- 1 yes, 0 no
  feedback      VARCHAR(500) NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_gr_guide (guide_id, created_at),
  KEY idx_gr_staff (staff_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Old-business automation intake: a question tree per kind of business → a scored brief → routed to a team.
CREATE TABLE IF NOT EXISTS sky_automation_questions (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  sector     VARCHAR(60)  NULL,                              -- sky_business_sectors.slug; NULL = asked of every business
  grp        VARCHAR(20)  NOT NULL DEFAULT 'processes',      -- processes, pain, volume, systems, goal
  q_key      VARCHAR(40)  NOT NULL,
  label      VARCHAR(255) NOT NULL,
  help       VARCHAR(255) NULL,
  type       ENUM('choice','multi','text','textarea','number') NOT NULL DEFAULT 'choice',
  options    TEXT NULL,                                      -- one per line: "value | Label | points | venture-slug,venture-slug"
  show_if    VARCHAR(160) NULL,                              -- "other_key=value" (tree branch)
  sort_order INT NOT NULL DEFAULT 0,
  is_active  TINYINT(1) NOT NULL DEFAULT 1,
  UNIQUE KEY uq_aq (sector, q_key),
  KEY idx_aq_sector (sector, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_automation_routes (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  name       VARCHAR(120) NOT NULL,
  team_key   VARCHAR(40)  NOT NULL,
  team_label VARCHAR(120) NOT NULL,
  sectors    VARCHAR(500) NULL,                              -- comma list of sector slugs; empty = any
  min_score  INT NOT NULL DEFAULT 0,
  pro_offer  TINYINT(1) NOT NULL DEFAULT 0,                  -- also offer the (anonymised) enquiry to eligible professional partners
  note       VARCHAR(255) NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_active  TINYINT(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_automation_briefs (
  id                INT AUTO_INCREMENT PRIMARY KEY,
  code              VARCHAR(16)  NOT NULL,
  access_token      CHAR(40)     NOT NULL,
  visitor_key       CHAR(32)     NULL,
  owner_role        VARCHAR(20)  NULL,
  owner_id          INT          NULL,
  business_name     VARCHAR(160) NOT NULL,
  sector            VARCHAR(60)  NULL,
  business_type     VARCHAR(80)  NULL,                       -- sky_business_types.slug when chosen
  contact_name      VARCHAR(120) NOT NULL,
  phone             VARCHAR(30)  NULL,
  email             VARCHAR(160) NULL,
  city              VARCHAR(80)  NULL,
  state             VARCHAR(80)  NULL,
  answers           LONGTEXT     NULL,
  brief             LONGTEXT     NULL,                       -- structured brief: processes, pain points, volume, systems, suggestions
  score             INT          NOT NULL DEFAULT 0,         -- 0–100 "how ready / how much to gain"
  tier              VARCHAR(10)  NOT NULL DEFAULT 'start',   -- strong, good, start
  route_id          INT          NULL,
  team_key          VARCHAR(40)  NULL,
  status            VARCHAR(20)  NOT NULL DEFAULT 'new',     -- new, reviewing, specialist, proposal, won, lost, parked
  assignee_staff_id INT          NULL,
  staff_note        TEXT         NULL,
  enquiry_id        INT          NULL,
  lead_id           INT          NULL,
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_ab_code (code),
  UNIQUE KEY uq_ab_token (access_token),
  KEY idx_ab_status (status, created_at),
  KEY idx_ab_owner (owner_role, owner_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
