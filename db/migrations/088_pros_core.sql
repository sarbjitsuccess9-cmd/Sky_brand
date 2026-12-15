-- PR: Professional partner network (role "pro") — accounts, types, KYC, services, plans, subscriptions, credit packs, settings.
-- Additive only — no legacy table or column is touched. Docs: docs/modules/pros.md

/* Types are data (admin can add more): CA, lawyer, documenter, accountant, assistant manager, motivator … */
CREATE TABLE IF NOT EXISTS sky_pro_types (
  type_key           VARCHAR(30)  NOT NULL PRIMARY KEY,
  label              VARCHAR(60)  NOT NULL,
  plural             VARCHAR(60)  NOT NULL,
  tagline            VARCHAR(160) NOT NULL DEFAULT '',
  description        VARCHAR(500) NULL,
  registration_label VARCHAR(80)  NOT NULL DEFAULT 'Registration / licence number',
  requires_licence   TINYINT(1)   NOT NULL DEFAULT 1,
  stages             TEXT NULL,                     -- JSON [{"key":"intake","label":"Intake"}…]; NULL = default pipeline
  checklists         TEXT NULL,                     -- JSON {"*":["…"],"gst":["…"]} tasks copied onto a new case
  sort_order         INT NOT NULL DEFAULT 0,
  is_active          TINYINT(1)   NOT NULL DEFAULT 1,
  created_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_pros (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  public_code    VARCHAR(20)  NOT NULL,
  type_key       VARCHAR(30)  NOT NULL,
  name           VARCHAR(120) NOT NULL,
  email          VARCHAR(160) NOT NULL,
  mobile         VARCHAR(20)  NOT NULL DEFAULT '',
  password       VARCHAR(255) NOT NULL,
  google_id      VARCHAR(64)  NULL,
  business_name  VARCHAR(160) NULL,
  registration_no VARCHAR(80) NULL,                 -- membership / bar council / licence number shown as "verified" once approved
  city           VARCHAR(80)  NULL,
  state          VARCHAR(80)  NULL,
  pincode        VARCHAR(10)  NULL,
  service_area   ENUM('city','state','india') NOT NULL DEFAULT 'india',   -- where they take clients: own city, own state or anywhere (online)
  categories     VARCHAR(255) NOT NULL DEFAULT '',  -- enquiry categories they take (sky_enquiry_categories.cat_key, comma list); empty = all of their type's
  services_text  TEXT NULL,
  languages      VARCHAR(200) NULL,
  experience_years TINYINT UNSIGNED NOT NULL DEFAULT 0,
  bio            TEXT NULL,
  avatar         VARCHAR(255) NULL,
  status         ENUM('pending','verified','rejected','suspended') NOT NULL DEFAULT 'pending',
  status_reason  VARCHAR(255) NULL,
  verified_at    DATETIME NULL,
  verified_by    INT NULL,
  rating         DECIMAL(3,2) NOT NULL DEFAULT 0,
  rating_count   INT NOT NULL DEFAULT 0,
  featured       TINYINT(1) NOT NULL DEFAULT 0,
  accepting      TINYINT(1) NOT NULL DEFAULT 1,
  max_open       INT NOT NULL DEFAULT 10,
  plan_key       VARCHAR(30)  NOT NULL DEFAULT 'free',
  plan_ends_at   DATETIME NULL,
  commission_pct DECIMAL(5,2) NULL,                 -- per-pro override of Sky's cut (NULL = platform setting)
  last_login_at  DATETIME NULL,
  last_login_ip  VARCHAR(45)  NULL,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at     DATETIME NULL,
  UNIQUE KEY uq_pro_code (public_code),
  UNIQUE KEY uq_pro_email (email),
  KEY idx_pro_type (type_key, status),
  KEY idx_pro_city (state, city),
  KEY idx_pro_mobile (mobile),
  KEY idx_pro_google (google_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

/* Verification papers — files are stored OUTSIDE the public uploads folder (storage/private/pro/…) and served by /api/pro/file/kyc/[id]. */
CREATE TABLE IF NOT EXISTS sky_pro_kyc (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  pro_id       INT NOT NULL,
  kind         VARCHAR(20) NOT NULL DEFAULT 'licence',   -- licence id_proof pan address photo other
  label        VARCHAR(120) NULL,
  number_enc   VARCHAR(500) NULL,                          -- AES-GCM (PAN / ID number); never shown in full
  number_last4 VARCHAR(4) NULL,
  stored_path  VARCHAR(255) NULL,
  original_name VARCHAR(200) NULL,
  mime         VARCHAR(80) NULL,
  status       ENUM('submitted','approved','rejected') NOT NULL DEFAULT 'submitted',
  note         VARCHAR(255) NULL,
  reviewed_by  INT NULL,
  reviewed_at  DATETIME NULL,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_kyc_pro (pro_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_pro_availability (
  pro_id     INT NOT NULL,
  weekday    TINYINT NOT NULL,                              -- 0 Sunday … 6 Saturday
  is_on      TINYINT(1) NOT NULL DEFAULT 1,
  start_time TIME NOT NULL DEFAULT '10:00:00',
  end_time   TIME NOT NULL DEFAULT '18:00:00',
  PRIMARY KEY (pro_id, weekday)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

/* Service catalogue with price bands (shown on the profile card as "from ₹ – to ₹"). */
CREATE TABLE IF NOT EXISTS sky_pro_services (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  pro_id      INT NOT NULL,
  cat_key     VARCHAR(40) NULL,
  title       VARCHAR(120) NOT NULL,
  description VARCHAR(300) NULL,
  price_from  DECIMAL(10,2) NOT NULL DEFAULT 0,
  price_to    DECIMAL(10,2) NOT NULL DEFAULT 0,
  is_active   TINYINT(1) NOT NULL DEFAULT 1,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_svc_pro (pro_id, is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

/* Plans. plan_key matches sky_enquiry_plan_quota.plan_key (monthly_picks / priority are mirrored there by the admin save). */
CREATE TABLE IF NOT EXISTS sky_pro_plans (
  plan_key      VARCHAR(30)  NOT NULL PRIMARY KEY,
  label         VARCHAR(60)  NOT NULL,
  tagline       VARCHAR(160) NOT NULL DEFAULT '',
  price         DECIMAL(10,2) NOT NULL DEFAULT 0,           -- per cycle, before GST
  duration_days INT NOT NULL DEFAULT 30,
  gst_percent   DECIMAL(5,2) NOT NULL DEFAULT 18,
  monthly_picks INT NOT NULL DEFAULT 3,
  priority      INT NOT NULL DEFAULT 0,
  max_open      INT NOT NULL DEFAULT 10,
  perks         VARCHAR(500) NULL,                          -- one perk per line
  type_keys     VARCHAR(255) NOT NULL DEFAULT '',           -- empty = every type
  is_active     TINYINT(1) NOT NULL DEFAULT 1,
  sort_order    INT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_pro_subscriptions (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  pro_id      INT NOT NULL,
  plan_key    VARCHAR(30) NOT NULL,
  status      ENUM('pending_payment','active','expired','cancelled') NOT NULL DEFAULT 'pending_payment',
  amount      DECIMAL(10,2) NOT NULL DEFAULT 0,
  gst_percent DECIMAL(5,2) NOT NULL DEFAULT 0,
  duration_days INT NOT NULL DEFAULT 30,
  payment_id  INT NULL,
  starts_at   DATETIME NULL,
  ends_at     DATETIME NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_sub_pro (pro_id, status),
  KEY idx_sub_end (status, ends_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

/* Extra lead credits bought outside the plan. */
CREATE TABLE IF NOT EXISTS sky_pro_credit_packs (
  pack_key    VARCHAR(30) NOT NULL PRIMARY KEY,
  label       VARCHAR(60) NOT NULL,
  credits     INT NOT NULL,
  price       DECIMAL(10,2) NOT NULL,
  gst_percent DECIMAL(5,2) NOT NULL DEFAULT 18,
  is_active   TINYINT(1) NOT NULL DEFAULT 1,
  sort_order  INT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_pro_credit_orders (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  pro_id      INT NOT NULL,
  pack_key    VARCHAR(30) NOT NULL,
  credits     INT NOT NULL,
  amount      DECIMAL(10,2) NOT NULL,
  gst_percent DECIMAL(5,2) NOT NULL DEFAULT 0,
  status      ENUM('pending_payment','paid','cancelled') NOT NULL DEFAULT 'pending_payment',
  payment_id  INT NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  paid_at     DATETIME NULL,
  KEY idx_co_pro (pro_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_pro_settings (
  skey        VARCHAR(40) NOT NULL PRIMARY KEY,
  svalue      VARCHAR(255) NOT NULL DEFAULT '',
  description VARCHAR(255) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

/* Which business type works with which (documenter ↔ CA ↔ lawyer …): used to suggest the next professional on a case. */
CREATE TABLE IF NOT EXISTS sky_partner_links (
  id        INT AUTO_INCREMENT PRIMARY KEY,
  from_type VARCHAR(30) NOT NULL,
  to_type   VARCHAR(30) NOT NULL,
  note      VARCHAR(200) NULL,
  weight    INT NOT NULL DEFAULT 5,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  UNIQUE KEY uq_link (from_type, to_type),
  KEY idx_link_to (to_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
