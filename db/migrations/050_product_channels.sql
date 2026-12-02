-- Where a product is sold (shared by Shop, Seller Hub, Engine and the MLM network).
--   retail       → retail marketplace only (not in the MLM shop)
--   b2b          → B2B / bulk (has an MOQ) + MLM repurchase (bought in MOQ quantities)
--   mlm_special  → MLM kits, combos, single products or services: everywhere EXCEPT B2B; no MOQ;
--                  commission is mandatory, direct (joining) bonus optional. Listed by Sky Brand or B2B sellers.
-- Products without a row here: b2b when tags contain wholesale/b2b/private label, otherwise retail
-- (see src/features/catalog/channels.ts → CHANNEL_SQL).
CREATE TABLE IF NOT EXISTS sky_product_channels (
  product_id       INT           NOT NULL PRIMARY KEY,           -- product_list.id
  channel          ENUM('retail','b2b','mlm_special') NOT NULL DEFAULT 'retail',
  moq              INT           NULL,                           -- b2b: minimum order quantity
  mlm_commission   DECIMAL(10,2) NULL,                           -- mlm_special: binary (1:1 matching) commission credited to the buyer's uplines' legs
  mlm_direct_bonus DECIMAL(10,2) NULL,                           -- mlm_special: optional bonus to the buyer's sponsor
  mlm_kind         ENUM('single','combo','kit','service') NULL,
  is_joining_pack  TINYINT(1)    NOT NULL DEFAULT 0,             -- can be bought to join the network (creates the ID)
  listed_by_role   VARCHAR(20)   NOT NULL DEFAULT 'admin',       -- admin | vendor | entrepreneur
  listed_by_id     INT           NULL,
  approved         TINYINT(1)    NOT NULL DEFAULT 1,             -- seller-listed MLM products wait for staff approval
  updated_at       DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_channel (channel, approved)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
