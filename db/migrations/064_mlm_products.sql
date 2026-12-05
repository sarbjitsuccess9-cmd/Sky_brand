-- Sky MLM: product-based payouts (money legs), share-by-product, personal purchases, services, franchise/inventory, coupons.
-- Additive only. mlm_commission / mlm_direct_bonus keep working (they are the fallback for the new columns). Docs: docs/modules/mlm.md

-- 1) What each MLM product pays. binary = money added to every upline's leg; direct = to the recruiter; spill = to the recruiter for
--    their 3rd+ direct (needs the recruiter's first pair).
ALTER TABLE sky_product_channels
  ADD COLUMN IF NOT EXISTS mlm_binary_value  DECIMAL(10,2) NULL AFTER mlm_direct_bonus,
  ADD COLUMN IF NOT EXISTS mlm_direct_income DECIMAL(10,2) NULL AFTER mlm_binary_value,
  ADD COLUMN IF NOT EXISTS mlm_spill_income  DECIMAL(10,2) NULL AFTER mlm_direct_income;
UPDATE sky_product_channels SET mlm_binary_value  = mlm_commission   WHERE mlm_binary_value  IS NULL AND mlm_commission   IS NOT NULL;
UPDATE sky_product_channels SET mlm_direct_income = mlm_direct_bonus WHERE mlm_direct_income IS NULL AND mlm_direct_bonus IS NOT NULL;

-- 2) Leg state: has the member's first pair (1:2 or 2:1 by money) happened yet?
ALTER TABLE mlm_leg_volume
  ADD COLUMN IF NOT EXISTS first_pair_done TINYINT(1) NOT NULL DEFAULT 0 AFTER matched_total,
  ADD COLUMN IF NOT EXISTS first_pair_at DATETIME NULL AFTER first_pair_done;
UPDATE mlm_leg_volume SET first_pair_done = 1 WHERE matched_total > 0 AND first_pair_done = 0;   -- members matched under the old rule

-- 3) Ledger: spill income is its own kind.
ALTER TABLE mlm_ledger MODIFY kind ENUM('leg_credit','match_payout','direct_bonus','spill_income','withdrawal','withdrawal_refund','adjustment') NOT NULL;

-- 4) Orders: why was it bought, and was it the joining product chosen through a share link?
ALTER TABLE mlm_orders
  ADD COLUMN IF NOT EXISTS purpose ENUM('join','team','personal') NOT NULL DEFAULT 'team' AFTER deliver_to,   -- join = signup product · team = counts · personal = "buy for myself"
  ADD COLUMN IF NOT EXISTS coupon_code VARCHAR(40) NULL AFTER purpose,
  ADD COLUMN IF NOT EXISTS discount DECIMAL(10,2) NOT NULL DEFAULT 0 AFTER coupon_code;
ALTER TABLE mlm_order_runs
  ADD COLUMN IF NOT EXISTS counted TINYINT(1) NOT NULL DEFAULT 1 AFTER member_id,           -- 0 = personal purchase recorded without commission
  ADD COLUMN IF NOT EXISTS pair_total DECIMAL(14,2) NOT NULL DEFAULT 0 AFTER commission_total,
  ADD COLUMN IF NOT EXISTS spill_total DECIMAL(14,2) NOT NULL DEFAULT 0 AFTER direct_bonus_total;   -- spill income this order is WORTH to the recruiter

-- 5) Plan rules for the new model.
ALTER TABLE mlm_plan_settings
  ADD COLUMN IF NOT EXISTS first_pair_ratio VARCHAR(10) NOT NULL DEFAULT '1:2' AFTER ratio,        -- first pair: one leg double the other; then 1:1
  ADD COLUMN IF NOT EXISTS spill_after_directs TINYINT NOT NULL DEFAULT 2 AFTER spill_eligible,   -- spill is paid for the recruiter's directs after this many
  ADD COLUMN IF NOT EXISTS personal_counts TINYINT(1) NOT NULL DEFAULT 0 AFTER placement,         -- 1 = "buy for myself" also creates volume
  ADD COLUMN IF NOT EXISTS leader_coupons TINYINT(1) NOT NULL DEFAULT 1 AFTER personal_counts,
  ADD COLUMN IF NOT EXISTS leader_coupon_max_percent DECIMAL(5,2) NOT NULL DEFAULT 10 AFTER leader_coupons,
  ADD COLUMN IF NOT EXISTS leader_coupon_max_active INT NOT NULL DEFAULT 3 AFTER leader_coupon_max_percent,
  ADD COLUMN IF NOT EXISTS leader_min_team INT NOT NULL DEFAULT 5 AFTER leader_coupon_max_active;  -- team size needed to be a "leader"

