-- Seller Hub (/seller) core tables for B2B vendors (vendor_list) and retail sellers (b_vendor_list).
-- A seller is identified by (seller_role, seller_id): role 'vendor' → vendor_list.id, 'retailer' → b_vendor_list.id.
-- Re-runnable: only creates new tables / adds new columns.

-- Retail sellers own products through this new column (B2B vendors keep using the legacy product_list.vendor_id).
ALTER TABLE product_list ADD COLUMN IF NOT EXISTS b_vendor_id INT NULL;
ALTER TABLE product_list ADD INDEX IF NOT EXISTS idx_product_b_vendor (b_vendor_id);
ALTER TABLE product_list ADD INDEX IF NOT EXISTS idx_product_vendor (vendor_id);

-- Store-level settings the legacy tables don't have.
CREATE TABLE IF NOT EXISTS seller_profiles (
  seller_role VARCHAR(20) NOT NULL,
  seller_id INT NOT NULL,
  store_tagline VARCHAR(200) NULL,
  logo VARCHAR(255) NULL,
  banner VARCHAR(255) NULL,
  default_courier_charge DECIMAL(10,2) NOT NULL DEFAULT 60.00,
  free_shipping_over DECIMAL(10,2) NULL DEFAULT 999.00,
  default_eta_days TINYINT NOT NULL DEFAULT 5,
  low_stock_threshold INT NOT NULL DEFAULT 10,
  return_window_days INT NOT NULL DEFAULT 7,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (seller_role, seller_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Notification feed shown in the bell + scrolling bar. Other Seller Hub modules insert rows here.
CREATE TABLE IF NOT EXISTS seller_notifications (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  seller_role VARCHAR(20) NOT NULL,
  seller_id INT NOT NULL,
  kind VARCHAR(30) NOT NULL DEFAULT 'info',
  title VARCHAR(200) NOT NULL,
  body TEXT NULL,
  link VARCHAR(255) NULL,
  read_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_seller_notif (seller_role, seller_id, read_at, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Courier charges. product_id NULL = applies to all the seller's products; city/state NULL = default rate.
-- Most specific wins: product+city → product default → store+city → store default (seller_profiles).
CREATE TABLE IF NOT EXISTS seller_shipping_rates (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  seller_role VARCHAR(20) NOT NULL,
  seller_id INT NOT NULL,
  product_id INT NULL,
  state VARCHAR(60) NULL,
  city VARCHAR(80) NULL,
  charge DECIMAL(10,2) NOT NULL DEFAULT 0,
  free_over DECIMAL(10,2) NULL,
  eta_days TINYINT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_ship_seller (seller_role, seller_id, product_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Where a product can be seen/ordered. No rows for a product = visible everywhere.
-- product_id NULL = store-wide default regions.
CREATE TABLE IF NOT EXISTS seller_product_regions (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  seller_role VARCHAR(20) NOT NULL,
  seller_id INT NOT NULL,
  product_id INT NULL,
  state VARCHAR(60) NOT NULL,
  city VARCHAR(80) NOT NULL DEFAULT '',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_region (seller_role, seller_id, product_id, state, city),
  KEY idx_region_product (product_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Returns / refunds for the seller's items.
CREATE TABLE IF NOT EXISTS seller_returns (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  seller_role VARCHAR(20) NOT NULL,
  seller_id INT NOT NULL,
  order_id INT NOT NULL,
  order_item_id INT NULL,
  product_id INT NULL,
  product_name VARCHAR(255) NULL,
  customer_name VARCHAR(150) NULL,
  customer_email VARCHAR(150) NULL,
  quantity INT NOT NULL DEFAULT 1,
  reason VARCHAR(60) NOT NULL,
  details TEXT NULL,
  refund_amount DECIMAL(10,2) NOT NULL DEFAULT 0,
  status ENUM('requested','approved','picked_up','refunded','rejected') NOT NULL DEFAULT 'requested',
  seller_note TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_returns_seller (seller_role, seller_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Seller's public reply to a product review (product_reviews is legacy, so replies live here).
CREATE TABLE IF NOT EXISTS seller_review_replies (
  review_id INT NOT NULL PRIMARY KEY,
  seller_role VARCHAR(20) NOT NULL,
  seller_id INT NOT NULL,
  reply TEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_reply_seller (seller_role, seller_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
