-- 135 · Production content (round 8, workstream C): labelled sample brands, testimonials framework, ideas, services, business-type guides.
-- Additive and idempotent. Nothing here invents customers, orders or reviews.

-- Sample content flags. A sample product has status = 2 (NOT 1), so every existing "status = 1" query (shop, search, ranking, sitemap, cart,
-- JSON-LD, MLM, supply …) ignores it automatically; only the sample-aware pages (store, store product, product page, business page) read it.
ALTER TABLE eb_vendor_list ADD COLUMN IF NOT EXISTS is_sample TINYINT(1) NOT NULL DEFAULT 0;
ALTER TABLE user_websites  ADD COLUMN IF NOT EXISTS is_sample TINYINT(1) NOT NULL DEFAULT 0;
ALTER TABLE product_list   ADD COLUMN IF NOT EXISTS is_sample TINYINT(1) NOT NULL DEFAULT 0;
ALTER TABLE product_list   ADD KEY IF NOT EXISTS idx_product_sample (is_sample, status);
ALTER TABLE user_websites  ADD KEY IF NOT EXISTS idx_site_sample (is_sample);

-- Small key/value settings for this module ('samples_visible' = '1' | '0').
CREATE TABLE IF NOT EXISTS sky_content_settings (
  k          VARCHAR(60) NOT NULL PRIMARY KEY,
  v          VARCHAR(500) NOT NULL DEFAULT '',
  updated_by INT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Real, consented testimonials only. A row is shown publicly only when status = 'published' AND consent_given = 1.
-- source 'staff'  = a quote a real customer gave (email, call, letter) that staff typed in with their consent;
-- source 'review' = promoted from a real review (review_ref_type/review_ref_id point at product_reviews / sky_reviews).
CREATE TABLE IF NOT EXISTS sky_testimonials (
  id              INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name            VARCHAR(120) NOT NULL,
  role_title      VARCHAR(160) NULL,
  company         VARCHAR(160) NULL,
  city            VARCHAR(80) NULL,
  audience        VARCHAR(20) NOT NULL DEFAULT 'any',      -- any | entrepreneur | seller | buyer | b2b | partner
  quote           TEXT NOT NULL,
  rating          TINYINT UNSIGNED NULL,                    -- 1..5, optional; counts toward the overall rating only when present
  photo           VARCHAR(255) NULL,                        -- optional, only with the person's consent
  source          ENUM('staff','review') NOT NULL DEFAULT 'staff',
  review_ref_type VARCHAR(20) NULL,
  review_ref_id   INT NULL,
  consent_given   TINYINT(1) NOT NULL DEFAULT 0,
  consent_at      DATE NULL,
  consent_note    VARCHAR(300) NULL,                        -- how consent was given (email date, form id …)
  show_on         VARCHAR(120) NOT NULL DEFAULT 'home,you,business',
  business_slug   VARCHAR(80) NULL,                         -- show on that /business/<slug> page too
  status          ENUM('draft','published','hidden') NOT NULL DEFAULT 'draft',
  sort_order      INT NOT NULL DEFAULT 0,
  created_by      INT NULL,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_testi_pub (status, consent_given, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Ideas hub data (/ideas — page built by the personalisation workstream): first-business ideas with real guidance.
CREATE TABLE IF NOT EXISTS sky_ideas (
  id               INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  slug             VARCHAR(100) NOT NULL UNIQUE,
  title            VARCHAR(160) NOT NULL,
  summary          VARCHAR(400) NOT NULL,
  body             TEXT NULL,                               -- markdown-lite (features/seo/markdown.tsx)
  audience         VARCHAR(30) NOT NULL DEFAULT 'first-business', -- first-business | side-income | b2b | online | local | creator
  business_type    VARCHAR(80) NULL,                        -- sky_business_types.slug
  investment_min   INT UNSIGNED NULL,
  investment_max   INT UNSIGNED NULL,
  effort           VARCHAR(30) NULL,                        -- part-time | full-time | weekends
  first_steps      LONGTEXT NULL,                           -- JSON array of strings
  tags             VARCHAR(255) NULL,
  image            VARCHAR(255) NULL,
  seo_title        VARCHAR(200) NULL,
  seo_description  VARCHAR(300) NULL,
  status           ENUM('draft','published') NOT NULL DEFAULT 'published',
  sort_order       INT NOT NULL DEFAULT 0,
  created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_ideas_pub (status, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Services hub data (/services): what Sky does for you. No prices here — price is shown only after staff approve a request.
CREATE TABLE IF NOT EXISTS sky_service_catalog (
  id           INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  slug         VARCHAR(100) NOT NULL UNIQUE,
  name         VARCHAR(160) NOT NULL,
  category     VARCHAR(60) NOT NULL,                        -- Launch | Legal & tax | Brand & design | Selling | Growth | Operations | Money
  summary      VARCHAR(400) NOT NULL,
  description  TEXT NULL,
  who_for      VARCHAR(255) NULL,
  deliverables LONGTEXT NULL,                               -- JSON array of strings
  timeline     VARCHAR(80) NULL,
  cta_label    VARCHAR(60) NULL,
  cta_href     VARCHAR(200) NULL,
  icon         VARCHAR(40) NULL,                            -- lucide icon name
  image        VARCHAR(255) NULL,
  status       ENUM('draft','published') NOT NULL DEFAULT 'published',
  sort_order   INT NOT NULL DEFAULT 0,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_svc_pub (status, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Extra guidance for a business type (/business/<slug>): skills, typical products/services, plan fit, margins, GST/licence notes, FAQs, SEO fields.
CREATE TABLE IF NOT EXISTS sky_business_type_extra (
  type_slug        VARCHAR(80) NOT NULL PRIMARY KEY,
  who_its_for      VARCHAR(300) NULL,
  startup_band     VARCHAR(120) NULL,                       -- human band, e.g. "₹3–8 lakh (kitchen + licences)"
  skills           LONGTEXT NULL,                           -- JSON array
  typical_products LONGTEXT NULL,                           -- JSON array (what you sell)
  typical_services LONGTEXT NULL,                           -- JSON array (what you offer)
  margin_note      VARCHAR(400) NULL,
  gst_note         VARCHAR(500) NULL,
  plan_fit         VARCHAR(20) NULL,                        -- spark | ignite | summit | empire (sky_plan keys)
  plan_note        VARCHAR(300) NULL,
  faqs             LONGTEXT NULL,                           -- JSON [{q,a}]
  seo_title        VARCHAR(200) NULL,
  seo_description  VARCHAR(300) NULL,
  hero_image       VARCHAR(255) NULL,
  updated_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