-- 6) Services members can work with.
CREATE TABLE IF NOT EXISTS mlm_services (
  id INT AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(80) NOT NULL UNIQUE,
  name VARCHAR(160) NOT NULL,
  tagline VARCHAR(255) NULL,
  description TEXT NULL,
  image VARCHAR(255) NULL,
  category VARCHAR(60) NOT NULL DEFAULT 'Growth',
  price DECIMAL(10,2) NULL,                    -- NULL = quote on request
  unit VARCHAR(40) NULL,                       -- "per site", "per month"…
  sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS mlm_service_requests (
  id INT AUTO_INCREMENT PRIMARY KEY,
  member_id INT NOT NULL,
  service_id INT NOT NULL,
  phone VARCHAR(20) NULL,
  note VARCHAR(500) NULL,
  amount DECIMAL(10,2) NOT NULL DEFAULT 0,
  coupon_code VARCHAR(40) NULL,
  discount DECIMAL(10,2) NOT NULL DEFAULT 0,
  status ENUM('requested','quoted','in_progress','done','cancelled') NOT NULL DEFAULT 'requested',
  payment_status ENUM('none','pending','paid') NOT NULL DEFAULT 'none',
  staff_note VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_member (member_id), KEY idx_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7) Franchise models + inventory packs, and their orders.
CREATE TABLE IF NOT EXISTS mlm_franchise_models (
  id INT AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(80) NOT NULL UNIQUE,
  name VARCHAR(160) NOT NULL,
  tier VARCHAR(40) NOT NULL DEFAULT 'Outlet',
  tagline VARCHAR(255) NULL,
  description TEXT NULL,
  image VARCHAR(255) NULL,
  investment DECIMAL(12,2) NOT NULL DEFAULT 0,
  inventory_value DECIMAL(12,2) NOT NULL DEFAULT 0,   -- stock included in the investment
  territory VARCHAR(160) NULL,
  margin VARCHAR(80) NULL,
  includes TEXT NULL,                                  -- JSON array of strings
  sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS mlm_inventory_packs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(80) NOT NULL UNIQUE,
  name VARCHAR(160) NOT NULL,
  description TEXT NULL,
  image VARCHAR(255) NULL,
  price DECIMAL(12,2) NOT NULL DEFAULT 0,
  mrp DECIMAL(12,2) NOT NULL DEFAULT 0,
  contents TEXT NULL,                                  -- JSON array of strings
  sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS mlm_franchise_orders (
  id INT AUTO_INCREMENT PRIMARY KEY,
  member_id INT NOT NULL,
  kind ENUM('model','inventory') NOT NULL,
  ref_id INT NOT NULL,                                 -- mlm_franchise_models.id or mlm_inventory_packs.id
  title VARCHAR(200) NOT NULL,
  qty INT NOT NULL DEFAULT 1,
  amount DECIMAL(12,2) NOT NULL DEFAULT 0,             -- after discount
  coupon_code VARCHAR(40) NULL,
  discount DECIMAL(12,2) NOT NULL DEFAULT 0,
  phone VARCHAR(20) NULL,
  address VARCHAR(500) NULL,
  city VARCHAR(80) NULL,
  state VARCHAR(60) NULL,
  status ENUM('requested','approved','shipped','active','cancelled') NOT NULL DEFAULT 'requested',
  payment_status ENUM('pending','paid') NOT NULL DEFAULT 'pending',
  staff_note VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_member (member_id), KEY idx_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8) Coupons on MLM transactions. Admin coupons work for everyone; leader coupons only for the leader's own team (team_only).
CREATE TABLE IF NOT EXISTS mlm_coupons (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(40) NOT NULL UNIQUE,
  type ENUM('percent','flat') NOT NULL DEFAULT 'percent',
  value DECIMAL(10,2) NOT NULL,
  max_discount DECIMAL(10,2) NULL,                     -- cap for percent coupons
  min_order DECIMAL(10,2) NOT NULL DEFAULT 0,
  valid_from DATE NULL,
  valid_to DATE NULL,
  usage_limit INT NULL,                                -- total uses (NULL = unlimited)
  per_member_limit INT NOT NULL DEFAULT 1,
  used_count INT NOT NULL DEFAULT 0,
  applies_to SET('products','services','franchise') NOT NULL DEFAULT 'products,services,franchise',
  issued_by ENUM('admin','leader') NOT NULL DEFAULT 'admin',
  issuer_member_id INT NULL,                           -- leader's m_vendor_list.id
  team_only TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  note VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_issuer (issuer_member_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS mlm_coupon_uses (
  id INT AUTO_INCREMENT PRIMARY KEY,
  coupon_id INT NOT NULL,
  member_id INT NOT NULL,
  ref VARCHAR(40) NOT NULL,                            -- order:<id> | service:<id> | franchise:<id>
  discount DECIMAL(10,2) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_use (coupon_id, ref),
  KEY idx_member (coupon_id, member_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
