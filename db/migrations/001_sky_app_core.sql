-- Sky Brand app — core additions on top of the original mvogms schema.
-- Nothing here drops or renames existing columns, so the legacy PHP code keeps working.
-- ID mapping used by the app (see docs/DATABASE.md):
--   eb_vendor_list.id  = entrepreneur (Business Engine user). All user_* tables and eb_* tables point here.
--   client_list.id     = shopper.
--   users.id           = Sky Brand staff (admin panel).

-- The original dump contained cart rows pointing at a vendor/product that do not exist.
DELETE FROM cart_list
WHERE client_id NOT IN (SELECT id FROM vendor_list)
   OR product_id NOT IN (SELECT id FROM product_list);

-- Google sign-in
ALTER TABLE eb_vendor_list
  ADD COLUMN google_id VARCHAR(64) NULL AFTER email,
  ADD UNIQUE KEY uq_eb_vendor_google (google_id);

ALTER TABLE client_list
  ADD COLUMN google_id VARCHAR(64) NULL AFTER email,
  ADD UNIQUE KEY uq_client_google (google_id);

-- Products & categories owned by an entrepreneur (product_list.vendor_id stays for legacy vendor_list rows).
ALTER TABLE product_list
  ADD COLUMN eb_vendor_id INT(11) NULL AFTER vendor_id,
  ADD KEY idx_product_eb_vendor (eb_vendor_id),
  ADD KEY idx_product_category (category_id),
  ADD CONSTRAINT fk_product_eb_vendor FOREIGN KEY (eb_vendor_id) REFERENCES eb_vendor_list (id) ON DELETE CASCADE;

ALTER TABLE category_list
  ADD COLUMN eb_vendor_id INT(11) NULL AFTER vendor_id,
  ADD COLUMN sort_order INT(11) NOT NULL DEFAULT 0,
  ADD KEY idx_category_eb_vendor (eb_vendor_id);

-- Storefront address: https://<app>/store/<subdomain>
ALTER TABLE user_websites
  ADD UNIQUE KEY uq_user_websites_subdomain (subdomain),
  ADD KEY idx_user_websites_user (user_id);

-- Idea vault + pipeline board (Engine → Ideas)
CREATE TABLE eb_ideas (
  id INT(11) NOT NULL AUTO_INCREMENT,
  user_id INT(11) NOT NULL,
  title VARCHAR(160) NOT NULL,
  description TEXT NULL,
  market VARCHAR(120) NULL,
  stage ENUM('idea','research','building','launched','parked') NOT NULL DEFAULT 'idea',
  score TINYINT(3) NOT NULL DEFAULT 0,
  sort_order INT(11) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_ideas_user (user_id, stage, sort_order),
  CONSTRAINT fk_ideas_user FOREIGN KEY (user_id) REFERENCES eb_vendor_list (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The entrepreneur's own suppliers / vendors / logistics partners (Engine → Suppliers)
CREATE TABLE eb_suppliers (
  id INT(11) NOT NULL AUTO_INCREMENT,
  user_id INT(11) NOT NULL,
  kind ENUM('supplier','manufacturer','wholesaler','logistics','service') NOT NULL DEFAULT 'supplier',
  name VARCHAR(160) NOT NULL,
  contact_name VARCHAR(120) NULL,
  email VARCHAR(150) NULL,
  phone VARCHAR(20) NULL,
  city VARCHAR(80) NULL,
  category VARCHAR(120) NULL,
  payment_terms VARCHAR(80) NULL,
  rating DECIMAL(2,1) NULL,
  status ENUM('active','onboarding','paused') NOT NULL DEFAULT 'active',
  notes TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_suppliers_user (user_id),
  CONSTRAINT fk_suppliers_user FOREIGN KEY (user_id) REFERENCES eb_vendor_list (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE eb_purchase_orders (
  id INT(11) NOT NULL AUTO_INCREMENT,
  user_id INT(11) NOT NULL,
  supplier_id INT(11) NOT NULL,
  reference VARCHAR(40) NOT NULL,
  items_json TEXT NULL,
  total DECIMAL(12,2) NOT NULL DEFAULT 0,
  status ENUM('draft','sent','acknowledged','received','cancelled') NOT NULL DEFAULT 'draft',
  expected_date DATE NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_po_user (user_id),
  CONSTRAINT fk_po_user FOREIGN KEY (user_id) REFERENCES eb_vendor_list (id) ON DELETE CASCADE,
  CONSTRAINT fk_po_supplier FOREIGN KEY (supplier_id) REFERENCES eb_suppliers (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Calls / video / chat bookings with the Sky team (operations_advisors)
CREATE TABLE eb_meetings (
  id INT(11) NOT NULL AUTO_INCREMENT,
  user_id INT(11) NOT NULL,
  advisor_id INT(11) NULL,
  mode ENUM('call','video','chat') NOT NULL DEFAULT 'call',
  topic VARCHAR(200) NOT NULL,
  notes TEXT NULL,
  scheduled_at DATETIME NOT NULL,
  status ENUM('requested','confirmed','done','cancelled') NOT NULL DEFAULT 'requested',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_meetings_user (user_id, scheduled_at),
  CONSTRAINT fk_meetings_user FOREIGN KEY (user_id) REFERENCES eb_vendor_list (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Text-only conversation between an entrepreneur and the Sky team
CREATE TABLE eb_messages (
  id INT(11) NOT NULL AUTO_INCREMENT,
  user_id INT(11) NOT NULL,
  sender ENUM('user','team') NOT NULL,
  staff_id INT(11) NULL,
  body TEXT NOT NULL,
  read_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_messages_user (user_id, created_at),
  CONSTRAINT fk_messages_user FOREIGN KEY (user_id) REFERENCES eb_vendor_list (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Learning centre (Engine → Learn, public /learn)
CREATE TABLE tutorials (
  id INT(11) NOT NULL AUTO_INCREMENT,
  slug VARCHAR(120) NOT NULL,
  title VARCHAR(200) NOT NULL,
  summary VARCHAR(400) NULL,
  category VARCHAR(60) NOT NULL DEFAULT 'Getting started',
  level ENUM('beginner','intermediate','advanced') NOT NULL DEFAULT 'beginner',
  duration_min INT(11) NOT NULL DEFAULT 5,
  video_url VARCHAR(255) NULL,
  thumbnail VARCHAR(255) NULL,
  body MEDIUMTEXT NULL,
  sort_order INT(11) NOT NULL DEFAULT 0,
  status TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_tutorials_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- settings.key should be unique so getSetting() is unambiguous
ALTER TABLE settings ADD UNIQUE KEY uq_settings_key (`key`);
