-- Invoicing (bill generator). Owner = (owner_role, owner_id): entrepreneur → eb_vendor_list.id, admin/company → ('admin', 0).
-- Later: ('vendor', vendor_list.id), ('retailer', b_vendor_list.id). Everything is prefixed inv_ so it never collides with legacy tables.
-- Docs: docs/modules/invoicing.md

-- Business profile that prints on every bill + numbering rules.
CREATE TABLE IF NOT EXISTS inv_owners (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  owner_role VARCHAR(16) NOT NULL,
  owner_id INT UNSIGNED NOT NULL,
  business_name VARCHAR(190) NOT NULL DEFAULT '',
  gstin VARCHAR(15) NOT NULL DEFAULT '',
  pan VARCHAR(10) NOT NULL DEFAULT '',
  gst_registered TINYINT(1) NOT NULL DEFAULT 1,
  state_code CHAR(2) NOT NULL DEFAULT '',
  address TEXT NULL,
  phone VARCHAR(40) NOT NULL DEFAULT '',
  email VARCHAR(150) NOT NULL DEFAULT '',
  website VARCHAR(190) NOT NULL DEFAULT '',
  bank_holder VARCHAR(150) NOT NULL DEFAULT '',
  bank_name VARCHAR(120) NOT NULL DEFAULT '',
  bank_branch VARCHAR(120) NOT NULL DEFAULT '',
  bank_account VARCHAR(40) NOT NULL DEFAULT '',
  bank_ifsc VARCHAR(20) NOT NULL DEFAULT '',
  upi_id VARCHAR(80) NOT NULL DEFAULT '',
  logo MEDIUMTEXT NULL,                 -- data URL (resized in the browser)
  signature MEDIUMTEXT NULL,            -- data URL
  default_terms TEXT NULL,
  default_notes TEXT NULL,
  default_due_days SMALLINT UNSIGNED NOT NULL DEFAULT 15,
  numbering LONGTEXT NULL,              -- JSON {prefix:{tax_invoice:"TX",…}, pad:3, fy:"long"|"short"}
  round_off TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_inv_owner (owner_role, owner_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS inv_customers (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  owner_role VARCHAR(16) NOT NULL,
  owner_id INT UNSIGNED NOT NULL,
  name VARCHAR(190) NOT NULL,
  gstin VARCHAR(15) NOT NULL DEFAULT '',
  pan VARCHAR(10) NOT NULL DEFAULT '',
  mobile VARCHAR(20) NOT NULL DEFAULT '',
  email VARCHAR(150) NOT NULL DEFAULT '',
  state_code CHAR(2) NOT NULL DEFAULT '',
  billing_address TEXT NULL,
  shipping_address TEXT NULL,
  notes VARCHAR(255) NOT NULL DEFAULT '',
  is_deleted TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY ix_inv_cust_owner (owner_role, owner_id, is_deleted, name),
  KEY ix_inv_cust_mobile (owner_role, owner_id, mobile),
  KEY ix_inv_cust_gstin (owner_role, owner_id, gstin)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- The owner's own products/services (appear in the autocomplete forever).
CREATE TABLE IF NOT EXISTS inv_products (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  owner_role VARCHAR(16) NOT NULL,
  owner_id INT UNSIGNED NOT NULL,
  name VARCHAR(190) NOT NULL,
  description VARCHAR(255) NOT NULL DEFAULT '',
  hsn_sac VARCHAR(10) NOT NULL DEFAULT '',
  unit VARCHAR(12) NOT NULL DEFAULT 'pcs',
  rate DECIMAL(14,2) NOT NULL DEFAULT 0,
  gst_rate DECIMAL(5,2) NOT NULL DEFAULT 18,
  cess_rate DECIMAL(5,2) NOT NULL DEFAULT 0,
  is_service TINYINT(1) NOT NULL DEFAULT 0,
  catalog_id INT UNSIGNED NULL,
  times_used INT UNSIGNED NOT NULL DEFAULT 0,
  is_deleted TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY ix_inv_prod_owner (owner_role, owner_id, is_deleted, name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Global default catalog (HSN/SAC + GST reference). Seeded by db/seeds/088_invoicing_catalog.sql, editable in /admin/invoices/catalog.
CREATE TABLE IF NOT EXISTS inv_catalog (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(190) NOT NULL,
  name VARCHAR(190) NOT NULL,
  category VARCHAR(80) NOT NULL DEFAULT '',
  hsn_sac VARCHAR(10) NOT NULL DEFAULT '',
  gst_rate DECIMAL(5,2) NOT NULL DEFAULT 18,
  cess_rate DECIMAL(5,2) NOT NULL DEFAULT 0,
  unit VARCHAR(12) NOT NULL DEFAULT 'pcs',
  is_service TINYINT(1) NOT NULL DEFAULT 0,
  keywords VARCHAR(255) NOT NULL DEFAULT '',
  rate_as_of DATE NULL,
  verify TINYINT(1) NOT NULL DEFAULT 0,   -- 1 = not 100% sure of the rate, show "verify with your CA"
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_inv_catalog_slug (slug),
  KEY ix_inv_catalog_cat (is_active, category, name),
  KEY ix_inv_catalog_hsn (hsn_sac)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS inv_invoices (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  owner_role VARCHAR(16) NOT NULL,
  owner_id INT UNSIGNED NOT NULL,
  doc_type VARCHAR(20) NOT NULL DEFAULT 'tax_invoice',   -- tax_invoice|bill_of_supply|receipt_voucher|refund_voucher|credit_note|kacha
  status ENUM('draft','issued','cancelled') NOT NULL DEFAULT 'draft',
  invoice_no VARCHAR(40) NULL,                            -- NULL while draft
  fy VARCHAR(9) NOT NULL DEFAULT '',
  seq INT UNSIGNED NOT NULL DEFAULT 0,
  invoice_date DATE NOT NULL,
  due_date DATE NULL,
  customer_id INT UNSIGNED NULL,
  customer_name VARCHAR(190) NOT NULL DEFAULT '',
  customer_gstin VARCHAR(15) NOT NULL DEFAULT '',
  customer_pan VARCHAR(10) NOT NULL DEFAULT '',
  customer_mobile VARCHAR(20) NOT NULL DEFAULT '',
  customer_email VARCHAR(150) NOT NULL DEFAULT '',
  customer_state_code CHAR(2) NOT NULL DEFAULT '',
  billing_address TEXT NULL,
  shipping_address TEXT NULL,
  place_of_supply CHAR(2) NOT NULL DEFAULT '',
  seller_state_code CHAR(2) NOT NULL DEFAULT '',
  is_intra TINYINT(1) NOT NULL DEFAULT 1,                 -- 1 = CGST+SGST, 0 = IGST
  reverse_charge TINYINT(1) NOT NULL DEFAULT 0,
  subtotal DECIMAL(14,2) NOT NULL DEFAULT 0,              -- sum of qty × rate (items only)
  discount_total DECIMAL(14,2) NOT NULL DEFAULT 0,
  charges_total DECIMAL(14,2) NOT NULL DEFAULT 0,         -- taxable value of shipping/packing/other charges
  taxable_total DECIMAL(14,2) NOT NULL DEFAULT 0,
  cgst_total DECIMAL(14,2) NOT NULL DEFAULT 0,
  sgst_total DECIMAL(14,2) NOT NULL DEFAULT 0,
  igst_total DECIMAL(14,2) NOT NULL DEFAULT 0,
  cess_total DECIMAL(14,2) NOT NULL DEFAULT 0,
  round_off DECIMAL(6,2) NOT NULL DEFAULT 0,
  grand_total DECIMAL(14,2) NOT NULL DEFAULT 0,
  payment_method VARCHAR(20) NOT NULL DEFAULT '',          -- upi|card|cash|bank|cheque|credit|later
  payment_status ENUM('pending','partial','paid') NOT NULL DEFAULT 'pending',
  paid_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  notes TEXT NULL,
  terms TEXT NULL,
  template VARCHAR(32) NOT NULL DEFAULT '',                -- '' = owner's default design
  design_override LONGTEXT NULL,                           -- per-invoice design JSON
  seller_snapshot LONGTEXT NULL,                           -- business profile as it was when saved
  ref_invoice_id INT UNSIGNED NULL,                        -- credit/refund note → original invoice
  ref_reason VARCHAR(255) NOT NULL DEFAULT '',
  is_returned TINYINT(1) NOT NULL DEFAULT 0,
  is_deleted TINYINT(1) NOT NULL DEFAULT 0,
  deleted_at DATETIME NULL,
  issued_at DATETIME NULL,
  source VARCHAR(12) NOT NULL DEFAULT 'ui',                -- ui | api
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_inv_no (owner_role, owner_id, invoice_no),
  KEY ix_inv_list (owner_role, owner_id, is_deleted, status, invoice_date),
  KEY ix_inv_customer (customer_id),
  KEY ix_inv_ref (ref_invoice_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS inv_invoice_items (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  invoice_id INT UNSIGNED NOT NULL,
  sort_order SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  kind ENUM('item','charge') NOT NULL DEFAULT 'item',
  name VARCHAR(255) NOT NULL,
  description VARCHAR(255) NOT NULL DEFAULT '',
  hsn_sac VARCHAR(10) NOT NULL DEFAULT '',
  qty DECIMAL(14,3) NOT NULL DEFAULT 1,
  unit VARCHAR(12) NOT NULL DEFAULT 'pcs',
  rate DECIMAL(14,2) NOT NULL DEFAULT 0,
  disc_type ENUM('pct','amt') NOT NULL DEFAULT 'pct',
  disc_value DECIMAL(14,2) NOT NULL DEFAULT 0,
  gst_rate DECIMAL(5,2) NOT NULL DEFAULT 0,
  cess_rate DECIMAL(5,2) NOT NULL DEFAULT 0,
  gross DECIMAL(14,2) NOT NULL DEFAULT 0,
  discount DECIMAL(14,2) NOT NULL DEFAULT 0,
  taxable DECIMAL(14,2) NOT NULL DEFAULT 0,
  cgst DECIMAL(14,2) NOT NULL DEFAULT 0,
  sgst DECIMAL(14,2) NOT NULL DEFAULT 0,
  igst DECIMAL(14,2) NOT NULL DEFAULT 0,
  cess DECIMAL(14,2) NOT NULL DEFAULT 0,
  total DECIMAL(14,2) NOT NULL DEFAULT 0,
  product_id INT UNSIGNED NULL,
  catalog_id INT UNSIGNED NULL,
  KEY ix_inv_item_invoice (invoice_id, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS inv_payments (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  invoice_id INT UNSIGNED NOT NULL,
  owner_role VARCHAR(16) NOT NULL,
  owner_id INT UNSIGNED NOT NULL,
  amount DECIMAL(14,2) NOT NULL,
  method VARCHAR(20) NOT NULL DEFAULT 'cash',
  paid_on DATE NOT NULL,
  reference VARCHAR(120) NOT NULL DEFAULT '',
  note VARCHAR(255) NOT NULL DEFAULT '',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_inv_pay_invoice (invoice_id),
  KEY ix_inv_pay_owner (owner_role, owner_id, paid_on)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS inv_designs (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  owner_role VARCHAR(16) NOT NULL,
  owner_id INT UNSIGNED NOT NULL,
  template VARCHAR(32) NOT NULL DEFAULT 'modern',
  settings LONGTEXT NULL,                 -- JSON of src/features/invoicing/types.ts → Design
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_inv_design (owner_role, owner_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS inv_audit (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  owner_role VARCHAR(16) NOT NULL,
  owner_id INT UNSIGNED NOT NULL,
  invoice_id INT UNSIGNED NULL,
  action VARCHAR(40) NOT NULL,            -- issued|edited|cancelled|trashed|restored|payment_added|payment_removed|shared|returned|…
  actor_role VARCHAR(16) NOT NULL DEFAULT '',
  actor_id INT UNSIGNED NOT NULL DEFAULT 0,
  summary VARCHAR(255) NOT NULL DEFAULT '',
  detail LONGTEXT NULL,                   -- JSON (reason, before/after totals…)
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_inv_audit_invoice (invoice_id, created_at),
  KEY ix_inv_audit_owner (owner_role, owner_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS inv_share_tokens (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  invoice_id INT UNSIGNED NOT NULL,
  owner_role VARCHAR(16) NOT NULL,
  owner_id INT UNSIGNED NOT NULL,
  token CHAR(32) NOT NULL,
  is_revoked TINYINT(1) NOT NULL DEFAULT 0,
  views INT UNSIGNED NOT NULL DEFAULT 0,
  last_viewed_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_inv_token (token),
  KEY ix_inv_token_invoice (invoice_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Per owner, per type, per financial year running number. Incremented inside the issuing transaction.
CREATE TABLE IF NOT EXISTS inv_counters (
  owner_role VARCHAR(16) NOT NULL,
  owner_id INT UNSIGNED NOT NULL,
  doc_type VARCHAR(20) NOT NULL,
  fy VARCHAR(9) NOT NULL,
  last_no INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (owner_role, owner_id, doc_type, fy)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- API keys for the invoicing API (used by src/app/api/invoicing/**). Only the SHA-256 hash is stored.
CREATE TABLE IF NOT EXISTS inv_api_keys (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  owner_role VARCHAR(16) NOT NULL,
  owner_id INT UNSIGNED NOT NULL,
  name VARCHAR(80) NOT NULL DEFAULT '',
  key_prefix VARCHAR(12) NOT NULL,
  key_hash CHAR(64) NOT NULL,
  scopes VARCHAR(120) NOT NULL DEFAULT 'read,write',
  is_revoked TINYINT(1) NOT NULL DEFAULT 0,
  last_used_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_inv_key_hash (key_hash),
  KEY ix_inv_key_owner (owner_role, owner_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
