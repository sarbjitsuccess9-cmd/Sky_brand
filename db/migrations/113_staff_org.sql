-- Staff & partner-staff platform v2 (STF), part 1: organisation — companies, GST, offices, position ladder, staff types, login hours, settings.
-- Additive and idempotent. Legacy `users` and RB tables are not altered; everything hangs off users.id through new tables.

-- ── Companies, GST registrations, offices ─────────────────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sky_companies (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  legal_name   VARCHAR(200) NOT NULL,
  trade_name   VARCHAR(160) NULL,
  pan          VARCHAR(12)  NULL,
  cin          VARCHAR(30)  NULL,
  address      VARCHAR(400) NULL,
  city         VARCHAR(80)  NULL,
  state        VARCHAR(80)  NULL,
  pincode      VARCHAR(10)  NULL,
  email        VARCHAR(160) NULL,
  phone        VARCHAR(30)  NULL,
  is_active    TINYINT(1)   NOT NULL DEFAULT 1,
  created_by   INT          NULL,
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One GSTIN per company per state; each has its own invoice series (prefix + running number) so finance books can post per GSTIN later.
CREATE TABLE IF NOT EXISTS sky_company_gstins (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  company_id       INT          NOT NULL,
  gstin            VARCHAR(15)  NOT NULL,
  state_code       CHAR(2)      NULL,
  state            VARCHAR(80)  NULL,
  trade_name       VARCHAR(160) NULL,
  address          VARCHAR(400) NULL,
  invoice_prefix   VARCHAR(20)  NOT NULL DEFAULT 'INV',
  next_invoice_no  INT          NOT NULL DEFAULT 1,
  fy_start_month   TINYINT      NOT NULL DEFAULT 4,
  is_primary       TINYINT(1)   NOT NULL DEFAULT 0,
  is_active        TINYINT(1)   NOT NULL DEFAULT 1,
  created_at       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_gstin (gstin),
  KEY idx_gstin_company (company_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_offices (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  company_id   INT          NOT NULL,
  code         VARCHAR(20)  NOT NULL,
  name         VARCHAR(160) NOT NULL,
  city         VARCHAR(80)  NULL,
  state        VARCHAR(80)  NULL,
  address      VARCHAR(400) NULL,
  phone        VARCHAR(30)  NULL,
  gstin_id     INT          NULL,
  is_hq        TINYINT(1)   NOT NULL DEFAULT 0,
  is_active    TINYINT(1)   NOT NULL DEFAULT 1,
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_office_code (code),
  KEY idx_office_company (company_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── Position ladder: rank_level 1 = most senior. parent_id = who this position reports to. ───────────────────────────────────────
CREATE TABLE IF NOT EXISTS sky_positions (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  pos_key          VARCHAR(40)  NOT NULL,
  name             VARCHAR(80)  NOT NULL,
  rank_level       TINYINT      NOT NULL DEFAULT 6,
  parent_id        INT          NULL,
  description      VARCHAR(300) NULL,
  default_role_id  INT          NULL,                  -- RBAC role suggested when someone is put in this position
  requires_2fa     TINYINT(1)   NOT NULL DEFAULT 0,    -- TOTP required (senior positions)
  can_approve      TINYINT(1)   NOT NULL DEFAULT 0,    -- may approve changes / escalations of lower positions
  can_take_over    TINYINT(1)   NOT NULL DEFAULT 0,    -- may take over a lower position's chat or case
  can_break_glass  TINYINT(1)   NOT NULL DEFAULT 0,    -- may use break-glass owner access (reason + time-boxed)
  desk_sections    VARCHAR(200) NOT NULL DEFAULT 'queue,score,followups,notices',   -- what "My desk" shows for this position
  is_system        TINYINT(1)   NOT NULL DEFAULT 0,
  is_active        TINYINT(1)   NOT NULL DEFAULT 1,
  sort_order       INT          NOT NULL DEFAULT 0,
  created_at       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_pos_key (pos_key),
  KEY idx_pos_rank (rank_level)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── Staff types: what kind of work someone does (queues, skills, default role, working-hours profile, commission). ────────────────
CREATE TABLE IF NOT EXISTS sky_staff_types (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  type_key         VARCHAR(40)  NOT NULL,
  name             VARCHAR(80)  NOT NULL,
  description      VARCHAR(300) NULL,
  default_role_id  INT          NULL,                  -- RBAC role suggested for this type
  contact_role_key VARCHAR(30)  NULL,                  -- sky_staff_roles.role_key — links the type to the contact registry so customers can reach them
  queues           VARCHAR(160) NOT NULL DEFAULT '',   -- csv: chats, requests, loans, documents, leads, verification, gst
  skills           VARCHAR(255) NULL,
  hours_note       VARCHAR(200) NULL,
  commission_pct   DECIMAL(5,2) NOT NULL DEFAULT 0,    -- of the amount the case brought in (loans: of the disbursed amount)
  is_system        TINYINT(1)   NOT NULL DEFAULT 0,
  is_active        TINYINT(1)   NOT NULL DEFAULT 1,
  created_at       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_type_key (type_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Where each staff member sits: position, type, office, who they report to. One row per staff member.
CREATE TABLE IF NOT EXISTS sky_staff_org (
  user_id          INT          NOT NULL PRIMARY KEY,
  position_id      INT          NULL,
  type_id          INT          NULL,
  office_id        INT          NULL,
  reports_to       INT          NULL,                  -- users.id of the direct superior
  employee_code    VARCHAR(30)  NULL,
  joined_on        DATE         NULL,
  probation_until  DATE         NULL,
  skills           VARCHAR(255) NULL,
  languages        VARCHAR(120) NULL,
  updated_by       INT          NULL,
  updated_at       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_org_pos (position_id),
  KEY idx_org_type (type_id),
  KEY idx_org_office (office_id),
  KEY idx_org_boss (reports_to)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── Login hours (all times India time, minutes after midnight). Most specific scope wins: staff → type → position → role → default. ─
CREATE TABLE IF NOT EXISTS sky_staff_hours (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  scope        ENUM('default','role','position','type','staff') NOT NULL,
  scope_id     INT          NOT NULL DEFAULT 0,
  weekday      TINYINT      NOT NULL,                  -- 0 = Sunday … 6 = Saturday
  start_min    SMALLINT     NOT NULL,
  end_min      SMALLINT     NOT NULL,
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_hours_scope (scope, scope_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_holidays (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  holiday_date DATE         NOT NULL,
  name         VARCHAR(120) NOT NULL,
  office_id    INT          NOT NULL DEFAULT 0,        -- 0 = every office
  created_by   INT          NULL,
  UNIQUE KEY uq_holiday (holiday_date, office_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A manager's one-off pass: staff may sign in outside their hours (or on a holiday) until `until_at`.
CREATE TABLE IF NOT EXISTS sky_staff_hour_passes (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  user_id      INT          NOT NULL,
  from_at      DATETIME     NOT NULL,
  until_at     DATETIME     NOT NULL,
  reason       VARCHAR(255) NULL,
  granted_by   INT          NULL,
  revoked_at   DATETIME     NULL,
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_pass_user (user_id, until_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Optional IP allow-list: exact IP, 1.2.3.* prefix or 10.0.0.0/24. No rows for a scope = no restriction from that scope.
CREATE TABLE IF NOT EXISTS sky_staff_ip_rules (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  scope        ENUM('default','role','position','type','staff') NOT NULL,
  scope_id     INT          NOT NULL DEFAULT 0,
  pattern      VARCHAR(60)  NOT NULL,
  note         VARCHAR(120) NULL,
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_ipr_scope (scope, scope_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Small key/value store for this module's settings (hours enforcement, warning minutes, SLA minutes, score weights of teams, retention of backups …).
CREATE TABLE IF NOT EXISTS sky_staffv2_settings (
  k            VARCHAR(60)  NOT NULL PRIMARY KEY,
  v            VARCHAR(500) NOT NULL DEFAULT '',
  updated_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
