-- MLM member experience: advanced profile, device sessions, dashboard videos (playlist + per-member progress) and ads.
-- Additive and idempotent. Members = m_vendor_list.id (legacy columns are never altered). Docs: docs/modules/mlm-member.md

CREATE TABLE IF NOT EXISTS mlm_member_profiles (
  member_id INT NOT NULL PRIMARY KEY,                 -- m_vendor_list.id
  display_name VARCHAR(80) NULL,
  headline VARCHAR(120) NULL,
  bio VARCHAR(500) NULL,
  avatar_url VARCHAR(255) NULL,
  banner_url VARCHAR(255) NULL,
  whatsapp VARCHAR(20) NULL,
  alt_mobile VARCHAR(20) NULL,
  socials VARCHAR(1200) NULL,                         -- JSON {instagram,youtube,facebook,linkedin,website}
  language VARCHAR(8) NOT NULL DEFAULT 'en',
  theme VARCHAR(10) NOT NULL DEFAULT 'dark',          -- dark | light | system
  show_photo TINYINT(1) NOT NULL DEFAULT 1,           -- visible to my downline
  show_name TINYINT(1) NOT NULL DEFAULT 1,
  show_city TINYINT(1) NOT NULL DEFAULT 1,
  show_phone TINYINT(1) NOT NULL DEFAULT 0,
  tree_visibility VARCHAR(12) NOT NULL DEFAULT 'downline', -- everyone | downline | sponsor | private
  notify_json VARCHAR(600) NULL,                      -- JSON of channel/topic switches
  card_design TEXT NULL,                              -- JSON of the ID card editor
  sessions_valid_after DATETIME NULL,                 -- "sign out everywhere" marker
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Devices signed in to /network (the JWT cookie is stateless; this table lets members see and revoke them).
CREATE TABLE IF NOT EXISTS mlm_member_sessions (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  member_id INT NOT NULL,
  session_key CHAR(64) NOT NULL,                      -- sha256 of the session cookie
  user_agent VARCHAR(255) NULL,
  ip VARCHAR(45) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  revoked_at DATETIME NULL,
  UNIQUE KEY uq_key (session_key),
  KEY idx_member (member_id, revoked_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Dashboard video series, in the order staff set. audience: all | leaders | new.
CREATE TABLE IF NOT EXISTS mlm_videos (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(60) NOT NULL,
  title VARCHAR(160) NOT NULL,
  summary VARCHAR(400) NULL,
  video_url VARCHAR(255) NOT NULL,
  poster_url VARCHAR(255) NULL,
  transcript TEXT NULL,                               -- captions / transcript shown under the player
  audience VARCHAR(10) NOT NULL DEFAULT 'all',
  sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_slug (slug),
  KEY idx_order (is_active, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS mlm_video_progress (
  member_id INT NOT NULL,
  video_id INT NOT NULL,
  position_sec INT NOT NULL DEFAULT 0,
  completed TINYINT(1) NOT NULL DEFAULT 0,
  first_watched_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  watched_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (member_id, video_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Ad slots on the member dashboard. kind: banner (image) | video. audience: all | leaders | new.
CREATE TABLE IF NOT EXISTS mlm_ads (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(60) NOT NULL,
  title VARCHAR(160) NOT NULL,
  kind VARCHAR(10) NOT NULL DEFAULT 'banner',
  image_url VARCHAR(255) NULL,
  video_url VARCHAR(255) NULL,
  link_url VARCHAR(500) NULL,
  cta VARCHAR(40) NULL,
  audience VARCHAR(10) NOT NULL DEFAULT 'all',
  starts_at DATETIME NULL,
  ends_at DATETIME NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  impressions INT NOT NULL DEFAULT 0,
  clicks INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_slug (slug),
  KEY idx_live (is_active, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Reference-profile fields: biometrics (Aadhaar / PAN are AES-GCM encrypted, only the last digits are kept in clear), signature, who-can-see settings.
ALTER TABLE mlm_member_profiles
  ADD COLUMN IF NOT EXISTS dob DATE NULL,
  ADD COLUMN IF NOT EXISTS aadhaar_enc VARCHAR(300) NULL,
  ADD COLUMN IF NOT EXISTS aadhaar_last4 CHAR(4) NULL,
  ADD COLUMN IF NOT EXISTS pan_enc VARCHAR(300) NULL,
  ADD COLUMN IF NOT EXISTS pan_last4 CHAR(4) NULL,
  ADD COLUMN IF NOT EXISTS signature_url VARCHAR(255) NULL,
  ADD COLUMN IF NOT EXISTS profile_visibility VARCHAR(12) NOT NULL DEFAULT 'everyone',  -- me | followers | everyone
  ADD COLUMN IF NOT EXISTS tag_permission VARCHAR(12) NOT NULL DEFAULT 'group',          -- group | everyone
  ADD COLUMN IF NOT EXISTS show_email TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS allow_follow TINYINT(1) NOT NULL DEFAULT 1;

-- Transfer-ownership and delete-account REQUESTS. Nothing is destroyed here: staff approve in Admin → MLM videos & ads → Account requests;
-- an approved delete only schedules the clean-up 15 days out (same retention rule as leaving a program, docs/modules/programs.md).
CREATE TABLE IF NOT EXISTS mlm_member_requests (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  member_id INT NOT NULL,
  kind VARCHAR(12) NOT NULL,                          -- transfer | delete
  note VARCHAR(600) NULL,
  new_owner_email VARCHAR(120) NULL,                  -- transfer only
  status VARCHAR(12) NOT NULL DEFAULT 'pending',      -- pending | approved | rejected | cancelled
  staff_note VARCHAR(300) NULL,
  purge_after DATETIME NULL,
  decided_by INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  decided_at DATETIME NULL,
  KEY idx_member (member_id, status),
  KEY idx_status (status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
