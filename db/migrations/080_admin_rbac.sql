-- Admin core (RB): staff profiles on top of legacy `users`, roles, per-module permissions, per-staff overrides, login history.
-- Legacy `users` is never altered. Additive and idempotent.

CREATE TABLE IF NOT EXISTS sky_admin_roles (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  role_key      VARCHAR(40)  NOT NULL,
  name          VARCHAR(80)  NOT NULL,
  description   VARCHAR(255) NULL,
  is_system     TINYINT(1)   NOT NULL DEFAULT 0,   -- seeded roles cannot be deleted/renamed
  is_all        TINYINT(1)   NOT NULL DEFAULT 0,   -- 1 = every module, every action, including modules added later (Owner, Super admin)
  created_by    INT          NULL,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_admin_role_key (role_key),
  UNIQUE KEY uq_admin_role_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_admin_role_perms (
  role_id     INT         NOT NULL,
  module      VARCHAR(40) NOT NULL,
  can_view    TINYINT(1)  NOT NULL DEFAULT 0,
  can_edit    TINYINT(1)  NOT NULL DEFAULT 0,
  can_delete  TINYINT(1)  NOT NULL DEFAULT 0,
  can_export  TINYINT(1)  NOT NULL DEFAULT 0,
  PRIMARY KEY (role_id, module),
  KEY idx_role_perms_module (module)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One row per staff member (users.id where user_type = 'admin').
CREATE TABLE IF NOT EXISTS sky_staff_profiles (
  user_id            INT          NOT NULL PRIMARY KEY,
  role_id            INT          NULL,
  mobile             VARCHAR(20)  NULL,
  job_title          VARCHAR(80)  NULL,
  is_owner           TINYINT(1)   NOT NULL DEFAULT 0,   -- owners cannot be edited, suspended or deleted by non-owners
  status             ENUM('active','suspended','invited') NOT NULL DEFAULT 'active',
  suspended_reason   VARCHAR(255) NULL,
  suspended_at       DATETIME     NULL,
  must_reset         TINYINT(1)   NOT NULL DEFAULT 0,   -- forced to choose a new password at next sign-in
  invite_hash        CHAR(64)     NULL,                 -- sha256 of the invite token (the token itself is never stored)
  invite_expires_at  DATETIME     NULL,
  invited_by         INT          NULL,
  created_by         INT          NULL,
  notes              VARCHAR(500) NULL,
  prefs              TEXT         NULL,                 -- JSON: hidden dashboard widgets, nav state …
  last_login_at      DATETIME     NULL,
  last_login_ip      VARCHAR(45)  NULL,
  password_changed_at DATETIME    NULL,
  created_at         DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at         DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_staff_role (role_id),
  KEY idx_staff_status (status),
  KEY idx_staff_invite (invite_hash)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Per-person exceptions on top of the role. NULL = inherit from the role, 1 = grant, 0 = deny.
CREATE TABLE IF NOT EXISTS sky_staff_overrides (
  user_id     INT         NOT NULL,
  module      VARCHAR(40) NOT NULL,
  can_view    TINYINT(1)  NULL,
  can_edit    TINYINT(1)  NULL,
  can_delete  TINYINT(1)  NULL,
  can_export  TINYINT(1)  NULL,
  updated_by  INT         NULL,
  updated_at  DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, module)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Every staff sign-in attempt (success or not).
CREATE TABLE IF NOT EXISTS sky_staff_logins (
  id          BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id     INT          NULL,
  login       VARCHAR(190) NOT NULL,
  success     TINYINT(1)   NOT NULL DEFAULT 0,
  reason      VARCHAR(60)  NULL,     -- ok | bad_password | unknown_user | suspended | invite_pending | inactive | logout
  ip          VARCHAR(45)  NULL,
  user_agent  VARCHAR(255) NULL,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_staff_logins_user (user_id, created_at),
  KEY idx_staff_logins_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
