-- Contact privacy + recorded business-to-business chat (docs/modules/privacy.md). Additive only; safe to re-run.
-- Parties are (role, id): entrepreneur = eb_vendor_list, vendor = vendor_list, retailer = b_vendor_list,
-- network = m_vendor_list, franchise = f_distributor_list, customer = client_list, admin = users (staff).

-- Per-business privacy choices. No row = defaults (hidden from directories, public contact off, urgent calls allowed).
CREATE TABLE IF NOT EXISTS sky_privacy_prefs (
  user_role              VARCHAR(20) NOT NULL,
  user_id                INT         NOT NULL,
  directory_visibility   ENUM('public','members_only','hidden') NOT NULL DEFAULT 'hidden',
  public_contact         TINYINT(1)  NOT NULL DEFAULT 0,
  allow_downline_contact TINYINT(1)  NOT NULL DEFAULT 0,
  urgent_calls           TINYINT(1)  NOT NULL DEFAULT 1,
  updated_at             DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_role, user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Audit trail of every time a customer asked for a business's phone ("URGENT call") or a Sky call-back.
CREATE TABLE IF NOT EXISTS sky_contact_reveals (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  viewer_role VARCHAR(20)  NOT NULL,
  viewer_id   INT          NOT NULL,
  target_role VARCHAR(20)  NOT NULL,
  target_id   INT          NOT NULL,
  channel     ENUM('phone','callback') NOT NULL DEFAULT 'phone',
  reason      VARCHAR(300) NOT NULL,
  context     VARCHAR(80)  NULL,
  ip          VARCHAR(64)  NULL,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_reveal_viewer (viewer_role, viewer_id, created_at),
  KEY idx_reveal_target (target_role, target_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One conversation between two parties about one thing (context_type/ref: direct, supply:<connection>, seller:<id>, product:<id>, order:<code>).
CREATE TABLE IF NOT EXISTS biz_threads (
  id                   INT AUTO_INCREMENT PRIMARY KEY,
  a_role               VARCHAR(20)  NOT NULL,
  a_id                 INT          NOT NULL,
  b_role               VARCHAR(20)  NOT NULL,
  b_id                 INT          NOT NULL,
  context_type         VARCHAR(20)  NOT NULL DEFAULT 'direct',
  context_ref          VARCHAR(60)  NOT NULL DEFAULT '',
  context_label        VARCHAR(160) NULL,
  status               ENUM('open','closed') NOT NULL DEFAULT 'open',
  staff_joined         TINYINT(1)   NOT NULL DEFAULT 0,
  flags                INT          NOT NULL DEFAULT 0,
  created_by_role      VARCHAR(20)  NOT NULL,
  created_by_id        INT          NOT NULL,
  last_message_at      DATETIME     NULL,
  last_message_preview VARCHAR(160) NULL,
  created_at           DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_biz_thread (a_role, a_id, b_role, b_id, context_type, context_ref),
  KEY idx_biz_a (a_role, a_id, last_message_at),
  KEY idx_biz_b (b_role, b_id, last_message_at),
  KEY idx_biz_flags (flags, last_message_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- `body` is what people see (contact details already removed). `original_enc` keeps the text as typed (AES-GCM) for staff only.
CREATE TABLE IF NOT EXISTS biz_messages (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  thread_id    INT          NOT NULL,
  sender_role  VARCHAR(20)  NOT NULL,
  sender_id    INT          NOT NULL,
  body         TEXT         NOT NULL,
  original_enc MEDIUMTEXT   NULL,
  flagged      TINYINT(1)   NOT NULL DEFAULT 0,
  flag_reason  VARCHAR(120) NULL,
  attachments  TEXT         NULL,
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  read_at      DATETIME     NULL,
  KEY idx_biz_msg (thread_id, id),
  KEY idx_biz_msg_flag (flagged, id),
  CONSTRAINT fk_biz_msg_thread FOREIGN KEY (thread_id) REFERENCES biz_threads (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Per-person state in a thread: mute, typing, last seen.
CREATE TABLE IF NOT EXISTS biz_thread_members (
  thread_id    INT         NOT NULL,
  party_role   VARCHAR(20) NOT NULL,
  party_id     INT         NOT NULL,
  muted        TINYINT(1)  NOT NULL DEFAULT 0,
  typing_at    DATETIME    NULL,
  last_seen_at DATETIME    NULL,
  PRIMARY KEY (thread_id, party_role, party_id),
  CONSTRAINT fk_biz_member_thread FOREIGN KEY (thread_id) REFERENCES biz_threads (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS biz_blocks (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  blocker_role VARCHAR(20)  NOT NULL,
  blocker_id   INT          NOT NULL,
  blocked_role VARCHAR(20)  NOT NULL,
  blocked_id   INT          NOT NULL,
  reason       VARCHAR(300) NULL,
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_biz_block (blocker_role, blocker_id, blocked_role, blocked_id),
  KEY idx_biz_blocked (blocked_role, blocked_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS biz_reports (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  thread_id     INT          NOT NULL,
  message_id    INT          NULL,
  reporter_role VARCHAR(20)  NOT NULL,
  reporter_id   INT          NOT NULL,
  reason        VARCHAR(300) NOT NULL,
  status        ENUM('open','reviewed','dismissed') NOT NULL DEFAULT 'open',
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_biz_report (status, created_at),
  CONSTRAINT fk_biz_report_thread FOREIGN KEY (thread_id) REFERENCES biz_threads (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Existing storefronts keep showing to shoppers who are signed in; Sky-featured ones stay public (home feed). New businesses start hidden.
INSERT IGNORE INTO sky_privacy_prefs (user_role, user_id, directory_visibility)
SELECT 'entrepreneur', e.id, IF(e.is_featured = 1, 'public', 'members_only')
FROM eb_vendor_list e WHERE EXISTS (SELECT 1 FROM user_websites w WHERE w.user_id = e.id AND w.is_published = 1);

-- The supply network's connection chat now lives in biz_threads/biz_messages (recorded, moderated). Copy what is already there once.
INSERT IGNORE INTO biz_threads (a_role, a_id, b_role, b_id, context_type, context_ref, context_label, created_by_role, created_by_id, last_message_at)
SELECT c.from_role, c.from_id, c.to_role, c.to_id, 'supply', CAST(c.id AS CHAR), 'Supply connection', c.from_role, c.from_id,
       (SELECT MAX(m.created_at) FROM sky_supply_messages m WHERE m.connection_id = c.id)
FROM sky_supply_connections c WHERE EXISTS (SELECT 1 FROM sky_supply_messages m WHERE m.connection_id = c.id);

INSERT INTO biz_messages (thread_id, sender_role, sender_id, body, created_at, read_at)
SELECT t.id, m.sender_role, m.sender_id, m.body, m.created_at, m.read_at
FROM sky_supply_messages m
JOIN biz_threads t ON t.context_type = 'supply' AND t.context_ref COLLATE utf8mb4_unicode_ci = CAST(m.connection_id AS CHAR) COLLATE utf8mb4_unicode_ci
WHERE NOT EXISTS (SELECT 1 FROM biz_messages x WHERE x.thread_id = t.id)
ORDER BY m.id;

UPDATE biz_threads t
SET last_message_preview = (SELECT LEFT(x.body, 160) FROM biz_messages x WHERE x.thread_id = t.id ORDER BY x.id DESC LIMIT 1)
WHERE t.context_type = 'supply' AND t.last_message_preview IS NULL;
