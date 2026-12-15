-- Admin-generated leads in every lead generator (workstream LG, src/features/leadgen/admin, docs/modules/leadgen-admin.md).
-- Additive only. Members = (member_role, member_id): entrepreneur -> eb_vendor_list.id, vendor -> vendor_list.id, retailer -> b_vendor_list.id.

-- Remembered audiences: every send stores the exact member set ("the last user set"); staff can also save a set by name.
CREATE TABLE IF NOT EXISTS sky_lg_audiences (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(140) NOT NULL,
  kind ENUM('send','saved') NOT NULL DEFAULT 'send',
  filter_json MEDIUMTEXT NULL,
  member_count INT NOT NULL DEFAULT 0,
  source_batch_id INT NULL,
  is_pinned TINYINT(1) NOT NULL DEFAULT 0,
  created_by INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_used_at DATETIME NULL,
  KEY idx_lg_aud_kind (kind, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_lg_audience_members (
  audience_id INT NOT NULL,
  member_role VARCHAR(20) NOT NULL,
  member_id INT NOT NULL,
  PRIMARY KEY (audience_id, member_role, member_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A batch = one send of one or more leads to one audience with one set of rules.
CREATE TABLE IF NOT EXISTS sky_lg_batches (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(16) NOT NULL,
  title VARCHAR(160) NOT NULL,
  source VARCHAR(20) NOT NULL DEFAULT 'manual',              -- single | csv | manual
  status ENUM('draft','scheduled','live','paused','done','cancelled') NOT NULL DEFAULT 'draft',
  assign_mode ENUM('claim','round_robin','fixed') NOT NULL DEFAULT 'claim',
  max_claims TINYINT NOT NULL DEFAULT 1,                     -- claim mode: how many members may take one lead
  contact_policy ENUM('on_claim','masked') NOT NULL DEFAULT 'on_claim',
  respect_caps TINYINT(1) NOT NULL DEFAULT 1,
  match_category TINYINT(1) NOT NULL DEFAULT 0,              -- only members whose business category matches the lead's
  match_city TINYINT(1) NOT NULL DEFAULT 0,                  -- only members in the lead's state / city
  expiry_hours INT NOT NULL DEFAULT 72,
  accept_hours INT NOT NULL DEFAULT 24,                      -- assigned modes: time to accept before it moves on
  track_crm TINYINT(1) NOT NULL DEFAULT 1,
  audience_mode VARCHAR(12) NOT NULL DEFAULT 'filter',       -- filter | last | saved | picked
  audience_id INT NULL,
  filter_json MEDIUMTEXT NULL,
  notes VARCHAR(500) NULL,
  send_at DATETIME NULL,
  sent_at DATETIME NULL,
  created_by INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_lg_batch_code (code),
  KEY idx_lg_batch_status (status, send_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The leads themselves. full_name / phone / email / notes never leave admin until a member claims (and then per contact_policy).
CREATE TABLE IF NOT EXISTS sky_lg_leads (
  id INT AUTO_INCREMENT PRIMARY KEY,
  batch_id INT NOT NULL,
  code VARCHAR(16) NOT NULL,
  full_name VARCHAR(120) NOT NULL,
  phone VARCHAR(20) NULL,
  email VARCHAR(160) NULL,
  city VARCHAR(80) NULL,
  state VARCHAR(80) NULL,
  category VARCHAR(80) NULL,
  need_text VARCHAR(500) NULL,
  budget VARCHAR(60) NULL,
  brief VARCHAR(500) NULL,                                   -- shown to members before they claim
  notes VARCHAR(500) NULL,                                   -- admin only
  assign_role VARCHAR(20) NULL,                              -- fixed mode: who gets it
  assign_id INT NULL,
  status ENUM('open','full','expired','withdrawn') NOT NULL DEFAULT 'open',
  max_claims TINYINT NOT NULL DEFAULT 1,
  claims_count TINYINT NOT NULL DEFAULT 0,
  expires_at DATETIME NULL,
  crm_lead_id INT NULL,
  created_by INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_lg_lead_code (code),
  KEY idx_lg_lead_batch (batch_id, status),
  KEY idx_lg_lead_open (status, expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One row per (lead, member): what the member sees in their inbox and what they did with it.
CREATE TABLE IF NOT EXISTS sky_lg_offers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  lead_id INT NOT NULL,
  batch_id INT NOT NULL,
  member_role VARCHAR(20) NOT NULL,
  member_id INT NOT NULL,
  kind ENUM('open','assigned') NOT NULL DEFAULT 'open',
  state ENUM('offered','claimed','declined','expired','withdrawn') NOT NULL DEFAULT 'offered',
  plan_key VARCHAR(20) NULL,
  category VARCHAR(80) NULL,
  offered_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at DATETIME NULL,
  seen_at DATETIME NULL,
  claimed_at DATETIME NULL,
  responded_at DATETIME NULL,
  decline_reason VARCHAR(160) NULL,
  member_lead_id INT NULL,                                   -- leadgen_leads.id created on claim (their pipeline row)
  intro_requested_at DATETIME NULL,
  converted_at DATETIME NULL,
  UNIQUE KEY uq_lg_offer (lead_id, member_role, member_id),
  KEY idx_lg_offer_member (member_role, member_id, state, offered_at),
  KEY idx_lg_offer_batch (batch_id, state),
  KEY idx_lg_offer_day (offered_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Delivery log: every offer, notification, skip, claim, decline, expiry, re-send and conversion.
CREATE TABLE IF NOT EXISTS sky_lg_log (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  batch_id INT NULL,
  lead_id INT NULL,
  member_role VARCHAR(20) NULL,
  member_id INT NULL,
  event VARCHAR(30) NOT NULL,
  detail VARCHAR(255) NULL,
  staff_id INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_lg_log_batch (batch_id, id),
  KEY idx_lg_log_member (member_role, member_id, id),
  KEY idx_lg_log_event (event, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Leads per member per day, by plan tier (spark..empire for entrepreneurs; vendor / retailer for sellers).
CREATE TABLE IF NOT EXISTS sky_lg_caps (
  cap_key VARCHAR(20) NOT NULL PRIMARY KEY,
  label VARCHAR(60) NOT NULL,
  per_day INT NOT NULL DEFAULT 3,
  sort_order INT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Per-member overrides (staff can pause one member or give them a custom daily cap).
CREATE TABLE IF NOT EXISTS sky_lg_member_settings (
  member_role VARCHAR(20) NOT NULL,
  member_id INT NOT NULL,
  paused TINYINT(1) NOT NULL DEFAULT 0,
  cap_override INT NULL,
  note VARCHAR(200) NULL,
  updated_by INT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (member_role, member_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
