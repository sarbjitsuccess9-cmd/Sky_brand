-- MLM Business Builder v2: offers (joining packs / subscriptions / products with their own PV + payout overrides),
-- per-member stats kept incrementally so one event only touches that member's ancestors (50,000 members per plan),
-- matched-cycle counter for ranks, autoship, activation. Only mlmbiz_* tables are touched. Idempotent (MariaDB IF NOT EXISTS).

CREATE TABLE IF NOT EXISTS mlmbiz_offers (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  program_id INT NOT NULL,
  code VARCHAR(40) NOT NULL,                    -- id used inside plan_json (offers[].id)
  kind ENUM('joining_pack','subscription','product','free_join') NOT NULL DEFAULT 'joining_pack',
  name VARCHAR(160) NOT NULL,
  price DECIMAL(12,2) NOT NULL DEFAULT 0,
  pv DECIMAL(12,2) NOT NULL DEFAULT 0,          -- volume the plan counts for one purchase
  cycle ENUM('monthly','quarterly','yearly') NULL, -- subscriptions: renewal period
  min_amount DECIMAL(12,2) NULL,
  product_id INT NULL,                          -- optional product_list.id the offer sells
  payouts_json LONGTEXT NULL,                   -- { pairPayout, spillPayout, directBonus, repurchasePct, levelPcts }
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT NOT NULL DEFAULT 100,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_prog_code (program_id, code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE mlmbiz_members
  ADD COLUMN IF NOT EXISTS offer_id VARCHAR(40) NULL,            -- offers.code of the pack the member joined with
  ADD COLUMN IF NOT EXISTS activated TINYINT(1) NOT NULL DEFAULT 0, -- first order met the minimum joining amount
  ADD COLUMN IF NOT EXISTS gpv_cycle DECIMAL(14,2) NOT NULL DEFAULT 0, -- group PV (self + sponsor downline) this cycle
  ADD COLUMN IF NOT EXISTS directs INT NOT NULL DEFAULT 0,       -- people recruited and placed
  ADD COLUMN IF NOT EXISTS directs_l INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS directs_m INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS directs_r INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS direct_idx INT NOT NULL DEFAULT 0,    -- 1-based order among the sponsor's directs (pass-up)
  ADD COLUMN IF NOT EXISTS child_count TINYINT NOT NULL DEFAULT 0, -- placement children (free-slot search)
  ADD COLUMN IF NOT EXISTS legs_l INT NOT NULL DEFAULT 0,       -- placement descendants per leg (team size, spill start rule)
  ADD COLUMN IF NOT EXISTS legs_m INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS legs_r INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS active_months INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS autoship_until DATETIME NULL;

ALTER TABLE mlmbiz_volume ADD COLUMN IF NOT EXISTS cycles_total INT NOT NULL DEFAULT 0; -- matched binary cycles (rank input)
ALTER TABLE mlmbiz_programs ADD COLUMN IF NOT EXISTS intake_json LONGTEXT NULL;         -- the wizard's answers (Intake)
ALTER TABLE mlmbiz_orders ADD COLUMN IF NOT EXISTS offer_code VARCHAR(40) NULL, ADD COLUMN IF NOT EXISTS kind ENUM('join','renewal','product') NOT NULL DEFAULT 'product';

-- Free-slot search (sponsor's subtree, shallowest first) and sponsor-line walks.
ALTER TABLE mlmbiz_closure ADD INDEX IF NOT EXISTS idx_anc_depth (ancestor_id, depth, descendant_id);
ALTER TABLE mlmbiz_members ADD INDEX IF NOT EXISTS idx_slots (program_id, child_count, seq);
