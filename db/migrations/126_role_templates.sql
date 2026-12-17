-- Round 8 / H: no-code roles. Role TEMPLATES (data, not code), extra role settings (landing page, scope, panel), custom PANELS (module picks),
-- custom LOGIN TYPES (a branded sign-in door per kind of staff), per-person SCOPES (office / city / team) and TEAMS.
-- Roles themselves stay in sky_admin_roles + sky_admin_role_perms (RBAC, migration 080). Additive + idempotent. Docs: docs/modules/opportunities.md

-- perms = JSON {"module":"view,edit,delete,export", …}; panel_modules = JSON ["module", …] (nav shown to people on this template).
CREATE TABLE IF NOT EXISTS sky_role_templates (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  tpl_key       VARCHAR(40) NOT NULL,
  name          VARCHAR(80) NOT NULL,
  description   VARCHAR(300) DEFAULT NULL,
  icon          VARCHAR(30) NOT NULL DEFAULT 'users',
  perms         TEXT NOT NULL,
  landing_route VARCHAR(120) DEFAULT '/admin/desk',
  scope_kind    ENUM('none','office','city','team') NOT NULL DEFAULT 'none',
  panel_modules TEXT DEFAULT NULL,
  is_system     TINYINT(1) NOT NULL DEFAULT 1,
  sort_order    SMALLINT NOT NULL DEFAULT 100,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_tpl_key (tpl_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_panels (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  panel_key   VARCHAR(40) NOT NULL,
  label       VARCHAR(80) NOT NULL,
  description VARCHAR(300) DEFAULT NULL,
  modules     TEXT NOT NULL,
  home_route  VARCHAR(120) DEFAULT NULL,
  is_active   TINYINT(1) NOT NULL DEFAULT 1,
  created_by  INT DEFAULT NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_panel_key (panel_key),
  UNIQUE KEY uq_panel_label (label)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_role_meta (
  role_id       INT NOT NULL PRIMARY KEY,
  template_id   INT DEFAULT NULL,
  landing_route VARCHAR(120) DEFAULT NULL,
  scope_kind    ENUM('none','office','city','team') NOT NULL DEFAULT 'none',
  panel_id      INT DEFAULT NULL,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_login_types (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  slug          VARCHAR(40) NOT NULL,
  label         VARCHAR(80) NOT NULL,
  tagline       VARCHAR(200) DEFAULT NULL,
  landing_route VARCHAR(120) NOT NULL DEFAULT '/admin',
  panel_id      INT DEFAULT NULL,
  is_active     TINYINT(1) NOT NULL DEFAULT 1,
  created_by    INT DEFAULT NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_login_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_login_type_roles (
  login_type_id INT NOT NULL,
  role_id       INT NOT NULL,
  PRIMARY KEY (login_type_id, role_id),
  KEY idx_ltr_role (role_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_staff_teams (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  name         VARCHAR(80) NOT NULL,
  lead_user_id INT DEFAULT NULL,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_team_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A person's scope: scope_value is an office id, a city name or a team id (as text), depending on scope_kind.
CREATE TABLE IF NOT EXISTS sky_staff_scopes (
  user_id     INT NOT NULL,
  scope_kind  ENUM('office','city','team') NOT NULL,
  scope_value VARCHAR(80) NOT NULL,
  label       VARCHAR(120) DEFAULT NULL,
  set_by      INT DEFAULT NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, scope_kind, scope_value)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
