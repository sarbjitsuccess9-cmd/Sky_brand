-- PR: cases (picked enquiries), checklists, deliverables, quotes, reviews, complaints, wallet ledger, payouts, referrals.
-- Additive only. Docs: docs/modules/pros.md

CREATE TABLE IF NOT EXISTS sky_pro_cases (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  code          VARCHAR(16) NOT NULL,
  pro_id        INT NOT NULL,
  type_key      VARCHAR(30) NOT NULL,
  enquiry_id    INT NULL,                              -- sky_enquiries.id the case came from
  category      VARCHAR(40) NULL,
  title         VARCHAR(160) NOT NULL,
  first_name    VARCHAR(60) NOT NULL,                  -- the only client name the professional sees
  need_text     TEXT NULL,
  city          VARCHAR(80) NULL,
  state         VARCHAR(80) NULL,
  client_role   VARCHAR(20) NULL,                      -- the client's account when they have one (chat opens with it)
  client_id     INT NULL,
  thread_id     INT NULL,                              -- recorded chat (biz_threads.id)
  stage         VARCHAR(30) NOT NULL DEFAULT 'intake',
  status        ENUM('open','won','closed','released') NOT NULL DEFAULT 'open',
  fee_amount    DECIMAL(10,2) NOT NULL DEFAULT 0,      -- agreed professional fee (before Sky's cut)
  fee_paid      TINYINT(1) NOT NULL DEFAULT 0,
  due_at        DATE NULL,
  notes         TEXT NULL,
  credits       INT NOT NULL DEFAULT 1,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  closed_at     DATETIME NULL,
  UNIQUE KEY uq_case_code (code),
  UNIQUE KEY uq_case_enq (enquiry_id, pro_id),
  KEY idx_case_pro (pro_id, status),
  KEY idx_case_client (client_role, client_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_pro_case_tasks (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  case_id    INT NOT NULL,
  label      VARCHAR(200) NOT NULL,
  done_at    DATETIME NULL,
  sort_order INT NOT NULL DEFAULT 0,
  KEY idx_task_case (case_id, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

/* Finished work handed back to the client. Files live in storage/private/pro/… and are served by /api/pro/file/deliverable/[id]. */
CREATE TABLE IF NOT EXISTS sky_pro_deliverables (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  case_id       INT NOT NULL,
  pro_id        INT NOT NULL,
  title         VARCHAR(160) NOT NULL,
  original_name VARCHAR(200) NOT NULL,
  stored_path   VARCHAR(255) NOT NULL,
  mime          VARCHAR(80) NOT NULL DEFAULT 'application/octet-stream',
  size_bytes    INT NOT NULL DEFAULT 0,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_del_case (case_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_pro_quotes (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  case_id     INT NOT NULL,
  pro_id      INT NOT NULL,
  number      VARCHAR(20) NOT NULL,
  title       VARCHAR(160) NOT NULL,
  amount      DECIMAL(10,2) NOT NULL,
  gst_percent DECIMAL(5,2) NOT NULL DEFAULT 0,
  note        VARCHAR(500) NULL,
  status      ENUM('draft','sent','accepted','declined','invoiced','paid') NOT NULL DEFAULT 'draft',
  sent_at     DATETIME NULL,
  decided_at  DATETIME NULL,
  paid_at     DATETIME NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_quote_no (number),
  KEY idx_quote_case (case_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_pro_reviews (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  pro_id        INT NOT NULL,
  case_id       INT NULL,
  reviewer_role VARCHAR(20) NOT NULL,
  reviewer_id   INT NOT NULL,
  reviewer_name VARCHAR(60) NOT NULL DEFAULT '',        -- first name only
  rating        TINYINT NOT NULL,
  body          VARCHAR(1000) NULL,
  reply         VARCHAR(600) NULL,
  status        ENUM('published','hidden') NOT NULL DEFAULT 'published',
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_review_case (case_id, reviewer_role, reviewer_id),
  KEY idx_review_pro (pro_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_pro_complaints (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  pro_id        INT NOT NULL,
  case_id       INT NULL,
  from_role     VARCHAR(20) NULL,
  from_id       INT NULL,
  body          VARCHAR(1500) NOT NULL,
  status        ENUM('open','investigating','resolved','dismissed') NOT NULL DEFAULT 'open',
  resolution    VARCHAR(500) NULL,
  handled_by    INT NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  resolved_at   DATETIME NULL,
  KEY idx_comp_pro (pro_id, status),
  KEY idx_comp_status (status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

/* Money wallet: positive = Sky owes the professional, negative = they owe / were paid out. */
CREATE TABLE IF NOT EXISTS sky_pro_ledger (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  pro_id     INT NOT NULL,
  kind       ENUM('earning','commission','payout','adjustment','refund') NOT NULL,
  amount     DECIMAL(12,2) NOT NULL,
  ref_type   VARCHAR(20) NULL,
  ref_id     INT NULL,
  note       VARCHAR(255) NULL,
  created_by INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_ledger_ref (pro_id, kind, ref_type, ref_id),
  KEY idx_ledger_pro (pro_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_pro_payouts (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  pro_id      INT NOT NULL,
  amount      DECIMAL(12,2) NOT NULL,
  upi_or_bank VARCHAR(500) NULL,                          -- AES-GCM
  status      ENUM('requested','approved','paid','rejected') NOT NULL DEFAULT 'requested',
  reference   VARCHAR(100) NULL,
  note        VARCHAR(255) NULL,
  decided_by  INT NULL,
  requested_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  decided_at  DATETIME NULL,
  KEY idx_payout_pro (pro_id, status),
  KEY idx_payout_status (status, requested_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

/* "Works with" suggestions made on a case: the professional recommends the next type; staff turn it into an enquiry. */
CREATE TABLE IF NOT EXISTS sky_pro_referrals (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  case_id     INT NOT NULL,
  from_pro_id INT NOT NULL,
  to_type     VARCHAR(30) NOT NULL,
  category    VARCHAR(40) NULL,
  note        VARCHAR(300) NULL,
  status      ENUM('suggested','enquiry_created','dismissed') NOT NULL DEFAULT 'suggested',
  enquiry_id  INT NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_ref_case (case_id),
  KEY idx_ref_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
