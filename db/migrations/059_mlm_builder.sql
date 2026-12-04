-- MLM Business Builder: an entrepreneur (brand, eb_vendor_list) designs, pays for and runs THEIR OWN network-marketing
-- programme on Sky. Everything is prefixed mlmbiz_ and keyed by program_id; brand = programs.eb_vendor_id.
-- Idempotent (CREATE TABLE IF NOT EXISTS). Legacy tables are never touched. See docs/modules/mlmbiz.md.

-- Reference data: ready-made plan gallery (rows seeded by db/seeds/079_mlm_plan_templates.sql, staff-editable later).
CREATE TABLE IF NOT EXISTS mlmbiz_plan_templates (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(60) NOT NULL,
  name VARCHAR(120) NOT NULL,
  family VARCHAR(30) NOT NULL,                 -- binary | unilevel | matrix | rank | hybrid | other
  goal VARCHAR(20) NOT NULL DEFAULT 'both',    -- recruit | retail | both
  summary VARCHAR(400) NOT NULL,
  plan_json LONGTEXT NOT NULL,                 -- { components:[{id,type,params}], ranks:[], rules:{} }
  sort_order INT NOT NULL DEFAULT 100,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One programme per brand (a brand may have several over time). plan_json is the live rule book.
CREATE TABLE IF NOT EXISTS mlmbiz_programs (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  eb_vendor_id INT NOT NULL,                   -- the brand (eb_vendor_list.id)
  slug VARCHAR(80) NOT NULL,                   -- member site /m/<slug>
  name VARCHAR(160) NOT NULL,
  tagline VARCHAR(255) NULL,
  goal VARCHAR(20) NOT NULL DEFAULT 'both',    -- recruit | retail | both
  status ENUM('draft','awaiting_payment','pending_review','live','paused','closed') NOT NULL DEFAULT 'draft',
  builder_step TINYINT NOT NULL DEFAULT 1,
  template_slug VARCHAR(60) NULL,
  plan_json LONGTEXT NULL,                     -- { components, ranks, rules }
  member_capacity INT NOT NULL DEFAULT 250,
  pv_ratio DECIMAL(8,4) NOT NULL DEFAULT 1.0000, -- PV credited per rupee of sale
  min_withdraw DECIMAL(10,2) NOT NULL DEFAULT 500.00,
  features VARCHAR(255) NULL,                  -- comma list: auto_cycle,priority_support,launch_call
  compliance_ack TINYINT(1) NOT NULL DEFAULT 0,
  compliance_ack_at DATETIME NULL,
  cycle_key VARCHAR(16) NULL,                  -- period currently open (e.g. 2026-12)
  cycle_started_at DATETIME NULL,              -- ledger rows after this belong to the open cycle (cycle caps)
  live_at DATETIME NULL,
  staff_note VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_slug (slug),
  KEY idx_brand (eb_vendor_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Products members can buy: the brand's own (product_list.eb_vendor_id) or B2B stock from Sky sellers (channel 'b2b', with MOQ).
CREATE TABLE IF NOT EXISTS mlmbiz_products (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  program_id INT NOT NULL,
  product_id INT NOT NULL,                     -- product_list.id
  source ENUM('own','b2b') NOT NULL DEFAULT 'own',
  sell_price DECIMAL(12,2) NOT NULL,           -- what members pay the brand
  pv DECIMAL(12,2) NOT NULL DEFAULT 0,         -- volume the plan counts for one unit
  moq INT NOT NULL DEFAULT 1,
  is_joining_pack TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT NOT NULL DEFAULT 100,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_prog_prod (program_id, product_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- People in the programme. The brand itself is the root row (is_root = 1, never paid: its share is the company's).
-- parent_id = placement parent (NULL while waiting to be placed); sponsor_id = who recruited (referral code owner).
CREATE TABLE IF NOT EXISTS mlmbiz_members (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  program_id INT NOT NULL,
  code VARCHAR(16) NOT NULL,                   -- referral code (unique per programme)
  is_root TINYINT(1) NOT NULL DEFAULT 0,
  name VARCHAR(160) NOT NULL,
  email VARCHAR(190) NOT NULL,
  mobile VARCHAR(20) NULL,
  password_hash VARCHAR(255) NULL,
  state VARCHAR(80) NULL,
  city VARCHAR(80) NULL,
  sponsor_id INT NULL,
  parent_id INT NULL,
  side ENUM('L','M','R') NULL,                 -- slot under the parent (binary/trinary); NULL for tree/matrix/line plans
  preferred_side ENUM('L','M','R') NULL,
  seq INT NOT NULL DEFAULT 0,                  -- join order inside the programme (monoline / board / first-order rules)
  status ENUM('waiting','active','suspended') NOT NULL DEFAULT 'waiting', -- waiting = joined, not yet placed in the tree
  rank_no TINYINT NOT NULL DEFAULT 0,          -- rank held from the last closed cycle (0 = Member)
  pv_cycle DECIMAL(14,2) NOT NULL DEFAULT 0,   -- personal PV in the open cycle (resets at cycle close)
  pv_total DECIMAL(14,2) NOT NULL DEFAULT 0,   -- lifetime personal PV
  reentries INT NOT NULL DEFAULT 0,
  bank_snapshot VARCHAR(500) NULL,
  first_order_at DATETIME NULL,
  last_order_at DATETIME NULL,
  joined_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  placed_at DATETIME NULL,
  UNIQUE KEY uq_prog_email (program_id, email),
  UNIQUE KEY uq_prog_code (program_id, code),
  UNIQUE KEY uq_slot (program_id, parent_id, side),
  KEY idx_sponsor (sponsor_id),
  KEY idx_parent (parent_id),
  KEY idx_prog_seq (program_id, seq)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Placement ancestry (every ancestor of every member, with the leg of the ancestor the member sits in).
CREATE TABLE IF NOT EXISTS mlmbiz_closure (
  ancestor_id INT NOT NULL,
  descendant_id INT NOT NULL,
  depth INT NOT NULL,
  leg ENUM('L','M','R') NULL,
  PRIMARY KEY (ancestor_id, descendant_id),
  KEY idx_descendant (descendant_id, depth),
  KEY idx_ancestor_leg (ancestor_id, leg)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Per-member engine state: volume that came in on each leg (totals) and what is still waiting to be paired (carry).
CREATE TABLE IF NOT EXISTS mlmbiz_volume (
  member_id INT NOT NULL PRIMARY KEY,
  program_id INT NOT NULL,
  left_total DECIMAL(14,2) NOT NULL DEFAULT 0,
  right_total DECIMAL(14,2) NOT NULL DEFAULT 0,
  mid_total DECIMAL(14,2) NOT NULL DEFAULT 0,
  left_carry DECIMAL(14,2) NOT NULL DEFAULT 0,
  right_carry DECIMAL(14,2) NOT NULL DEFAULT 0,
  mid_carry DECIMAL(14,2) NOT NULL DEFAULT 0,
  opened TINYINT(1) NOT NULL DEFAULT 0,        -- opening pair (e.g. 1:2) already paid
  matched_total DECIMAL(14,2) NOT NULL DEFAULT 0,
  flushed_total DECIMAL(14,2) NOT NULL DEFAULT 0,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_program (program_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Money trail. One row per credit/debit; idem_key (UNIQUE) makes every commission and cycle run safe to repeat.
CREATE TABLE IF NOT EXISTS mlmbiz_ledger (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  program_id INT NOT NULL,
  member_id INT NOT NULL,
  kind VARCHAR(30) NOT NULL,                   -- component type (binary, unilevel, pool...) | flush | withdrawal | withdrawal_refund | wallet_spend | adjustment
  component VARCHAR(40) NULL,                  -- plan component id
  amount DECIMAL(14,2) NOT NULL DEFAULT 0,     -- rupees (negative for debits)
  volume DECIMAL(14,2) NULL,                   -- PV the amount was earned on (flush rows: volume discarded)
  order_id INT NULL,
  source_member_id INT NULL,
  idem_key VARCHAR(190) NOT NULL,
  note VARCHAR(255) NULL,
  created_by INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_idem (program_id, idem_key),
  KEY idx_member (member_id, created_at),
  KEY idx_program_time (program_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS mlmbiz_wallets (
  member_id INT NOT NULL PRIMARY KEY,
  program_id INT NOT NULL,
  balance DECIMAL(14,2) NOT NULL DEFAULT 0,
  total_earned DECIMAL(14,2) NOT NULL DEFAULT 0,
  withdrawn DECIMAL(14,2) NOT NULL DEFAULT 0,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_program (program_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS mlmbiz_withdrawals (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  program_id INT NOT NULL,
  member_id INT NOT NULL,
  amount DECIMAL(14,2) NOT NULL,
  status ENUM('pending','approved','paid','rejected') NOT NULL DEFAULT 'pending',
  bank_snapshot VARCHAR(500) NULL,
  reference VARCHAR(120) NULL,
  note VARCHAR(255) NULL,
  requested_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  processed_at DATETIME NULL,
  KEY idx_program_status (program_id, status),
  KEY idx_member (member_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Member orders live here (not in order_list): they are the BRAND's orders only. commission_run_at marks "plan already applied".
CREATE TABLE IF NOT EXISTS mlmbiz_orders (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  program_id INT NOT NULL,
  member_id INT NOT NULL,
  code VARCHAR(24) NOT NULL,
  items LONGTEXT NOT NULL,                     -- [{productId,name,qty,price,pv,source}]
  amount DECIMAL(14,2) NOT NULL,
  pv DECIMAL(14,2) NOT NULL DEFAULT 0,
  is_repurchase TINYINT(1) NOT NULL DEFAULT 0,
  payment_method ENUM('cod','wallet') NOT NULL DEFAULT 'cod',
  payment_status ENUM('pending','paid','cancelled') NOT NULL DEFAULT 'pending',
  status ENUM('new','packed','shipped','delivered','cancelled') NOT NULL DEFAULT 'new',
  ship_to VARCHAR(500) NULL,
  commission_total DECIMAL(14,2) NOT NULL DEFAULT 0,
  commission_run_at DATETIME NULL,
  note VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  paid_at DATETIME NULL,
  UNIQUE KEY uq_code (code),
  KEY idx_program (program_id, created_at),
  KEY idx_member (member_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- What the brand owes Sky for the plan: itemised by resources used. payment_id = sky_payments.id.
CREATE TABLE IF NOT EXISTS mlmbiz_bills (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  program_id INT NOT NULL,
  eb_vendor_id INT NOT NULL,
  tier ENUM('normal','powerful','custom') NOT NULL DEFAULT 'normal',
  line_items LONGTEXT NOT NULL,                  -- [{label,detail,amount}]
  raw_total DECIMAL(12,2) NOT NULL,            -- sum of the lines before the plan-band adjustment
  subtotal DECIMAL(12,2) NOT NULL,             -- what is charged before GST
  gst_percent DECIMAL(5,2) NOT NULL DEFAULT 18,
  gst DECIMAL(12,2) NOT NULL,
  total DECIMAL(12,2) NOT NULL,
  status ENUM('quote','paid','waived','cancelled') NOT NULL DEFAULT 'quote',
  payment_id INT NULL,
  paid_at DATETIME NULL,
  staff_note VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_program (program_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One row per closed cycle (UNIQUE = a cycle can only be closed once).
CREATE TABLE IF NOT EXISTS mlmbiz_cycles (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  program_id INT NOT NULL,
  cycle_key VARCHAR(16) NOT NULL,
  total_pv DECIMAL(14,2) NOT NULL DEFAULT 0,
  paid_total DECIMAL(14,2) NOT NULL DEFAULT 0,
  flushed_pv DECIMAL(14,2) NOT NULL DEFAULT 0,
  closed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_cycle (program_id, cycle_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
