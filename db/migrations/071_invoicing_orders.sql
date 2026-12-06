-- Invoicing v2: bills from existing orders + richer customers. Additive only (own inv_* tables).

-- Which order(s) a bill covers. One bill can merge several orders (same customer); an order is billed once unless the owner confirms a re-bill.
CREATE TABLE IF NOT EXISTS inv_invoice_orders (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  invoice_id INT UNSIGNED NOT NULL,
  owner_role VARCHAR(16) NOT NULL,
  owner_id INT UNSIGNED NOT NULL,
  order_id INT UNSIGNED NOT NULL,            -- order_list.id
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_inv_order_link (invoice_id, order_id),
  KEY ix_inv_order_owner (owner_role, owner_id, order_id),
  KEY ix_inv_order_invoice (invoice_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Customers: every field editable.
ALTER TABLE inv_customers
  ADD COLUMN IF NOT EXISTS business_name VARCHAR(190) NOT NULL DEFAULT '' AFTER name,
  ADD COLUMN IF NOT EXISTS tags VARCHAR(255) NOT NULL DEFAULT '' AFTER notes,
  ADD COLUMN IF NOT EXISTS credit_limit DECIMAL(14,2) NULL AFTER tags,
  ADD COLUMN IF NOT EXISTS payment_terms_days SMALLINT UNSIGNED NULL AFTER credit_limit,
  ADD COLUMN IF NOT EXISTS birthday DATE NULL AFTER payment_terms_days,
  ADD COLUMN IF NOT EXISTS anniversary DATE NULL AFTER birthday,
  ADD COLUMN IF NOT EXISTS preferred_template VARCHAR(32) NOT NULL DEFAULT '' AFTER anniversary,
  ADD COLUMN IF NOT EXISTS source VARCHAR(12) NOT NULL DEFAULT 'bill' AFTER preferred_template;   -- bill|manual|import|order|lead

-- Extra shipping addresses per customer (billing + default shipping stay on inv_customers).
CREATE TABLE IF NOT EXISTS inv_customer_addresses (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  customer_id INT UNSIGNED NOT NULL,
  owner_role VARCHAR(16) NOT NULL,
  owner_id INT UNSIGNED NOT NULL,
  label VARCHAR(60) NOT NULL DEFAULT '',
  address TEXT NOT NULL,
  state_code CHAR(2) NOT NULL DEFAULT '',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_inv_addr_customer (customer_id),
  KEY ix_inv_addr_owner (owner_role, owner_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
