-- Enquiries from /partner (seller, distributor, franchise, OEM, investor…) and /support contact forms.
-- Listed and worked in Admin → Leads.
CREATE TABLE partner_leads (
  id INT(11) NOT NULL AUTO_INCREMENT,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(150) NOT NULL,
  phone VARCHAR(20) NULL,
  company VARCHAR(160) NULL,
  interest ENUM('seller','distributor','franchise','white_label','affiliate','investor','support','other') NOT NULL DEFAULT 'other',
  message TEXT NULL,
  status ENUM('new','contacted','closed') NOT NULL DEFAULT 'new',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_leads_status (status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
