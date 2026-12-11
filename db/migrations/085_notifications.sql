-- Notifications & messages for every panel (workstream NT). Docs: docs/modules/notifications.md
-- Extends the app-support inbox (078 sky_notifications) — nothing is dropped or renamed, push.ts keeps working.

ALTER TABLE sky_notifications
  ADD COLUMN IF NOT EXISTS kind         VARCHAR(30)  NULL AFTER topic,                  -- finer type inside a topic (order, stock, return…) for icons/colours
  ADD COLUMN IF NOT EXISTS dedupe_key   VARCHAR(120) NULL AFTER link,                   -- same key + still unread → one row, updated (chat bursts)
  ADD COLUMN IF NOT EXISTS repeat_count SMALLINT UNSIGNED NOT NULL DEFAULT 1 AFTER dedupe_key,
  ADD COLUMN IF NOT EXISTS template_key VARCHAR(80)  NULL AFTER repeat_count,
  ADD COLUMN IF NOT EXISTS broadcast_id INT UNSIGNED NULL AFTER template_key,
  ADD COLUMN IF NOT EXISTS importance   ENUM('normal','high') NOT NULL DEFAULT 'normal' AFTER broadcast_id,
  ADD COLUMN IF NOT EXISTS updated_at   DATETIME NULL AFTER created_at;
ALTER TABLE sky_notifications ADD INDEX IF NOT EXISTS idx_notif_dedupe (user_role, user_id, dedupe_key);
ALTER TABLE sky_notifications ADD INDEX IF NOT EXISTS idx_notif_topic (user_role, user_id, topic, id);
ALTER TABLE sky_notifications ADD INDEX IF NOT EXISTS idx_notif_broadcast (broadcast_id);
ALTER TABLE sky_notifications ADD INDEX IF NOT EXISTS idx_notif_created (created_at);

