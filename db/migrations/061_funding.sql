-- 061 Funding & loans (shared by Engine, Seller Hub, Network and Franchise panels). Docs: docs/modules/funding.md
-- Members are keyed by (member_role, member_id): entrepreneur → eb_vendor_list.id, vendor → vendor_list.id,
-- retailer → b_vendor_list.id, network → m_vendor_list.id, franchise → f_distributor_list.id.
-- All new tables; no legacy table is touched.

-- Lender partners. login_email/password_hash are reserved for a future "lender" login role (leads are shared per lender).
CREATE TABLE IF NOT EXISTS sky_lenders (
  id INT NOT NULL AUTO_INCREMENT,
  name VARCHAR(160) NOT NULL,
  contact_name VARCHAR(120) NULL,
  phone VARCHAR(30) NULL,
  email VARCHAR(190) NULL,
  logo VARCHAR(255) NULL,
  notes TEXT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  login_email VARCHAR(190) NULL,
  password_hash VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_lender_name (name),
  UNIQUE KEY uq_lender_login (login_email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Loan product cards shown to members (editable reference content; amounts are INDICATIVE only).
CREATE TABLE IF NOT EXISTS sky_loan_products (
  id INT NOT NULL AUTO_INCREMENT,
  slug VARCHAR(60) NOT NULL,
  title VARCHAR(120) NOT NULL,
  blurb VARCHAR(400) NOT NULL,
  min_amount INT NOT NULL DEFAULT 0,
  max_amount INT NOT NULL DEFAULT 0,
  min_tenure INT NOT NULL DEFAULT 6,
  max_tenure INT NOT NULL DEFAULT 36,
  indicative_rate VARCHAR(60) NULL,
  badge VARCHAR(40) NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_loan_product_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One row per application. is_open = 1 while the application is being worked on and NULL once it is finished, so the
-- unique key (member_role, member_id, is_open) allows only ONE open application per member (NULLs never collide).
-- aadhaar_enc / pan_enc hold AES-256-GCM ciphertext ("v1.iv.tag.data", base64); the *_masked and *_last4 columns are the only
-- plain copies and the only ones ever shown.
CREATE TABLE IF NOT EXISTS sky_loan_applications (
  id INT NOT NULL AUTO_INCREMENT,
  ref VARCHAR(20) NOT NULL,
  member_role VARCHAR(20) NOT NULL,
  member_id INT NOT NULL,
  member_name VARCHAR(160) NOT NULL,
  business_name VARCHAR(200) NULL,
  business_type VARCHAR(80) NULL,
  years_in_business DECIMAL(4,1) NULL,
  city VARCHAR(100) NULL,
  product_id INT NULL,
  purpose VARCHAR(200) NOT NULL,
  amount_requested DECIMAL(14,2) NOT NULL,
  tenure_months SMALLINT NOT NULL,
  turnover_json TEXT NULL,
  contact_phone VARCHAR(20) NOT NULL,
  contact_email VARCHAR(190) NOT NULL,
  aadhaar_masked VARCHAR(20) NOT NULL,
  aadhaar_last4 CHAR(4) NOT NULL,
  aadhaar_enc TEXT NOT NULL,
  pan_masked VARCHAR(12) NOT NULL,
  pan_last4 CHAR(4) NOT NULL,
  pan_enc TEXT NOT NULL,
  consent_at DATETIME NOT NULL,
  status ENUM('submitted','agent_call','eligibility_review','eligible','not_eligible','documents_requested','documents_received','approved','rejected','disbursed','closed') NOT NULL DEFAULT 'submitted',
  eligibility ENUM('untagged','eligible','not_eligible') NOT NULL DEFAULT 'untagged',
  is_open TINYINT(1) NULL DEFAULT 1,
  assigned_agent VARCHAR(120) NULL,
  assigned_staff_id INT NULL,
  lender_id INT NULL,
  amount_allotted DECIMAL(14,2) NULL,
  decision_note TEXT NULL,
  decided_at DATETIME NULL,
  reapply_after DATE NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_loan_ref (ref),
  UNIQUE KEY uq_loan_one_open (member_role, member_id, is_open),
  KEY idx_loan_member (member_role, member_id, created_at),
  KEY idx_loan_status (status, created_at),
  KEY idx_loan_lender (lender_id),
  CONSTRAINT fk_loan_lender FOREIGN KEY (lender_id) REFERENCES sky_lenders (id) ON DELETE SET NULL,
  CONSTRAINT fk_loan_product FOREIGN KEY (product_id) REFERENCES sky_loan_products (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Documents: the member's own uploads at application time (source = 'application') and documents asked for by the agent/lender
-- (source = 'request': created as status 'requested' with a title, then the member uploads against it).
CREATE TABLE IF NOT EXISTS sky_loan_documents (
  id INT NOT NULL AUTO_INCREMENT,
  application_id INT NOT NULL,
  source ENUM('application','request') NOT NULL DEFAULT 'request',
  title VARCHAR(200) NOT NULL,
  note VARCHAR(500) NULL,
  requested_by VARCHAR(120) NULL,
  file_url VARCHAR(255) NULL,
  status ENUM('requested','uploaded','accepted','rejected') NOT NULL DEFAULT 'requested',
  review_note VARCHAR(500) NULL,
  requested_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  uploaded_at DATETIME NULL,
  PRIMARY KEY (id),
  KEY idx_loan_doc_app (application_id, status),
  CONSTRAINT fk_loan_doc_app FOREIGN KEY (application_id) REFERENCES sky_loan_applications (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Thread between the member and the agent/lender. Unread = read_at IS NULL for the side that has not opened it yet.
CREATE TABLE IF NOT EXISTS sky_loan_messages (
  id INT NOT NULL AUTO_INCREMENT,
  application_id INT NOT NULL,
  sender ENUM('member','agent','lender','system') NOT NULL,
  sender_name VARCHAR(120) NULL,
  body TEXT NOT NULL,
  member_read_at DATETIME NULL,
  staff_read_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_loan_msg_app (application_id, created_at),
  CONSTRAINT fk_loan_msg_app FOREIGN KEY (application_id) REFERENCES sky_loan_applications (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Audit trail: every status change, tag, assignment, document request/upload, decision.
CREATE TABLE IF NOT EXISTS sky_loan_events (
  id INT NOT NULL AUTO_INCREMENT,
  application_id INT NOT NULL,
  actor ENUM('member','staff','system') NOT NULL,
  actor_name VARCHAR(120) NULL,
  event VARCHAR(60) NOT NULL,
  detail VARCHAR(500) NULL,
  member_visible TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_loan_evt_app (application_id, created_at),
  CONSTRAINT fk_loan_evt_app FOREIGN KEY (application_id) REFERENCES sky_loan_applications (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Lead for the (future) lender login: one row per application, tagged eligible / not eligible by staff. shared_lender_id /
-- shared_at record when the lead was handed to a lender partner.
CREATE TABLE IF NOT EXISTS sky_loan_leads (
  id INT NOT NULL AUTO_INCREMENT,
  application_id INT NOT NULL,
  eligibility ENUM('untagged','eligible','not_eligible') NOT NULL DEFAULT 'untagged',
  shared_lender_id INT NULL,
  shared_at DATETIME NULL,
  note VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_loan_lead_app (application_id),
  KEY idx_loan_lead_elig (eligibility),
  CONSTRAINT fk_loan_lead_app FOREIGN KEY (application_id) REFERENCES sky_loan_applications (id) ON DELETE CASCADE,
  CONSTRAINT fk_loan_lead_lender FOREIGN KEY (shared_lender_id) REFERENCES sky_lenders (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
