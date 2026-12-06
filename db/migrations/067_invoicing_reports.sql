-- Invoicing dashboard + reports + recurring (additive; builds on 066_invoicing.sql). Docs: docs/modules/invoicing-reports.md

-- Saved filter presets for "All bills". `query` is the URL query string of the filters (without page/sort).
CREATE TABLE IF NOT EXISTS inv_filter_presets (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  owner_role VARCHAR(16) NOT NULL,
  owner_id INT UNSIGNED NOT NULL,
  name VARCHAR(60) NOT NULL,
  query VARCHAR(1000) NOT NULL DEFAULT '',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_inv_preset_owner (owner_role, owner_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Reminder log (email / WhatsApp) — shows "reminded 2× · last 3 days ago" and stops accidental spamming.
CREATE TABLE IF NOT EXISTS inv_reminders (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  invoice_id INT UNSIGNED NOT NULL,
  owner_role VARCHAR(16) NOT NULL,
  owner_id INT UNSIGNED NOT NULL,
  channel VARCHAR(12) NOT NULL DEFAULT 'email',   -- email | whatsapp
  sent TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_inv_rem_invoice (invoice_id, created_at),
  KEY ix_inv_rem_owner (owner_role, owner_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Recurring schedules. The invoice `template_invoice_id` is copied each time the schedule is due.
CREATE TABLE IF NOT EXISTS inv_recurring (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  owner_role VARCHAR(16) NOT NULL,
  owner_id INT UNSIGNED NOT NULL,
  template_invoice_id INT UNSIGNED NOT NULL,
  title VARCHAR(120) NOT NULL DEFAULT '',
  frequency ENUM('weekly','monthly','quarterly','yearly') NOT NULL DEFAULT 'monthly',
  start_date DATE NOT NULL,
  end_date DATE NULL,
  next_run DATE NOT NULL,
  mode ENUM('draft','issue') NOT NULL DEFAULT 'draft',
  due_days SMALLINT UNSIGNED NOT NULL DEFAULT 15,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  runs INT UNSIGNED NOT NULL DEFAULT 0,
  last_run_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY ix_inv_rec_owner (owner_role, owner_id, is_active),
  KEY ix_inv_rec_due (is_active, next_run)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- One row per generated occurrence: the UNIQUE key makes the script idempotent (running it twice never double-bills).
CREATE TABLE IF NOT EXISTS inv_recurring_runs (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  recurring_id INT UNSIGNED NOT NULL,
  run_date DATE NOT NULL,
  invoice_id INT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_inv_rec_run (recurring_id, run_date),
  KEY ix_inv_rec_run_invoice (invoice_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
