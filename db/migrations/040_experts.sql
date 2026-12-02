-- Experts: consultants people can book (business coaches, compliance guides, CAs, lawyers, marketers…).
-- Pages: /experts, /experts/[slug], /experts/bookings · Admin → Experts. Works for every signed-in role
-- (bookings store user_role + user_id, e.g. 'entrepreneur' + eb_vendor_list.id, 'customer' + client_list.id).

CREATE TABLE IF NOT EXISTS consultants (
  id INT(11) NOT NULL AUTO_INCREMENT,
  slug VARCHAR(120) NOT NULL,
  name VARCHAR(120) NOT NULL,
  photo VARCHAR(255) NULL,
  title VARCHAR(160) NOT NULL,
  type VARCHAR(40) NOT NULL COMMENT 'business_coach|compliance|ca_tax|legal|marketing|funding|tech|export|hr',
  bio TEXT NULL,
  provides TEXT NULL COMMENT 'JSON array of strings: what they help with',
  languages VARCHAR(160) NULL,
  city VARCHAR(80) NULL,
  years_experience SMALLINT NOT NULL DEFAULT 0,
  rating DECIMAL(2,1) NOT NULL DEFAULT 4.8,
  sessions_done INT(11) NOT NULL DEFAULT 0,
  free_first_session TINYINT(1) NOT NULL DEFAULT 1 COMMENT '1 = new users (see settings.free_consult_days) get their first session free',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT(11) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_consultants_slug (slug),
  KEY idx_consultants_type (type, is_active, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Where a consultant meets people and what an hour costs there. Only shown to signed-in users.
CREATE TABLE IF NOT EXISTS consultant_platforms (
  id INT(11) NOT NULL AUTO_INCREMENT,
  consultant_id INT(11) NOT NULL,
  platform ENUM('zoom','in_person','call','chat') NOT NULL,
  price_per_hour DECIMAL(10,2) NOT NULL DEFAULT 0,
  details VARCHAR(255) NULL COMMENT 'e.g. office address for in_person, hours for chat',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_consultant_platform (consultant_id, platform),
  CONSTRAINT fk_cp_consultant FOREIGN KEY (consultant_id) REFERENCES consultants (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS consultant_bookings (
  id INT(11) NOT NULL AUTO_INCREMENT,
  user_role VARCHAR(20) NOT NULL COMMENT 'session role: entrepreneur|customer|vendor|retailer|network|franchise',
  user_id INT(11) NOT NULL COMMENT 'id in that role''s table',
  user_name VARCHAR(150) NULL,
  user_email VARCHAR(150) NULL,
  contact_phone VARCHAR(20) NULL,
  consultant_id INT(11) NOT NULL,
  platform ENUM('zoom','in_person','call','chat') NOT NULL,
  scheduled_at DATETIME NOT NULL COMMENT 'IST wall-clock time',
  duration_min SMALLINT NOT NULL DEFAULT 60,
  topic VARCHAR(200) NOT NULL,
  notes TEXT NULL,
  price_quoted DECIMAL(10,2) NOT NULL DEFAULT 0,
  is_free TINYINT(1) NOT NULL DEFAULT 0,
  free_key VARCHAR(40) NULL COMMENT 'role:id while a free first session is held — UNIQUE, so one free session per person',
  status ENUM('requested','confirmed','done','cancelled') NOT NULL DEFAULT 'requested',
  staff_note VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NULL ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_bookings_free_key (free_key),
  KEY idx_bookings_user (user_role, user_id, scheduled_at),
  KEY idx_bookings_consultant (consultant_id, scheduled_at),
  KEY idx_bookings_status (status, scheduled_at),
  CONSTRAINT fk_cb_consultant FOREIGN KEY (consultant_id) REFERENCES consultants (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
