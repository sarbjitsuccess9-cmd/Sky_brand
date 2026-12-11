-- Admin core (RB): audit trail and the feature-switch registry. Additive and idempotent.

CREATE TABLE IF NOT EXISTS sky_audit_log (
  id           BIGINT AUTO_INCREMENT PRIMARY KEY,
  staff_id     INT          NULL,
  staff_name   VARCHAR(160) NULL,
  staff_email  VARCHAR(190) NULL,
  role_name    VARCHAR(80)  NULL,
  action       VARCHAR(80)  NOT NULL,       -- dotted verb, e.g. plan.change, staff.suspend, flag.toggle
  module       VARCHAR(40)  NULL,           -- an ADMIN_MODULES key
  target_type  VARCHAR(40)  NULL,           -- entrepreneur, order, product, staff, setting …
  target_id    VARCHAR(64)  NULL,
  detail       VARCHAR(500) NULL,
  before_json  MEDIUMTEXT   NULL,
  after_json   MEDIUMTEXT   NULL,
  ip           VARCHAR(45)  NULL,
  user_agent   VARCHAR(255) NULL,
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_audit_staff (staff_id, created_at),
  KEY idx_audit_module (module, created_at),
  KEY idx_audit_target (target_type, target_id),
  KEY idx_audit_action (action),
  KEY idx_audit_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Feature switches: read anywhere on the server with `await flag("key")` (src/features/admin/flags.ts).
CREATE TABLE IF NOT EXISTS sky_feature_flags (
  flag_key     VARCHAR(60)  NOT NULL PRIMARY KEY,
  label        VARCHAR(120) NOT NULL,
  description  VARCHAR(500) NULL,
  enabled      TINYINT(1)   NOT NULL DEFAULT 0,
  scope        VARCHAR(30)  NOT NULL DEFAULT 'global',   -- global | customer | engine | seller | network | admin  (who the switch affects)
  is_system    TINYINT(1)   NOT NULL DEFAULT 0,          -- seeded switches cannot be deleted
  updated_by   INT          NULL,
  updated_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_flags_scope (scope)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
