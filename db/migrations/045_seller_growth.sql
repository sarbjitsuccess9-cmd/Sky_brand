-- Seller Hub (/seller) — growth half: ads, leads, lead finder, growth feed, events, pulse,
-- design studio, compliance (documents, Hire a CA, MSME/turnover).
-- Every seller-owned row is keyed by (seller_role, seller_id):
--   seller_role 'vendor'   → vendor_list.id    (B2B / bulk sellers)
--   seller_role 'retailer' → b_vendor_list.id  (B2C retail sellers)
-- New tables only; no legacy column is changed. Safe to re-run.

-- ---------- Ads ----------
CREATE TABLE IF NOT EXISTS seller_ad_campaigns (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  seller_role ENUM('vendor','retailer') NOT NULL,
  seller_id INT NOT NULL,
  name VARCHAR(160) NOT NULL,
  type ENUM('banner','slider','video') NOT NULL DEFAULT 'banner',
  placement ENUM('home','category','search','seller_corner') NOT NULL DEFAULT 'home',
  product_id INT NULL,
  headline VARCHAR(160) NULL,
  image_path VARCHAR(255) NULL,
  video_path VARCHAR(255) NULL,
  link_url VARCHAR(255) NULL,
  budget DECIMAL(12,2) NOT NULL DEFAULT 0,
  daily_cap DECIMAL(12,2) NOT NULL DEFAULT 0,
  cpc DECIMAL(8,2) NOT NULL DEFAULT 4.00,
  start_date DATE NOT NULL,
  end_date DATE NULL,
  status ENUM('draft','active','paused','ended') NOT NULL DEFAULT 'active',
  impressions INT NOT NULL DEFAULT 0,
  clicks INT NOT NULL DEFAULT 0,
  spend DECIMAL(12,2) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_ad_owner (seller_role, seller_id),
  KEY idx_ad_serve (placement, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS seller_ad_stats_daily (
  campaign_id INT NOT NULL,
  day DATE NOT NULL,
  impressions INT NOT NULL DEFAULT 0,
  clicks INT NOT NULL DEFAULT 0,
  spend DECIMAL(12,2) NOT NULL DEFAULT 0,
  PRIMARY KEY (campaign_id, day)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------- Leads ----------
CREATE TABLE IF NOT EXISTS buyer_requests (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  description TEXT NULL,
  category VARCHAR(80) NOT NULL,
  quantity VARCHAR(60) NULL,
  budget_min DECIMAL(12,2) NULL,
  budget_max DECIMAL(12,2) NULL,
  city VARCHAR(80) NULL,
  state VARCHAR(80) NULL,
  buyer_label VARCHAR(80) NOT NULL DEFAULT 'Verified buyer',
  buyer_type ENUM('retailer','distributor','business','reseller','individual','institution') NOT NULL DEFAULT 'business',
  status ENUM('open','closed') NOT NULL DEFAULT 'open',
  expires_at DATE NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_br_status (status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS seller_leads (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  seller_role ENUM('vendor','retailer') NOT NULL,
  seller_id INT NOT NULL,
  product_id INT NULL,
  buyer_request_id INT NULL,
  buyer_name VARCHAR(120) NOT NULL,
  buyer_phone VARCHAR(20) NULL,
  buyer_email VARCHAR(160) NULL,
  requirement TEXT NULL,
  quantity VARCHAR(60) NULL,
  city VARCHAR(80) NULL,
  source ENUM('marketplace','ad','storefront','lead_finder','referral','whatsapp','manual') NOT NULL DEFAULT 'marketplace',
  status ENUM('new','contacted','quoted','won','lost') NOT NULL DEFAULT 'new',
  quote_amount DECIMAL(12,2) NULL,
  last_message_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_lead_owner (seller_role, seller_id, status),
  UNIQUE KEY uq_lead_request (seller_role, seller_id, buyer_request_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS seller_lead_messages (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  lead_id INT NOT NULL,
  sender ENUM('seller','buyer','system') NOT NULL DEFAULT 'seller',
  body TEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_lm_lead (lead_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------- Growth: learning, posts, events, pulse ----------
CREATE TABLE IF NOT EXISTS seller_learn_items (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(120) NOT NULL,
  kind ENUM('tip','practice','tutorial') NOT NULL,
  title VARCHAR(200) NOT NULL,
  summary VARCHAR(400) NULL,
  body TEXT NULL,
  category VARCHAR(60) NOT NULL DEFAULT 'Sales',
  impact VARCHAR(60) NULL,
  video_url VARCHAR(255) NULL,
  thumbnail VARCHAR(255) NULL,
  duration_min INT NOT NULL DEFAULT 3,
  sort_order INT NOT NULL DEFAULT 0,
  status TINYINT(1) NOT NULL DEFAULT 1,
  UNIQUE KEY uq_learn_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS seller_posts (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  author_role ENUM('vendor','retailer','sky') NOT NULL DEFAULT 'sky',
  author_id INT NOT NULL DEFAULT 0,
  author_name VARCHAR(120) NOT NULL,
  author_avatar VARCHAR(255) NULL,
  author_city VARCHAR(80) NULL,
  kind ENUM('photo','video','tip','win') NOT NULL DEFAULT 'photo',
  title VARCHAR(200) NOT NULL,
  body TEXT NULL,
  media_path VARCHAR(255) NULL,
  poster_path VARCHAR(255) NULL,
  likes INT NOT NULL DEFAULT 0,
  status TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_posts_feed (status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS seller_post_likes (
  post_id INT NOT NULL,
  seller_role ENUM('vendor','retailer') NOT NULL,
  seller_id INT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (post_id, seller_role, seller_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_events (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(120) NOT NULL,
  title VARCHAR(200) NOT NULL,
  kind ENUM('webinar','workshop','expo','meetup','sale') NOT NULL DEFAULT 'webinar',
  summary VARCHAR(400) NULL,
  mode ENUM('online','offline') NOT NULL DEFAULT 'online',
  city VARCHAR(80) NULL,
  venue VARCHAR(200) NULL,
  starts_at DATETIME NOT NULL,
  ends_at DATETIME NULL,
  image_path VARCHAR(255) NULL,
  link_url VARCHAR(255) NULL,
  status TINYINT(1) NOT NULL DEFAULT 1,
  UNIQUE KEY uq_event_slug (slug),
  KEY idx_event_time (status, starts_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_event_rsvps (
  event_id INT NOT NULL,
  seller_role ENUM('vendor','retailer') NOT NULL,
  seller_id INT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (event_id, seller_role, seller_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS seller_pulse_questions (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(80) NOT NULL,
  question VARCHAR(255) NOT NULL,
  options VARCHAR(500) NOT NULL COMMENT 'Options separated by |',
  sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  UNIQUE KEY uq_pulse_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS seller_pulse_answers (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  question_id INT NOT NULL,
  seller_role ENUM('vendor','retailer') NOT NULL,
  seller_id INT NOT NULL,
  period CHAR(7) NOT NULL COMMENT 'YYYY-MM — one answer per question per month',
  answer VARCHAR(120) NOT NULL,
  comment VARCHAR(1000) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_pulse_once (question_id, seller_role, seller_id, period)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------- Design studio ----------
CREATE TABLE IF NOT EXISTS seller_designs (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  seller_role ENUM('vendor','retailer') NOT NULL,
  seller_id INT NOT NULL,
  name VARCHAR(160) NOT NULL,
  image_path VARCHAR(255) NOT NULL,
  product_id INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_design_owner (seller_role, seller_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------- Compliance ----------
CREATE TABLE IF NOT EXISTS seller_documents (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  seller_role ENUM('vendor','retailer') NOT NULL,
  seller_id INT NOT NULL,
  doc_type ENUM('gstin','pan','msme','fssai','trade_licence','iec','shop_act','trademark','iso','drug_licence','other') NOT NULL,
  doc_number VARCHAR(60) NULL,
  file_path VARCHAR(255) NULL,
  issued_on DATE NULL,
  expires_on DATE NULL,
  status ENUM('uploaded','verified','rejected','expired') NOT NULL DEFAULT 'uploaded',
  notes VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_doc_owner (seller_role, seller_id, doc_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ca_requests (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  seller_role ENUM('vendor','retailer') NOT NULL,
  seller_id INT NOT NULL,
  service ENUM('gst_registration','gst_returns','msme_udyam','fssai','trade_licence','iec','trademark','company_registration','income_tax','other') NOT NULL,
  business_name VARCHAR(200) NULL,
  contact_phone VARCHAR(20) NOT NULL,
  preferred_time VARCHAR(60) NULL,
  notes VARCHAR(1000) NULL,
  status ENUM('requested','assigned','in_progress','done','cancelled') NOT NULL DEFAULT 'requested',
  assigned_to VARCHAR(120) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_ca_owner (seller_role, seller_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Sales made outside Sky Brand (shop counter, other marketplaces) so the turnover tracker sees the whole business.
CREATE TABLE IF NOT EXISTS seller_turnover_entries (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  seller_role ENUM('vendor','retailer') NOT NULL,
  seller_id INT NOT NULL,
  entry_date DATE NOT NULL,
  amount DECIMAL(14,2) NOT NULL,
  channel VARCHAR(80) NOT NULL DEFAULT 'Offline / counter',
  note VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_turnover_owner (seller_role, seller_id, entry_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
