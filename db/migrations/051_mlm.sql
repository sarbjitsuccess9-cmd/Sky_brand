-- Sky MLM network: binary tree + 1:1 matching commissions (new app). The PHP distributor/ counters in m_vendor_list
-- (left_id, right_id, total_left_count, available_balance …) are left untouched; everything here is new tables.
-- Member = m_vendor_list.id. Docs: docs/modules/mlm.md

-- One row per placed member. Binary: each node has at most one L and one R child (uq_slot).
CREATE TABLE IF NOT EXISTS mlm_nodes (
  member_id             INT          NOT NULL PRIMARY KEY,          -- m_vendor_list.id
  sponsor_member_id     INT          NULL,                          -- who referred them (gets direct bonus)
  parent_member_id      INT          NULL,                          -- where they sit in the tree (NULL = root)
  position              ENUM('L','R') NULL,                         -- side under the parent (NULL = root)
  depth                 INT          NOT NULL DEFAULT 0,            -- levels below the root
  state                 VARCHAR(60)  NULL,                          -- for the "states covered" map
  city                  VARCHAR(80)  NULL,
  joined_via_product_id INT          NULL,                          -- joining pack / product (product_list.id)
  status                ENUM('active','inactive','blocked') NOT NULL DEFAULT 'active',
  joined_at             DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_slot (parent_member_id, position),
  KEY idx_sponsor (sponsor_member_id),
  KEY idx_state (state)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Closure table: every (ancestor, descendant) pair incl. self (depth 0). leg = which side of the ancestor the
-- descendant is on. "Whole left team of X" = WHERE ancestor_id = X AND leg = 'L'.
CREATE TABLE IF NOT EXISTS mlm_closure (
  ancestor_id   INT NOT NULL,
  descendant_id INT NOT NULL,
  depth         INT NOT NULL,
  leg           ENUM('L','R') NULL,                                 -- NULL only for the self row
  PRIMARY KEY (ancestor_id, descendant_id),
  KEY idx_descendant (descendant_id, depth),
  KEY idx_ancestor_leg (ancestor_id, leg)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Running leg volumes per member. *_total = everything ever credited; *_carry = not matched yet.
CREATE TABLE IF NOT EXISTS mlm_leg_volume (
  member_id     INT           NOT NULL PRIMARY KEY,
  left_total    DECIMAL(14,2) NOT NULL DEFAULT 0,
  right_total   DECIMAL(14,2) NOT NULL DEFAULT 0,
  left_carry    DECIMAL(14,2) NOT NULL DEFAULT 0,
  right_carry   DECIMAL(14,2) NOT NULL DEFAULT 0,
  matched_total DECIMAL(14,2) NOT NULL DEFAULT 0,
  updated_at    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Wallet = money the member can withdraw.
CREATE TABLE IF NOT EXISTS mlm_wallets (
  member_id    INT           NOT NULL PRIMARY KEY,
  balance      DECIMAL(14,2) NOT NULL DEFAULT 0,                    -- available now
  total_earned DECIMAL(14,2) NOT NULL DEFAULT 0,                    -- matching + direct bonus + adjustments (+)
  withdrawn    DECIMAL(14,2) NOT NULL DEFAULT 0,                    -- paid out
  updated_at   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Every money movement. leg_credit changes leg volume only; match_payout / direct_bonus / adjustment / withdrawal
-- change the wallet (withdrawal and negative adjustments are stored as negative amounts).
CREATE TABLE IF NOT EXISTS mlm_ledger (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  member_id        INT           NOT NULL,
  kind             ENUM('leg_credit','match_payout','direct_bonus','withdrawal','withdrawal_refund','adjustment') NOT NULL,
  leg              ENUM('L','R') NULL,
  amount           DECIMAL(14,2) NOT NULL,
  source_order_id  INT           NULL,                              -- order_list.id that caused it
  source_member_id INT           NULL,                              -- buyer / joiner
  note             VARCHAR(255)  NULL,
  created_by       INT           NULL,                              -- users.id for staff adjustments
  created_at       DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_idempotent (kind, member_id, source_order_id, leg),
  KEY idx_member (member_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- An order is commissioned once (the row is written in the same transaction as the credits).
CREATE TABLE IF NOT EXISTS mlm_order_runs (
  order_id           INT           NOT NULL PRIMARY KEY,
  member_id          INT           NOT NULL,
  commission_total   DECIMAL(14,2) NOT NULL DEFAULT 0,
  direct_bonus_total DECIMAL(14,2) NOT NULL DEFAULT 0,
  ancestors_credited INT           NOT NULL DEFAULT 0,
  processed_at       DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- MLM shop orders (the order itself is a normal order_list row: user_type 'network', source 'sky_mlm').
CREATE TABLE IF NOT EXISTS mlm_orders (
  order_id         INT           NOT NULL PRIMARY KEY,              -- order_list.id
  member_id        INT           NOT NULL,
  kind             ENUM('mlm','repurchase') NOT NULL DEFAULT 'mlm', -- mlm_special products | B2B products in MOQ
  deliver_to       ENUM('self','other') NOT NULL DEFAULT 'self',
  commission_total DECIMAL(14,2) NOT NULL DEFAULT 0,                -- expected, from sky_product_channels at order time
  created_at       DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_member (member_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS mlm_withdrawals (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  member_id     INT           NOT NULL,
  amount        DECIMAL(14,2) NOT NULL,
  status        ENUM('requested','approved','paid','rejected') NOT NULL DEFAULT 'requested',
  bank_snapshot TEXT          NULL,                                 -- JSON: holder, bank, account (masked), ifsc, upi at request time
  reference     VARCHAR(100)  NULL,                                 -- UTR / transaction id when paid
  note          VARCHAR(255)  NULL,
  processed_by  INT           NULL,                                 -- users.id
  requested_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  processed_at  DATETIME      NULL,
  KEY idx_status (status, requested_at),
  KEY idx_member (member_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Progress of service items bought in the MLM shop (and anything that isn't a parcel).
CREATE TABLE IF NOT EXISTS mlm_service_tracking (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  order_id      INT          NOT NULL,
  order_item_id INT          NULL,
  item_name     VARCHAR(255) NOT NULL,
  step          VARCHAR(160) NOT NULL,
  status        ENUM('pending','in_progress','done','cancelled') NOT NULL DEFAULT 'pending',
  note          VARCHAR(255) NULL,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_order (order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
