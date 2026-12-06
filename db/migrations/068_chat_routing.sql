-- Live chat routing: staff presence, bot messages, assignment, events, canned replies. Additive over 057_payments_support.sql.
-- Docs: docs/modules/support.md ("Live chat routing"). Logic: src/features/support/routing-core.ts (tested by scripts/chat-routing-test.mjs).

-- Who is on shift. A staff member is LIVE when status = 'online' AND last_seen is within 60 seconds (heartbeat every ~20 s).
CREATE TABLE IF NOT EXISTS staff_presence (
  staff_id         INT          NOT NULL PRIMARY KEY,               -- users.id (staff / admin)
  status           ENUM('online','away','offline') NOT NULL DEFAULT 'offline',
  last_seen        DATETIME     NULL,
  max_chats        TINYINT      NOT NULL DEFAULT 3,                 -- soft cap of open chats
  teams            VARCHAR(255) NOT NULL DEFAULT '',                -- comma list of sky_support_teams.team_key; empty = all teams
  last_assigned_at DATETIME     NULL,                               -- round-robin tie-break
  updated_at       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_staff_presence_live (status, last_seen)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Threads: queued status + routing columns.
ALTER TABLE sky_chat_threads
  MODIFY COLUMN status ENUM('open','assigned','closed','queued') NOT NULL DEFAULT 'queued',
  ADD COLUMN IF NOT EXISTS claimed TINYINT(1) NOT NULL DEFAULT 0,          -- staff explicitly picked it ("Pick") — never auto-moved while they're live
  ADD COLUMN IF NOT EXISTS overloaded TINYINT(1) NOT NULL DEFAULT 0,       -- assigned over the staff member's cap because everyone was full
  ADD COLUMN IF NOT EXISTS assigned_at DATETIME NULL,
  ADD COLUMN IF NOT EXISTS queue_since DATETIME NULL,
  ADD COLUMN IF NOT EXISTS first_staff_reply_at DATETIME NULL,
  ADD COLUMN IF NOT EXISTS callback_id INT NULL,                           -- sky_callback_requests.id created by the "nobody online" fallback
  ADD COLUMN IF NOT EXISTS chips_used TINYINT(1) NOT NULL DEFAULT 0,       -- the quick-reply chips were answered
  ADD COLUMN IF NOT EXISTS typing_member_at DATETIME NULL,
  ADD COLUMN IF NOT EXISTS typing_staff_at DATETIME NULL,
  ADD COLUMN IF NOT EXISTS member_read_msg_id INT NOT NULL DEFAULT 0,      -- last message the customer has seen
  ADD COLUMN IF NOT EXISTS staff_read_msg_id INT NOT NULL DEFAULT 0,       -- last message staff have seen (customer's "Seen")
  ADD COLUMN IF NOT EXISTS close_note VARCHAR(500) NULL,
  ADD COLUMN IF NOT EXISTS close_tag VARCHAR(40) NULL,
  ADD KEY idx_chat_assigned (assigned_admin, status),
  ADD KEY idx_chat_queue2 (status, queue_since);
UPDATE sky_chat_threads SET status = 'queued', queue_since = COALESCE(queue_since, created_at) WHERE status = 'open';

-- Messages: bot sender + quick-reply chips (JSON) on bot messages.
ALTER TABLE sky_chat_messages
  MODIFY COLUMN sender ENUM('member','staff','system','bot') NOT NULL,
  ADD COLUMN IF NOT EXISTS chips LONGTEXT NULL;

-- Audit trail of every routing decision.
CREATE TABLE IF NOT EXISTS sky_chat_events (
  id         INT         NOT NULL AUTO_INCREMENT PRIMARY KEY,
  thread_id  INT         NOT NULL,
  kind       VARCHAR(20) NOT NULL,       -- created queued assigned overloaded claimed transferred reassigned closed reopened callback topic
  staff_id   INT         NULL,
  detail     VARCHAR(255) NULL,
  created_at DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_chat_events (thread_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Editable bot texts. Placeholders: {{name}} {{n}} {{eta}}. `chips` = JSON [{"label","topic"}] shown as quick replies.
CREATE TABLE IF NOT EXISTS sky_chat_bot_messages (
  msg_key    VARCHAR(30) NOT NULL PRIMARY KEY,
  body       TEXT        NOT NULL,
  chips      LONGTEXT    NULL,
  sort_order INT         NOT NULL DEFAULT 0,
  is_active  TINYINT(1)  NOT NULL DEFAULT 1,
  updated_at DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Canned replies for staff.
CREATE TABLE IF NOT EXISTS sky_chat_canned (
  id         INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  title      VARCHAR(80)  NOT NULL,
  body       TEXT         NOT NULL,
  sort_order INT          NOT NULL DEFAULT 0,
  is_active  TINYINT(1)   NOT NULL DEFAULT 1,
  UNIQUE KEY uq_chat_canned_title (title)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
