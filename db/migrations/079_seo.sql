-- SEO & AI-search engine: content (posts/vlogs/FAQs), comparison pages, local pages, legal/about pages, social handles,
-- storefront SEO fields, daily automation state. Docs: docs/modules/seo.md. New tables only — no legacy table is touched.

-- Key/value settings (AI-crawler policy, verification tags, analytics ids, thresholds, organisation facts).
CREATE TABLE IF NOT EXISTS sky_seo_settings (
  setting_key   VARCHAR(80) NOT NULL PRIMARY KEY,
  setting_value TEXT NULL,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Every social profile Sky Brand owns: Organization.sameAs, footer icons, share cards, app config.
CREATE TABLE IF NOT EXISTS sky_social_handles (
  id             INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  platform       VARCHAR(30) NOT NULL,                 -- instagram, facebook, youtube, x, linkedin, whatsapp, telegram, pinterest, threads …
  label          VARCHAR(80) NOT NULL,
  url            VARCHAR(300) NOT NULL,
  handle         VARCHAR(80) NULL,
  is_active      TINYINT(1) NOT NULL DEFAULT 1,
  is_placeholder TINYINT(1) NOT NULL DEFAULT 0,         -- placeholder rows are never shown publicly or in sameAs
  sort_order     INT NOT NULL DEFAULT 0,
  updated_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_social_platform (platform)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Blog posts, vlogs, guides, news, comparison articles. `updated_at` is set only by a real content edit (never ON UPDATE).
CREATE TABLE IF NOT EXISTS sky_posts (
  id              INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  slug            VARCHAR(160) NOT NULL,
  type            ENUM('post','vlog','faq','guide','comparison','news') NOT NULL DEFAULT 'post',
  title           VARCHAR(200) NOT NULL,
  summary         VARCHAR(500) NULL,
  key_takeaways   LONGTEXT NULL,                        -- JSON ["…"]
  body            MEDIUMTEXT NULL,                      -- markdown-lite (see src/features/seo/markdown.tsx)
  faq             LONGTEXT NULL,                        -- JSON [{q,a}] questions this page answers
  hero_image      VARCHAR(255) NULL,
  video_url       VARCHAR(400) NULL,
  poster          VARCHAR(255) NULL,
  duration_sec    INT NULL,
  transcript      MEDIUMTEXT NULL,
  search_intent   ENUM('informational','commercial','transactional','navigational') NOT NULL DEFAULT 'informational',
  primary_keyword VARCHAR(160) NULL,
  category        VARCHAR(60) NOT NULL DEFAULT 'Getting started',
  tags            VARCHAR(255) NULL,                    -- comma list
  state           VARCHAR(80) NULL,                     -- optional local targeting
  city            VARCHAR(80) NULL,
  author_name     VARCHAR(120) NOT NULL DEFAULT 'Sky Brand team',
  author_title    VARCHAR(160) NULL,
  status          ENUM('draft','scheduled','published') NOT NULL DEFAULT 'draft',
  published_at    DATETIME NULL,
  updated_at      DATETIME NULL,                        -- last REAL edit (shown as "Last updated")
  review_due_at   DATE NULL,
  canonical_url   VARCHAR(300) NULL,
  reading_minutes SMALLINT NOT NULL DEFAULT 1,
  content_hash    CHAR(32) NULL,                        -- md5 of the editable content; updated_at moves only when it changes
  question_id     INT NULL,                             -- sky_seo_questions.id this post answers
  views           INT NOT NULL DEFAULT 0,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_post_slug (slug),
  KEY idx_post_list (status, published_at),
  KEY idx_post_type (type, status, published_at),
  KEY idx_post_category (category)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Question bank: what people actually ask. One click turns a question into a draft post.
CREATE TABLE IF NOT EXISTS sky_seo_questions (
  id              INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  question        VARCHAR(255) NOT NULL,
  topic           VARCHAR(60) NOT NULL DEFAULT 'Getting started',
  intent          ENUM('informational','commercial','transactional','navigational') NOT NULL DEFAULT 'informational',
  priority        TINYINT NOT NULL DEFAULT 3,           -- 1 (low) … 5 (high)
  source          VARCHAR(30) NOT NULL DEFAULT 'curated', -- curated | site-search | manual
  status          ENUM('open','drafted','answered','skipped') NOT NULL DEFAULT 'open',
  post_id         INT NULL,
  surfaced_on     DATE NULL,                            -- the "answer today" list is picked by the daily job
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_seo_question (question),
  KEY idx_seo_q_status (status, priority),
  KEY idx_seo_q_surfaced (surfaced_on)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Short FAQ entries (/faq, FAQPage JSON-LD, llms.txt).
CREATE TABLE IF NOT EXISTS sky_faqs (
  id            INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  category      VARCHAR(60) NOT NULL,
  question      VARCHAR(255) NOT NULL,
  answer        TEXT NOT NULL,                          -- markdown-lite
  sort_order    INT NOT NULL DEFAULT 0,
  status        ENUM('draft','published') NOT NULL DEFAULT 'published',
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  review_due_at DATE NULL,
  UNIQUE KEY uq_faq_question (question),
  KEY idx_faq_cat (category, status, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- About / What we provide / Legal pages, edited in Admin → SEO → Pages. Content is versioned.
CREATE TABLE IF NOT EXISTS sky_pages (
  id             INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  slug           VARCHAR(80) NOT NULL,                  -- about, what-we-provide, legal-terms …
  kind           ENUM('about','provide','legal') NOT NULL DEFAULT 'legal',
  title          VARCHAR(200) NOT NULL,
  description    VARCHAR(400) NULL,
  sections       LONGTEXT NOT NULL,                     -- JSON [{id, heading, body, href?, tag?}]
  version        INT NOT NULL DEFAULT 1,
  status         ENUM('draft','published') NOT NULL DEFAULT 'published',
  effective_date DATE NULL,
  admin_notes    TEXT NULL,                             -- never shown publicly (e.g. "draft — have a lawyer review")
  sort_order     INT NOT NULL DEFAULT 0,
  updated_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_page_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_page_versions (
  id         INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  page_id    INT NOT NULL,
  version    INT NOT NULL,
  title      VARCHAR(200) NOT NULL,
  sections   LONGTEXT NOT NULL,
  note       VARCHAR(200) NULL,
  saved_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_page_version (page_id, version)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Comparison pages (/compare/[slug]) and the fact-check ledger behind them.
CREATE TABLE IF NOT EXISTS sky_competitors (
  id          INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  slug        VARCHAR(60) NOT NULL,
  name        VARCHAR(80) NOT NULL,
  website     VARCHAR(200) NULL,
  kind        VARCHAR(80) NULL,                         -- e.g. "B2B marketplace"
  intro       TEXT NULL,                                -- what it is (neutral, public description)
  model_text  TEXT NULL,                                -- how it generally works for sellers
  best_for    TEXT NULL,                                -- who it suits
  sky_better  TEXT NULL,                                -- JSON ["where Sky differs …"]
  reviewed_on DATE NULL,                                -- shown as "last reviewed"
  status      ENUM('draft','published') NOT NULL DEFAULT 'published',
  sort_order  INT NOT NULL DEFAULT 0,
  UNIQUE KEY uq_competitor_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_seo_facts (
  id            INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  competitor_id INT NOT NULL,
  claim         VARCHAR(400) NOT NULL,
  source_url    VARCHAR(300) NULL,
  source_note   VARCHAR(300) NULL,
  status        ENUM('pending','verified','disputed','retired') NOT NULL DEFAULT 'pending',
  verified_on   DATE NULL,
  verify_by     DATE NOT NULL,
  KEY idx_fact_comp (competitor_id, status),
  KEY idx_fact_due (verify_by)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Curated guidance for every state / UT: powers /in/[state] and is the unique content that lets a state page be indexed.
CREATE TABLE IF NOT EXISTS sky_local_guides (
  id          INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  slug        VARCHAR(60) NOT NULL,
  name        VARCHAR(80) NOT NULL,
  kind        ENUM('state','ut') NOT NULL DEFAULT 'state',
  gst_code    CHAR(2) NULL,
  capital     VARCHAR(80) NULL,
  region      VARCHAR(30) NULL,
  strengths   VARCHAR(400) NULL,                        -- what the state is known for (hedged)
  guidance    TEXT NULL,                                -- markdown-lite state-specific pointers
  single_window VARCHAR(200) NULL,                      -- state investor / single-window portal name where known
  cities      VARCHAR(400) NULL,                        -- comma list of major cities
  faq         LONGTEXT NULL,                            -- JSON [{q,a}]
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_local_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- On-site search queries (logged from /shop?q=): feeds "search questions to answer today".
CREATE TABLE IF NOT EXISTS sky_search_log (
  id         INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  q          VARCHAR(160) NOT NULL,
  results    INT NOT NULL DEFAULT 0,
  source     VARCHAR(20) NOT NULL DEFAULT 'shop',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_search_q (q, created_at),
  KEY idx_search_time (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Storefront SEO fields an entrepreneur edits in Engine → Storefront (per store and per product).
CREATE TABLE IF NOT EXISTS sky_seo_store (
  id               INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  scope            ENUM('store','product') NOT NULL,
  ref_id           INT NOT NULL,                        -- user_websites.id (store) or product_list.id (product)
  owner_id         INT NOT NULL,                        -- eb_vendor_list.id — every read/write filters by it
  meta_title       VARCHAR(70) NULL,
  meta_description VARCHAR(170) NULL,
  keywords         VARCHAR(200) NULL,
  og_image         VARCHAR(255) NULL,
  noindex          TINYINT(1) NOT NULL DEFAULT 0,
  updated_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_seo_store (scope, ref_id),
  KEY idx_seo_store_owner (owner_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Daily automation: what URLs existed / changed (drives "new today" and IndexNow), run log, health report, refresh queue.
CREATE TABLE IF NOT EXISTS sky_seo_url_state (
  url_hash    CHAR(32) NOT NULL PRIMARY KEY,            -- md5(url)
  url         VARCHAR(500) NOT NULL,
  kind        VARCHAR(20) NOT NULL,
  lastmod     VARCHAR(30) NULL,
  first_seen  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_seen   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  pinged_mod  VARCHAR(30) NULL,                         -- lastmod value last sent to IndexNow
  pinged_at   DATETIME NULL,
  KEY idx_url_first (first_seen),
  KEY idx_url_kind (kind)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_seo_runs (
  id         INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  run_date   DATE NOT NULL,
  started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  finished_at DATETIME NULL,
  summary    LONGTEXT NULL,                             -- JSON counters
  UNIQUE KEY uq_seo_run_date (run_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_seo_health (
  id         INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  run_date   DATE NOT NULL,
  severity   ENUM('error','warn','info') NOT NULL DEFAULT 'warn',
  check_key  VARCHAR(40) NOT NULL,
  url        VARCHAR(300) NULL,
  message    VARCHAR(400) NOT NULL,
  KEY idx_health_run (run_date, severity)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_seo_refresh (
  id         INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  post_id    INT NOT NULL,
  reason     VARCHAR(160) NOT NULL,
  checklist  LONGTEXT NULL,                             -- JSON [{key,label,done}]
  status     ENUM('open','done','dismissed') NOT NULL DEFAULT 'open',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  done_at    DATETIME NULL,
  KEY idx_refresh_post (post_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
