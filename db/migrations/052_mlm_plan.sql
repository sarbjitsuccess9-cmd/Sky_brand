-- The MLM plan rules shown on the member panel and used by the commission engine (src/features/mlm/plan.ts).
-- One active row is used (plan_key 'sky_binary'); staff edit it in Admin → MLM network → Plan rules.
-- Today the engine calculates the BINARY plan (1:1 matching). plan_type unilevel / matrix / hybrid are reserved labels.
CREATE TABLE IF NOT EXISTS mlm_plan_settings (
  plan_key        VARCHAR(40)   NOT NULL PRIMARY KEY,
  label           VARCHAR(80)   NOT NULL,
  plan_type       ENUM('binary','unilevel','matrix','hybrid') NOT NULL DEFAULT 'binary',
  ratio           VARCHAR(10)   NOT NULL DEFAULT '1:1',         -- display; the engine pairs left:right 1:1
  daily_cap       DECIMAL(12,2) NULL,                           -- max matching income per member per day (NULL = unlimited)
  cap_rule        ENUM('carry','flush') NOT NULL DEFAULT 'carry', -- over the cap: keep it for tomorrow (carry) or lose it (flush)
  direct_eligible TINYINT(1)    NOT NULL DEFAULT 1,             -- direct (joining) bonus is paid to sponsors, where a product defines one
  spill_eligible  TINYINT(1)    NOT NULL DEFAULT 1,             -- uplines also earn from members their upline sponsored (spillover)
  placement       ENUM('auto','manual') NOT NULL DEFAULT 'auto', -- auto = outermost free seat; manual = sponsor drags directs into seats
  example_left    DECIMAL(12,2) NOT NULL DEFAULT 800,           -- the example line on the member panel
  example_right   DECIMAL(12,2) NOT NULL DEFAULT 900,
  is_active       TINYINT(1)    NOT NULL DEFAULT 1,
  updated_at      DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