-- Topics: label + default channels + admin kill switch. `locked` topics (security/account) cannot be switched off.
CREATE TABLE IF NOT EXISTS sky_notification_topics (
  topic            VARCHAR(30)  NOT NULL PRIMARY KEY,
  label            VARCHAR(80)  NOT NULL,
  description      VARCHAR(255) NOT NULL DEFAULT '',
  sort_order       SMALLINT     NOT NULL DEFAULT 0,
  is_enabled       TINYINT(1)   NOT NULL DEFAULT 1,   -- kill switch: 0 = nothing is sent for this topic
  locked           TINYINT(1)   NOT NULL DEFAULT 0,   -- members cannot turn it off and admin cannot kill it
  def_push         TINYINT(1)   NOT NULL DEFAULT 1,
  def_email        TINYINT(1)   NOT NULL DEFAULT 0,
  def_whatsapp     TINYINT(1)   NOT NULL DEFAULT 0,
  def_sms          TINYINT(1)   NOT NULL DEFAULT 0,
  updated_at       DATETIME     NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Global switches and tuning (channel on/off, quiet-hours default…): key → value.
CREATE TABLE IF NOT EXISTS sky_notification_settings (
  skey       VARCHAR(60)  NOT NULL PRIMARY KEY,
  svalue     VARCHAR(500) NOT NULL DEFAULT '',
  updated_at DATETIME     NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Wording per template key and language. Code carries the English defaults; a row here overrides them (and `is_enabled = 0` mutes that message).
CREATE TABLE IF NOT EXISTS sky_notification_templates (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  tpl_key       VARCHAR(80)  NOT NULL,                -- order.shipped, plan.expiring…
  lang          VARCHAR(8)   NOT NULL DEFAULT 'en',
  topic         VARCHAR(30)  NOT NULL DEFAULT 'general',
  title         VARCHAR(160) NOT NULL,                -- {{variables}} are replaced
  body          VARCHAR(500) NOT NULL DEFAULT '',
  link          VARCHAR(300) NOT NULL DEFAULT '',
  email_subject VARCHAR(200) NULL,
  description   VARCHAR(255) NOT NULL DEFAULT '',     -- when it is sent + variables available
  is_enabled    TINYINT(1)   NOT NULL DEFAULT 1,
  updated_by    INT UNSIGNED NULL,
  updated_at    DATETIME     NULL,
  UNIQUE KEY uq_tpl (tpl_key, lang)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A member's own choice per topic and channel (absent row = the topic default).
CREATE TABLE IF NOT EXISTS sky_notification_prefs (
  user_role  VARCHAR(20)  NOT NULL,
  user_id    INT UNSIGNED NOT NULL,
  topic      VARCHAR(30)  NOT NULL,
  channel    ENUM('push','email','whatsapp','sms') NOT NULL,
  enabled    TINYINT(1)   NOT NULL,
  updated_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_role, user_id, topic, channel)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Per-member options: quiet hours (IST), e-mail digest, language.
CREATE TABLE IF NOT EXISTS sky_notification_user (
  user_role   VARCHAR(20)  NOT NULL,
  user_id     INT UNSIGNED NOT NULL,
  quiet_start CHAR(5)      NULL,                      -- 'HH:MM' (India time); null = no quiet hours
  quiet_end   CHAR(5)      NULL,
  digest      ENUM('off','daily','weekly') NOT NULL DEFAULT 'off',
  lang        VARCHAR(8)   NOT NULL DEFAULT 'en',
  last_digest_at DATETIME  NULL,
  updated_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_role, user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Admin broadcasts (offers, announcements) to a segment.
CREATE TABLE IF NOT EXISTS sky_notification_broadcasts (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  title         VARCHAR(160) NOT NULL,
  body          VARCHAR(500) NOT NULL DEFAULT '',
  link          VARCHAR(300) NOT NULL DEFAULT '',
  topic         VARCHAR(30)  NOT NULL DEFAULT 'offers',
  importance    ENUM('normal','high') NOT NULL DEFAULT 'normal',
  channels      VARCHAR(60)  NOT NULL DEFAULT '',          -- extra channels besides the inbox: push,email,whatsapp,sms
  segment       TEXT         NOT NULL,                      -- JSON: {roles,plans,states,activeWithinDays,inactiveDays}
  status        ENUM('draft','scheduled','sending','sent','cancelled','failed') NOT NULL DEFAULT 'draft',
  scheduled_at  DATETIME     NULL,
  started_at    DATETIME     NULL,
  finished_at   DATETIME     NULL,
  audience_count INT UNSIGNED NOT NULL DEFAULT 0,
  sent_count    INT UNSIGNED NOT NULL DEFAULT 0,
  push_count    INT UNSIGNED NOT NULL DEFAULT 0,
  email_count   INT UNSIGNED NOT NULL DEFAULT 0,
  failed_count  INT UNSIGNED NOT NULL DEFAULT 0,
  cursor_role   VARCHAR(20)  NULL,                          -- chunked sending resumes after (role, id)
  cursor_id     INT UNSIGNED NOT NULL DEFAULT 0,
  created_by    INT UNSIGNED NULL,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_bc_status (status, scheduled_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One row per delivery attempt on a non-inbox channel (and per suppressed notification).
CREATE TABLE IF NOT EXISTS sky_notification_log (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  notification_id INT UNSIGNED NULL,
  broadcast_id    INT UNSIGNED NULL,
  user_role       VARCHAR(20)  NOT NULL,
  user_id         INT UNSIGNED NOT NULL,
  topic           VARCHAR(30)  NOT NULL DEFAULT 'general',
  channel         ENUM('inbox','push','email','whatsapp','sms') NOT NULL,
  status          ENUM('queued','sent','failed','skipped','suppressed') NOT NULL,
  reason          VARCHAR(200) NULL,
  title           VARCHAR(160) NULL,
  created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  sent_at         DATETIME     NULL,
  KEY idx_log_when (created_at),
  KEY idx_log_status (status, channel, id),
  KEY idx_log_user (user_role, user_id, id),
  KEY idx_log_notif (notification_id),
  KEY idx_log_bc (broadcast_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Seller Hub bell moved onto the shared inbox: carry the old feed across once (seller_role = 'vendor' | 'retailer').
INSERT INTO sky_notifications (user_role, user_id, topic, kind, title, body, link, read_at, created_at)
SELECT s.seller_role, s.seller_id,
       CASE s.kind WHEN 'order' THEN 'orders' WHEN 'return' THEN 'orders' WHEN 'stock' THEN 'stock' WHEN 'lead' THEN 'leads' WHEN 'ad' THEN 'offers'
                   WHEN 'compliance' THEN 'documents' WHEN 'msme' THEN 'documents' ELSE 'general' END,
       LEFT(s.kind, 30), LEFT(s.title, 160), LEFT(COALESCE(s.body, ''), 500), LEFT(COALESCE(s.link, ''), 300), s.read_at, s.created_at
FROM seller_notifications s
WHERE NOT EXISTS (SELECT 1 FROM sky_notifications n WHERE n.user_role = s.seller_role AND n.user_id = s.seller_id AND n.title = LEFT(s.title, 160) AND n.created_at = s.created_at);
