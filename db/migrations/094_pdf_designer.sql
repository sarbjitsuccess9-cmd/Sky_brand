-- PD: visual PDF template designer ("Canva-lite for PDFs") for Engine + Seller Hub. Additive only.
-- Owners are (owner_role, owner_id): entrepreneur = eb_vendor_list.id, vendor = vendor_list.id, retailer = b_vendor_list.id.
-- Docs: docs/modules/pdfdesigner.md

-- Uploaded files: brand logos, pictures and PDFs used as page backgrounds. The file itself is saved by src/lib/storage.ts;
-- the browser only ever sees /api/pdfdesigner/assets/:id/file, which checks the signed-in owner.
CREATE TABLE IF NOT EXISTS pd_assets (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  owner_role  VARCHAR(20)  NOT NULL,
  owner_id    INT          NOT NULL,
  kind        ENUM('logo','image','pdf') NOT NULL DEFAULT 'image',
  name        VARCHAR(200) NOT NULL,
  mime        VARCHAR(80)  NOT NULL,
  bytes       INT          NOT NULL DEFAULT 0,
  width       INT          NULL,
  height      INT          NULL,
  pages       INT          NULL,
  stored_path VARCHAR(300) NOT NULL,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted_at  DATETIME     NULL,
  KEY idx_pd_assets_owner (owner_role, owner_id, kind, deleted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Brand kit: one row per owner. Designs refer to the logo SLOTS and {{tokens}}, never to ids, so editing this updates every design.
CREATE TABLE IF NOT EXISTS pd_brand (
  owner_role    VARCHAR(20)  NOT NULL,
  owner_id      INT          NOT NULL,
  company       VARCHAR(160) NOT NULL DEFAULT '',
  tagline       VARCHAR(200) NOT NULL DEFAULT '',
  address       VARCHAR(500) NOT NULL DEFAULT '',
  phone         VARCHAR(60)  NOT NULL DEFAULT '',
  email         VARCHAR(160) NOT NULL DEFAULT '',
  website       VARCHAR(200) NOT NULL DEFAULT '',
  gst           VARCHAR(40)  NOT NULL DEFAULT '',
  color         VARCHAR(9)   NOT NULL DEFAULT '#1463ff',
  color2        VARCHAR(9)   NOT NULL DEFAULT '#05070d',
  logo_id       INT          NULL,
  logo_white_id INT          NULL,
  icon_id       INT          NULL,
  partner_id    INT          NULL,
  updated_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (owner_role, owner_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A user's designs. `doc` is the internal JSON (pages + elements) — never exposed for upload/download in the UI.
CREATE TABLE IF NOT EXISTS pd_templates (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  owner_role  VARCHAR(20)  NOT NULL,
  owner_id    INT          NOT NULL,
  title       VARCHAR(160) NOT NULL DEFAULT 'Untitled design',
  kind        ENUM('document','presentation') NOT NULL DEFAULT 'document',
  page_count  INT          NOT NULL DEFAULT 1,
  doc         LONGTEXT     NOT NULL,
  thumb       MEDIUMTEXT   NULL,
  starter_id  INT          NULL,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at  DATETIME     NULL,
  KEY idx_pd_tpl_owner (owner_role, owner_id, deleted_at, updated_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Starter templates managed by staff in /admin/pdf (text, shapes and logo placeholders only — no uploaded pictures).
CREATE TABLE IF NOT EXISTS pd_starters (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  slug        VARCHAR(60)  NOT NULL,
  title       VARCHAR(160) NOT NULL,
  category    VARCHAR(40)  NOT NULL DEFAULT 'general',
  description VARCHAR(300) NULL,
  kind        ENUM('document','presentation') NOT NULL DEFAULT 'document',
  doc         LONGTEXT     NOT NULL,
  sort_order  INT          NOT NULL DEFAULT 100,
  active      TINYINT(1)   NOT NULL DEFAULT 1,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at  DATETIME     NULL,
  UNIQUE KEY uq_pd_starter_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Which bundled fonts the editor offers (files live in /public/pdf-fonts; staff can switch them off).
CREATE TABLE IF NOT EXISTS pd_fonts (
  font_key   VARCHAR(40)  NOT NULL PRIMARY KEY,
  label      VARCHAR(80)  NOT NULL,
  sort_order INT          NOT NULL DEFAULT 100,
  active     TINYINT(1)   NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Limits per plan tier (spark … empire) and for Seller Hub accounts; edited in /admin/pdf.
CREATE TABLE IF NOT EXISTS pd_limits (
  tier           VARCHAR(20) NOT NULL PRIMARY KEY,
  label          VARCHAR(40) NOT NULL,
  max_templates  INT NOT NULL DEFAULT 10,
  max_pages      INT NOT NULL DEFAULT 20,
  max_assets     INT NOT NULL DEFAULT 40,
  max_upload_mb  INT NOT NULL DEFAULT 10,
  max_pdf_pages  INT NOT NULL DEFAULT 30,
  max_bulk_rows  INT NOT NULL DEFAULT 50,
  sort_order     INT NOT NULL DEFAULT 100
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One row per download (usage + admin stats). No file content.
CREATE TABLE IF NOT EXISTS pd_exports (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  owner_role  VARCHAR(20) NOT NULL,
  owner_id    INT         NOT NULL,
  template_id INT         NULL,
  kind        ENUM('pdf','png','bulk') NOT NULL DEFAULT 'pdf',
  pages       INT         NOT NULL DEFAULT 0,
  bytes       INT         NOT NULL DEFAULT 0,
  created_at  DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_pd_exports_owner (owner_role, owner_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
