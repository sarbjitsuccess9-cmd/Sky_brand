-- Finance books (workstream FB): double-entry bookkeeping, returns & credit notes, GST/TDS, returns calendar, ITR + filing trackers,
-- balance sheet / P&L / cash-flow, financial-year close. Additive only (own sky_books_* tables, nothing legacy is touched).
-- Owner = (owner_role, owner_id): Sky Brand itself -> ('admin', 0); an entrepreneur on a plan up to Rs 8,999 -> ('entrepreneur', eb_vendor_list.id).
-- Docs: docs/modules/finance.md

-- Switches the admin can change (e.g. the plan-price ceiling for entrepreneur books).
CREATE TABLE IF NOT EXISTS sky_books_config (
  cfg_key    VARCHAR(60)  NOT NULL PRIMARY KEY,
  cfg_value  VARCHAR(500) NOT NULL DEFAULT '',
  note       VARCHAR(255) NULL,
  updated_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One row per owner: tax profile + lock date + entry counter.
CREATE TABLE IF NOT EXISTS sky_books_settings (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  owner_role      VARCHAR(16)  NOT NULL,
  owner_id        INT UNSIGNED NOT NULL,
  business_name   VARCHAR(190) NOT NULL DEFAULT '',
  entity_type     VARCHAR(20)  NOT NULL DEFAULT 'proprietor',      -- proprietor | partnership | llp | company | individual
  pan             VARCHAR(10)  NOT NULL DEFAULT '',
  gstin           VARCHAR(15)  NOT NULL DEFAULT '',
  gst_registered  TINYINT(1)   NOT NULL DEFAULT 0,
  gst_filing      ENUM('monthly','quarterly') NOT NULL DEFAULT 'monthly',   -- quarterly = QRMP scheme
  state_code      CHAR(2)      NOT NULL DEFAULT '',
  tds_deductor    TINYINT(1)   NOT NULL DEFAULT 0,
  audit_applicable TINYINT(1)  NOT NULL DEFAULT 0,                  -- tax audit -> ITR due 31 Oct
  presumptive     ENUM('none','44AD','44ADA') NOT NULL DEFAULT 'none',
  tax_regime      ENUM('new','old') NOT NULL DEFAULT 'new',
  lock_date       DATE         NULL,                                -- nothing can be posted on or before this date
  books_start     DATE         NULL,
  next_entry_no   INT UNSIGNED NOT NULL DEFAULT 1,
  company_id      INT          NULL,                                -- admin only: sky_companies.id (staff v2) this book belongs to
  seeded          TINYINT(1)   NOT NULL DEFAULT 0,
  created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_books_owner (owner_role, owner_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Small-business chart of accounts template; copied into sky_books_accounts the first time an owner opens their books.
CREATE TABLE IF NOT EXISTS sky_books_coa_template (
  code     VARCHAR(10) NOT NULL PRIMARY KEY,
  name     VARCHAR(120) NOT NULL,
  type     ENUM('asset','liability','equity','income','expense') NOT NULL,
  subtype  VARCHAR(30) NOT NULL DEFAULT '',
  sys_key  VARCHAR(30) NULL,
  scope    ENUM('all','admin','member') NOT NULL DEFAULT 'all',
  sort     INT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_books_accounts (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  owner_role VARCHAR(16)  NOT NULL,
  owner_id   INT UNSIGNED NOT NULL,
  code       VARCHAR(10)  NOT NULL,
  name       VARCHAR(120) NOT NULL,
  type       ENUM('asset','liability','equity','income','expense') NOT NULL,
  subtype    VARCHAR(30)  NOT NULL DEFAULT '',
  sys_key    VARCHAR(30)  NULL,
  is_system  TINYINT(1)   NOT NULL DEFAULT 0,
  is_active  TINYINT(1)   NOT NULL DEFAULT 1,
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_books_acct_code (owner_role, owner_id, code),
  KEY ix_books_acct_key (owner_role, owner_id, sys_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Customers and suppliers. A customer can mirror an invoicing customer (inv_customers.id).
CREATE TABLE IF NOT EXISTS sky_books_parties (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  owner_role      VARCHAR(16)  NOT NULL,
  owner_id        INT UNSIGNED NOT NULL,
  kind            ENUM('customer','supplier','both','other') NOT NULL DEFAULT 'customer',
  name            VARCHAR(190) NOT NULL,
  gstin           VARCHAR(15)  NOT NULL DEFAULT '',
  pan             VARCHAR(10)  NOT NULL DEFAULT '',
  mobile          VARCHAR(20)  NOT NULL DEFAULT '',
  email           VARCHAR(150) NOT NULL DEFAULT '',
  state_code      CHAR(2)      NOT NULL DEFAULT '',
  inv_customer_id INT UNSIGNED NULL,
  tds_section     VARCHAR(10)  NULL,
  notes           VARCHAR(255) NOT NULL DEFAULT '',
  is_active       TINYINT(1)   NOT NULL DEFAULT 1,
  created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_books_party_owner (owner_role, owner_id, is_active, name),
  KEY ix_books_party_inv (owner_role, owner_id, inv_customer_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Bank / cash / UPI accounts the owner holds money in; each is backed by one asset account.
CREATE TABLE IF NOT EXISTS sky_books_banks (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  owner_role VARCHAR(16)  NOT NULL,
  owner_id   INT UNSIGNED NOT NULL,
  name       VARCHAR(120) NOT NULL,
  kind       ENUM('bank','cash','upi','gateway','wallet') NOT NULL DEFAULT 'bank',
  account_id INT UNSIGNED NOT NULL,
  last4      VARCHAR(4)   NOT NULL DEFAULT '',
  is_default TINYINT(1)   NOT NULL DEFAULT 0,
  is_active  TINYINT(1)   NOT NULL DEFAULT 1,
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_books_bank_owner (owner_role, owner_id, is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The journal. post_key makes auto-posting idempotent ("inv:12", "invpay:7", "pay:30:refund" …). Entries are never edited: a wrong one is reversed.
CREATE TABLE IF NOT EXISTS sky_books_journal (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  owner_role  VARCHAR(16)  NOT NULL,
  owner_id    INT UNSIGNED NOT NULL,
  seq         INT UNSIGNED NOT NULL DEFAULT 0,
  entry_no    VARCHAR(20)  NOT NULL DEFAULT '',
  entry_date  DATE         NOT NULL,
  fy          SMALLINT     NOT NULL DEFAULT 0,                    -- start year of the Indian financial year (2026 = FY 2026-27)
  memo        VARCHAR(255) NOT NULL DEFAULT '',
  source      VARCHAR(20)  NOT NULL DEFAULT 'manual',             -- manual entry bill invoice payment payout opening closing return tds reversal
  post_key    VARCHAR(80)  NULL,
  party_id    INT UNSIGNED NULL,
  ref_text    VARCHAR(80)  NOT NULL DEFAULT '',
  is_closing  TINYINT(1)   NOT NULL DEFAULT 0,
  reverses_id INT UNSIGNED NULL,
  reversed_by INT UNSIGNED NULL,
  total       DECIMAL(14,2) NOT NULL DEFAULT 0,
  created_by  VARCHAR(40)  NOT NULL DEFAULT 'auto',
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_books_post (owner_role, owner_id, post_key),
  KEY ix_books_j_date (owner_role, owner_id, entry_date),
  KEY ix_books_j_fy (owner_role, owner_id, fy),
  KEY ix_books_j_party (party_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_books_lines (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  journal_id INT UNSIGNED NOT NULL,
  account_id INT UNSIGNED NOT NULL,
  party_id   INT UNSIGNED NULL,
  debit      DECIMAL(14,2) NOT NULL DEFAULT 0,
  credit     DECIMAL(14,2) NOT NULL DEFAULT 0,
  note       VARCHAR(160) NOT NULL DEFAULT '',
  KEY ix_books_l_journal (journal_id),
  KEY ix_books_l_account (account_id),
  KEY ix_books_l_party (party_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Day book: the friendly forms (income, expense, transfer, receipt, payment, capital, drawings) that each create one journal entry.
CREATE TABLE IF NOT EXISTS sky_books_entries (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  owner_role  VARCHAR(16)  NOT NULL,
  owner_id    INT UNSIGNED NOT NULL,
  kind        ENUM('income','expense','transfer','receipt','payment','capital','drawings') NOT NULL,
  entry_date  DATE         NOT NULL,
  party_id    INT UNSIGNED NULL,
  account_id  INT UNSIGNED NULL,                                  -- income / expense category
  bank_id     INT UNSIGNED NULL,                                  -- paid / received through (NULL = on credit)
  to_bank_id  INT UNSIGNED NULL,                                  -- transfers
  base        DECIMAL(14,2) NOT NULL DEFAULT 0,
  gst_rate    DECIMAL(5,2)  NOT NULL DEFAULT 0,
  gst_amount  DECIMAL(14,2) NOT NULL DEFAULT 0,
  intra       TINYINT(1)   NOT NULL DEFAULT 1,                    -- 1 = CGST+SGST, 0 = IGST
  itc         TINYINT(1)   NOT NULL DEFAULT 1,                    -- input tax credit claimable (expenses)
  total       DECIMAL(14,2) NOT NULL DEFAULT 0,
  bill_id     INT UNSIGNED NULL,
  ref         VARCHAR(80)  NOT NULL DEFAULT '',
  note        VARCHAR(255) NOT NULL DEFAULT '',
  journal_id  INT UNSIGNED NULL,
  status      ENUM('posted','void') NOT NULL DEFAULT 'posted',
  voided_at   DATETIME     NULL,
  created_by  VARCHAR(40)  NOT NULL DEFAULT '',
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_books_e_owner (owner_role, owner_id, entry_date),
  KEY ix_books_e_party (party_id),
  KEY ix_books_e_bill (bill_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Bills from suppliers (payables), with optional TDS deducted at source.
CREATE TABLE IF NOT EXISTS sky_books_bills (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  owner_role  VARCHAR(16)  NOT NULL,
  owner_id    INT UNSIGNED NOT NULL,
  party_id    INT UNSIGNED NOT NULL,
  bill_no     VARCHAR(60)  NOT NULL DEFAULT '',
  bill_date   DATE         NOT NULL,
  due_date    DATE         NULL,
  account_id  INT UNSIGNED NOT NULL,                              -- expense / purchase account
  base        DECIMAL(14,2) NOT NULL DEFAULT 0,
  gst_rate    DECIMAL(5,2)  NOT NULL DEFAULT 0,
  gst_amount  DECIMAL(14,2) NOT NULL DEFAULT 0,
  intra       TINYINT(1)   NOT NULL DEFAULT 1,
  itc         TINYINT(1)   NOT NULL DEFAULT 1,
  tds_section VARCHAR(10)  NULL,
  tds_rate    DECIMAL(5,2)  NOT NULL DEFAULT 0,
  tds_amount  DECIMAL(14,2) NOT NULL DEFAULT 0,
  total       DECIMAL(14,2) NOT NULL DEFAULT 0,                   -- base + GST
  paid        DECIMAL(14,2) NOT NULL DEFAULT 0,
  status      ENUM('open','part','paid','void') NOT NULL DEFAULT 'open',
  note        VARCHAR(255) NOT NULL DEFAULT '',
  journal_id  INT UNSIGNED NULL,
  created_by  VARCHAR(40)  NOT NULL DEFAULT '',
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_books_b_owner (owner_role, owner_id, status, due_date),
  KEY ix_books_b_party (party_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Returns & credit notes ledger (manual rows; invoicing credit notes and marketplace returns are read live and can be "recorded" here).
CREATE TABLE IF NOT EXISTS sky_books_returns (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  owner_role      VARCHAR(16)  NOT NULL,
  owner_id        INT UNSIGNED NOT NULL,
  kind            ENUM('sale_return','purchase_return','credit_note','debit_note','refund') NOT NULL DEFAULT 'sale_return',
  ret_date        DATE         NOT NULL,
  party_id        INT UNSIGNED NULL,
  party_name      VARCHAR(190) NOT NULL DEFAULT '',
  ref_invoice_id  INT UNSIGNED NULL,                               -- inv_invoices.id
  ref_text        VARCHAR(80)  NOT NULL DEFAULT '',
  source          VARCHAR(30)  NULL,                               -- seller_return | payment (rows recorded from another table)
  source_id       INT UNSIGNED NULL,
  base            DECIMAL(14,2) NOT NULL DEFAULT 0,
  gst_rate        DECIMAL(5,2)  NOT NULL DEFAULT 0,
  gst_amount      DECIMAL(14,2) NOT NULL DEFAULT 0,
  total           DECIMAL(14,2) NOT NULL DEFAULT 0,
  reason          VARCHAR(255) NOT NULL DEFAULT '',
  status          ENUM('recorded','refunded','adjusted','void') NOT NULL DEFAULT 'recorded',
  bank_id         INT UNSIGNED NULL,                               -- refund paid from / received into
  journal_id      INT UNSIGNED NULL,
  refund_journal_id INT UNSIGNED NULL,
  created_by      VARCHAR(40)  NOT NULL DEFAULT '',
  created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_books_ret_src (owner_role, owner_id, source, source_id),
  KEY ix_books_ret_owner (owner_role, owner_id, ret_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- TDS tracker: tax we deducted from suppliers (to deposit) and tax customers deducted from us (credit in our ITR).
CREATE TABLE IF NOT EXISTS sky_books_tds (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  owner_role   VARCHAR(16)  NOT NULL,
  owner_id     INT UNSIGNED NOT NULL,
  direction    ENUM('deducted_by_us','deducted_from_us') NOT NULL DEFAULT 'deducted_by_us',
  party_id     INT UNSIGNED NULL,
  party_name   VARCHAR(190) NOT NULL DEFAULT '',
  pan          VARCHAR(10)  NOT NULL DEFAULT '',
  section      VARCHAR(10)  NOT NULL DEFAULT '',
  txn_date     DATE         NOT NULL,
  amount_paid  DECIMAL(14,2) NOT NULL DEFAULT 0,
  rate         DECIMAL(5,2)  NOT NULL DEFAULT 0,
  tds_amount   DECIMAL(14,2) NOT NULL DEFAULT 0,
  bill_id      INT UNSIGNED NULL,
  fy           SMALLINT     NOT NULL DEFAULT 0,
  quarter      CHAR(2)      NOT NULL DEFAULT 'Q1',
  deposited_on DATE         NULL,
  challan_no   VARCHAR(40)  NOT NULL DEFAULT '',
  cert_no      VARCHAR(40)  NOT NULL DEFAULT '',
  status       ENUM('deducted','deposited','certified','void') NOT NULL DEFAULT 'deducted',
  note         VARCHAR(255) NOT NULL DEFAULT '',
  deposit_journal_id INT UNSIGNED NULL,
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_books_tds_owner (owner_role, owner_id, fy, quarter),
  KEY ix_books_tds_bill (bill_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Dated rates: income-tax slabs, surcharge, rebate, presumptive %, TDS sections, GST slabs. A new row with a later effective_from supersedes an older one.
CREATE TABLE IF NOT EXISTS sky_books_rates (
  id             INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  group_key      VARCHAR(20)  NOT NULL,                           -- slab | param | tds | gst
  regime         VARCHAR(8)   NOT NULL DEFAULT '',                -- old | new | '' (not regime-specific)
  band           VARCHAR(16)  NOT NULL DEFAULT '',                -- slabs: general | senior | super_senior
  key_name       VARCHAR(40)  NOT NULL DEFAULT '',                -- param name / TDS section / GST slab
  lower_amt      DECIMAL(16,2) NOT NULL DEFAULT 0,                -- slab lower bound, TDS threshold
  upper_amt      DECIMAL(16,2) NULL,                              -- slab upper bound (NULL = no limit)
  rate           DECIMAL(7,3)  NOT NULL DEFAULT 0,                -- percent
  amount         DECIMAL(16,2) NOT NULL DEFAULT 0,                -- param value / cap
  label          VARCHAR(160) NOT NULL DEFAULT '',
  effective_from DATE         NOT NULL,
  effective_to   DATE         NULL,
  source_note    VARCHAR(200) NOT NULL DEFAULT '',
  created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_books_rate (group_key, regime, band, key_name, lower_amt, effective_from),
  KEY ix_books_rate_group (group_key, effective_from)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Statutory calendar rules (day / month, applicability). Deadlines per owner are generated from these.
CREATE TABLE IF NOT EXISTS sky_books_due_rules (
  id             INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  rule_key       VARCHAR(40)  NOT NULL,
  form_code      VARCHAR(30)  NOT NULL,
  title          VARCHAR(160) NOT NULL,
  category       VARCHAR(16)  NOT NULL,                           -- gst | tds | itr | advance_tax | roc | other
  frequency      ENUM('monthly','quarterly','annual') NOT NULL DEFAULT 'monthly',
  applies        VARCHAR(30)  NOT NULL DEFAULT 'all',             -- all | gst | gst_monthly | gst_qrmp | tds | audit | no_audit | presumptive | company | non_company
  due_day        TINYINT UNSIGNED NOT NULL DEFAULT 20,
  due_month      TINYINT UNSIGNED NULL,                           -- annual: calendar month of the due date
  month_offset   TINYINT UNSIGNED NOT NULL DEFAULT 1,             -- months after the period end (monthly/quarterly)
  pct            DECIMAL(5,2) NULL,                               -- advance tax: cumulative % of liability
  note           VARCHAR(255) NOT NULL DEFAULT '',
  is_active      TINYINT(1)   NOT NULL DEFAULT 1,
  effective_from DATE         NOT NULL,
  UNIQUE KEY uq_books_due_rule (rule_key, effective_from)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Filings (ITR, GSTR-1, GSTR-3B, TDS return, advance tax …). One tracker row each; checklist rows below.
CREATE TABLE IF NOT EXISTS sky_books_filings (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  code          VARCHAR(12)  NOT NULL,
  owner_role    VARCHAR(16)  NOT NULL,
  owner_id      INT UNSIGNED NOT NULL,
  kind          VARCHAR(16)  NOT NULL,                            -- itr gstr1 gstr3b gstr9 cmp08 tds advance_tax roc other
  title         VARCHAR(190) NOT NULL,
  client_name   VARCHAR(190) NOT NULL DEFAULT '',
  client_pan    VARCHAR(10)  NOT NULL DEFAULT '',
  client_type   VARCHAR(16)  NOT NULL DEFAULT 'individual',
  fy            SMALLINT     NOT NULL DEFAULT 0,
  period_label  VARCHAR(40)  NOT NULL DEFAULT '',
  form_type     VARCHAR(16)  NOT NULL DEFAULT '',                 -- ITR-1 … ITR-6, ITR-U, GSTR-1 …
  regime        VARCHAR(8)   NOT NULL DEFAULT '',
  status        VARCHAR(16)  NOT NULL DEFAULT 'collecting',       -- collecting preparing review ready filed verified closed on_hold
  due_date      DATE         NULL,
  deadline_id   INT UNSIGNED NULL,
  filed_on      DATE         NULL,
  verified_on   DATE         NULL,
  ack_no        VARCHAR(60)  NOT NULL DEFAULT '',
  tax_payable   DECIMAL(14,2) NOT NULL DEFAULT 0,
  tax_paid      DECIMAL(14,2) NOT NULL DEFAULT 0,
  refund_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  assignee_kind VARCHAR(8)   NULL,                                -- staff | pro | self
  assignee_id   INT UNSIGNED NULL,
  doc_case_code VARCHAR(14)  NULL,                                -- sky_doc_cases.code when a Sky CA is filing it for the client
  comp_json     LONGTEXT     NULL,                                -- saved tax computation (inputs + result)
  notes         TEXT         NULL,
  created_by    VARCHAR(40)  NOT NULL DEFAULT '',
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_books_filing_code (code),
  KEY ix_books_f_owner (owner_role, owner_id, kind, fy),
  KEY ix_books_f_status (status, due_date),
  KEY ix_books_f_pan (client_pan)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_books_filing_items (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  filing_id  INT UNSIGNED NOT NULL,
  item_key   VARCHAR(40)  NOT NULL DEFAULT '',
  label      VARCHAR(160) NOT NULL,
  help       VARCHAR(255) NOT NULL DEFAULT '',
  required   TINYINT(1)   NOT NULL DEFAULT 1,
  status     ENUM('pending','received','na','rejected') NOT NULL DEFAULT 'pending',
  note       VARCHAR(255) NOT NULL DEFAULT '',
  sort_order INT          NOT NULL DEFAULT 0,
  updated_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY ix_books_fi_filing (filing_id, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_books_filing_events (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  filing_id  INT UNSIGNED NOT NULL,
  kind       VARCHAR(20)  NOT NULL,
  actor      VARCHAR(60)  NOT NULL DEFAULT '',
  detail     VARCHAR(500) NOT NULL DEFAULT '',
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_books_fe_filing (filing_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Document checklist templates per kind of filing.
CREATE TABLE IF NOT EXISTS sky_books_checklists (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  list_key   VARCHAR(30)  NOT NULL,                               -- itr_salaried itr_business itr_presumptive itr_company gst_return tds_return advance_tax roc_annual
  item_key   VARCHAR(40)  NOT NULL,
  label      VARCHAR(160) NOT NULL,
  help       VARCHAR(255) NOT NULL DEFAULT '',
  required   TINYINT(1)   NOT NULL DEFAULT 1,
  sort_order INT          NOT NULL DEFAULT 0,
  UNIQUE KEY uq_books_check (list_key, item_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Private files (checklist papers, filed acknowledgement). Stored under storage/private/books, served only through /api/books/file/[id] after an owner/permission check.
CREATE TABLE IF NOT EXISTS sky_books_files (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  owner_role VARCHAR(16)  NOT NULL,
  owner_id   INT UNSIGNED NOT NULL,
  filing_id  INT UNSIGNED NULL,
  item_id    INT UNSIGNED NULL,
  kind       VARCHAR(12)  NOT NULL DEFAULT 'item',               -- item | ack | attachment
  name       VARCHAR(190) NOT NULL,
  stored     VARCHAR(190) NOT NULL,
  mime       VARCHAR(80)  NOT NULL DEFAULT '',
  size       INT UNSIGNED NOT NULL DEFAULT 0,
  uploaded_by VARCHAR(40) NOT NULL DEFAULT '',
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_books_file_filing (filing_id, item_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Returns calendar: one row per statutory deadline per owner (generated from sky_books_due_rules).
CREATE TABLE IF NOT EXISTS sky_books_deadlines (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  owner_role   VARCHAR(16)  NOT NULL,
  owner_id     INT UNSIGNED NOT NULL,
  rule_key     VARCHAR(40)  NOT NULL,
  form_code    VARCHAR(30)  NOT NULL,
  title        VARCHAR(190) NOT NULL,
  category     VARCHAR(16)  NOT NULL,
  period_label VARCHAR(40)  NOT NULL DEFAULT '',
  fy           SMALLINT     NOT NULL DEFAULT 0,
  due_date     DATE         NOT NULL,
  status       ENUM('pending','filed','skipped') NOT NULL DEFAULT 'pending',
  filing_id    INT UNSIGNED NULL,
  last_reminder_days SMALLINT NULL,                              -- smallest "days before" already reminded (7, 3, 1, 0)
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_books_deadline (owner_role, owner_id, rule_key, period_label),
  KEY ix_books_dl_due (status, due_date),
  KEY ix_books_dl_owner (owner_role, owner_id, due_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Saved statement packs (balance sheet / P&L / cash flow snapshots with a label, ready to print or hand to a CA).
CREATE TABLE IF NOT EXISTS sky_books_statements (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  owner_role VARCHAR(16)  NOT NULL,
  owner_id   INT UNSIGNED NOT NULL,
  kind       VARCHAR(12)  NOT NULL,                              -- bs pnl cf tb
  label      VARCHAR(120) NOT NULL DEFAULT '',
  from_date  DATE         NULL,
  to_date    DATE         NOT NULL,
  payload    LONGTEXT     NOT NULL,
  is_final   TINYINT(1)   NOT NULL DEFAULT 0,
  created_by VARCHAR(40)  NOT NULL DEFAULT '',
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_books_st_owner (owner_role, owner_id, kind, to_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Financial-year close: the closing entry moves the year's profit to retained earnings and locks the books up to 31 March.
CREATE TABLE IF NOT EXISTS sky_books_fy_close (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  owner_role  VARCHAR(16)  NOT NULL,
  owner_id    INT UNSIGNED NOT NULL,
  fy          SMALLINT     NOT NULL,
  status      ENUM('closed','reopened') NOT NULL DEFAULT 'closed',
  net_profit  DECIMAL(14,2) NOT NULL DEFAULT 0,
  journal_id  INT UNSIGNED NULL,
  closed_by   VARCHAR(40)  NOT NULL DEFAULT '',
  closed_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reopened_at DATETIME     NULL,
  note        VARCHAR(255) NOT NULL DEFAULT '',
  UNIQUE KEY uq_books_close (owner_role, owner_id, fy)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
