-- 042 · Business types directory, sectors and storefront enquiries (all new tables — no legacy columns touched).
-- Idempotent: safe to re-run.

-- Sectors group business types on /business and in the wizard.
CREATE TABLE IF NOT EXISTS sky_business_sectors (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(60) NOT NULL,
  name VARCHAR(120) NOT NULL,
  tagline VARCHAR(255) NULL,
  description TEXT NULL,
  image VARCHAR(255) NULL,
  legacy_category VARCHAR(50) NULL COMMENT 'business_modules.category used for wizard copy (retail, services, technology…)',
  template_slug VARCHAR(100) NULL COMMENT 'website_templates.slug that fits this sector best',
  match_keywords VARCHAR(255) NULL COMMENT 'comma list matched against category_list.name to link marketplace categories',
  sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  UNIQUE KEY uq_sky_business_sectors_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One row per business a person can start. JSON columns hold arrays (MariaDB stores JSON as LONGTEXT).
CREATE TABLE IF NOT EXISTS sky_business_types (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(80) NOT NULL,
  name VARCHAR(150) NOT NULL,
  sector VARCHAR(60) NOT NULL COMMENT 'sky_business_sectors.slug',
  tagline VARCHAR(255) NULL,
  description TEXT NULL,
  image VARCHAR(255) NULL,
  mode ENUM('online','offline','hybrid') NOT NULL DEFAULT 'hybrid',
  investment_min INT UNSIGNED NULL COMMENT 'INR',
  investment_max INT UNSIGNED NULL COMMENT 'INR',
  time_to_launch VARCHAR(60) NULL,
  licences JSON NULL COMMENT '["GST registration", …]',
  steps JSON NULL COMMENT '[{"title":…,"body":…}]',
  revenue_models JSON NULL COMMENT '["Product margin", …]',
  keywords VARCHAR(255) NULL COMMENT 'extra search words',
  template_slug VARCHAR(100) NULL COMMENT 'overrides the sector template',
  related_category_id INT NULL COMMENT 'category_list.id (optional, set by staff)',
  module_key VARCHAR(50) NULL COMMENT 'business_modules.module_key (portable link to the PHP module)',
  module_id INT NULL COMMENT 'business_modules.id when known',
  is_featured TINYINT(1) NOT NULL DEFAULT 0,
  sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_sky_business_types_slug (slug),
  KEY idx_sky_business_types_sector (sector, is_active, sort_order),
  KEY idx_sky_business_types_category (related_category_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Bookings, table reservations, prescriptions, bulk quotes and demo requests sent from storefronts.
CREATE TABLE IF NOT EXISTS sky_store_enquiries (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  website_id INT NOT NULL COMMENT 'user_websites.id',
  owner_id INT NOT NULL COMMENT 'eb_vendor_list.id',
  kind ENUM('booking','table','prescription','quote','demo','general') NOT NULL DEFAULT 'general',
  name VARCHAR(120) NOT NULL,
  phone VARCHAR(20) NULL,
  email VARCHAR(150) NULL,
  preferred_at DATETIME NULL,
  quantity VARCHAR(60) NULL COMMENT 'guests, units or plan size',
  message TEXT NULL,
  status ENUM('new','contacted','closed') NOT NULL DEFAULT 'new',
  ip VARCHAR(45) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_sky_store_enquiries_owner (owner_id, status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
