-- Staff & partner-staff platform v2 (STF), part 2: recorded staff chat, case notes, follow-ups, scheduled messages, escalation, scoring, accountability.
-- Additive and idempotent. Customer↔staff chat keeps living in sky_chat_threads / sky_chat_messages (already recorded); this adds what sits around it.

-- ── Staff ↔ staff channels (recorded: messages are never edited or deleted) ──────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sky_staff_channels (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  kind            ENUM('dm','group','team','escalation') NOT NULL DEFAULT 'group',
  name            VARCHAR(120) NULL,
  dm_key          VARCHAR(40)  NULL,                  -- "<low id>:<high id>" so a pair of people share exactly one DM
  subject_type    VARCHAR(30)  NULL,                  -- chat_thread | request | loan | user | lead …  (what an escalation channel is about)
  subject_id      VARCHAR(64)  NULL,
  created_by      INT          NULL,
  created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  closed_at       DATETIME     NULL,
  last_message_at DATETIME     NULL,
  UNIQUE KEY uq_channel_dm (dm_key),
  KEY idx_channel_subject (subject_type, subject_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_staff_channel_members (
  channel_id        INT      NOT NULL,
  user_id           INT      NOT NULL,
  last_read_msg_id  INT      NOT NULL DEFAULT 0,
  muted             TINYINT(1) NOT NULL DEFAULT 0,
  joined_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (channel_id, user_id),
  KEY idx_chm_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_staff_messages (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  channel_id  INT          NOT NULL,
  sender_id   INT          NULL,
  kind        ENUM('text','system','handoff') NOT NULL DEFAULT 'text',
  body        TEXT         NOT NULL,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_sm_channel (channel_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── Case notes for future interactions: tied to the customer (role + id, or a guest token) AND optionally the conversation they were written in. ──
CREATE TABLE IF NOT EXISTS sky_case_notes (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  member_role   VARCHAR(20)  NULL,
  member_id     INT          NULL,
  guest_token   VARCHAR(40)  NULL,
  subject_type  VARCHAR(30)  NULL,                    -- chat_thread | request | loan | …
  subject_id    VARCHAR(64)  NULL,
  body          VARCHAR(2000) NOT NULL,
  tags          VARCHAR(160) NULL,                    -- csv
  pinned        TINYINT(1)   NOT NULL DEFAULT 0,
  staff_id      INT          NULL,
  staff_name    VARCHAR(120) NULL,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_cn_member (member_role, member_id),
  KEY idx_cn_guest (guest_token),
  KEY idx_cn_subject (subject_type, subject_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_followups (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  staff_id      INT          NOT NULL,
  member_role   VARCHAR(20)  NULL,
  member_id     INT          NULL,
  subject_type  VARCHAR(30)  NULL,
  subject_id    VARCHAR(64)  NULL,
  note          VARCHAR(500) NOT NULL,
  due_at        DATETIME     NOT NULL,
  status        ENUM('open','done','dropped') NOT NULL DEFAULT 'open',
  reminded_at   DATETIME     NULL,
  done_at       DATETIME     NULL,
  created_by    INT          NULL,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_fu_staff (staff_id, status, due_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Message timing: "send later" into a live-chat thread (sent by the staff.scheduled job; sender shows as the staff member).
CREATE TABLE IF NOT EXISTS sky_scheduled_messages (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  thread_id   INT          NOT NULL,
  staff_id    INT          NOT NULL,
  body        VARCHAR(2000) NOT NULL,
  send_at     DATETIME     NOT NULL,
  status      ENUM('pending','sent','cancelled','failed') NOT NULL DEFAULT 'pending',
  sent_at     DATETIME     NULL,
  error       VARCHAR(200) NULL,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_sched_due (status, send_at),
  KEY idx_sched_thread (thread_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── Escalations & questions: lower → upper ("raise"), upper → lower ("ask"). Taking over re-assigns the chat/loan/request. ────────────
CREATE TABLE IF NOT EXISTS sky_escalations (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  direction     ENUM('up','ask') NOT NULL DEFAULT 'up',
  subject_type  VARCHAR(30)  NULL,                    -- chat_thread | request | loan | staff | other
  subject_id    VARCHAR(64)  NULL,
  from_staff    INT          NOT NULL,
  to_staff      INT          NOT NULL,
  reason        VARCHAR(600) NOT NULL,
  context       TEXT         NULL,                    -- handoff context: last messages, notes, customer summary
  status        ENUM('open','accepted','taken_over','answered','resolved','declined') NOT NULL DEFAULT 'open',
  response      VARCHAR(800) NULL,
  channel_id    INT          NULL,
  auto_raised   TINYINT(1)   NOT NULL DEFAULT 0,      -- raised by the SLA sweep, not by a person
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  resolved_at   DATETIME     NULL,
  KEY idx_esc_to (to_staff, status),
  KEY idx_esc_from (from_staff, status),
  KEY idx_esc_subject (subject_type, subject_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── Reviews & scoring ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
-- customer = rated by the person served (via a one-time link), internal = by a superior, qa = quality audit of a recorded conversation.
CREATE TABLE IF NOT EXISTS sky_agent_reviews (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  kind           ENUM('customer','internal','qa') NOT NULL DEFAULT 'customer',
  staff_id       INT          NOT NULL,
  subject_type   VARCHAR(30)  NULL,
  subject_id     VARCHAR(64)  NULL,
  rating         TINYINT      NULL,                   -- 1..5
  comment        VARCHAR(800) NULL,
  reviewer_role  VARCHAR(20)  NULL,
  reviewer_id    INT          NULL,
  token_hash     CHAR(64)     NULL,                   -- customer link: sha256 of the token (the token itself is never stored)
  member_role    VARCHAR(20)  NULL,
  member_id      INT          NULL,
  status         ENUM('pending','submitted') NOT NULL DEFAULT 'submitted',
  created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  submitted_at   DATETIME     NULL,
  UNIQUE KEY uq_review_token (token_hash),
  KEY idx_review_staff (staff_id, kind, submitted_at),
  KEY idx_review_subject (subject_type, subject_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_score_weights (
  metric_key   VARCHAR(30)  NOT NULL PRIMARY KEY,
  label        VARCHAR(80)  NOT NULL,
  description  VARCHAR(300) NULL,
  weight       DECIMAL(5,2) NOT NULL DEFAULT 10,
  target_value DECIMAL(10,2) NULL,                    -- "good" level: minutes for time metrics, % for rates
  enabled      TINYINT(1)   NOT NULL DEFAULT 1,
  sort_order   INT          NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_agent_scores (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  staff_id     INT          NOT NULL,
  period       CHAR(7)      NOT NULL,                 -- YYYY-MM
  own_score    DECIMAL(5,2) NULL,                     -- the person's own work
  team_score   DECIMAL(5,2) NULL,                     -- average of their reports (managers)
  score        DECIMAL(5,2) NULL,                     -- the standing: own blended with team
  metrics      TEXT         NULL,                     -- JSON { key: {value, score, n} }
  at_risk      TINYINT(1)   NOT NULL DEFAULT 0,
  computed_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_score (staff_id, period),
  KEY idx_score_period (period, score)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_badges (
  badge_key    VARCHAR(30)  NOT NULL PRIMARY KEY,
  label        VARCHAR(80)  NOT NULL,
  description  VARCHAR(250) NULL,
  rule_type    ENUM('min_score','top_n','min_csat','min_reviews') NOT NULL DEFAULT 'min_score',
  rule_value   DECIMAL(6,2) NOT NULL DEFAULT 80,
  tone         VARCHAR(12)  NOT NULL DEFAULT 'brand',
  is_active    TINYINT(1)   NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_staff_badges (
  staff_id     INT          NOT NULL,
  badge_key    VARCHAR(30)  NOT NULL,
  period       CHAR(7)      NOT NULL,
  awarded_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (staff_id, badge_key, period)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_position_targets (
  position_id  INT          NOT NULL,
  metric_key   VARCHAR(30)  NOT NULL,
  target_value DECIMAL(10,2) NOT NULL,
  PRIMARY KEY (position_id, metric_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── Accountability: warnings / probation / improvement plans, and position changes that need a higher approver ──────────────────────
CREATE TABLE IF NOT EXISTS sky_staff_warnings (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  staff_id      INT          NOT NULL,
  kind          ENUM('warning','probation','pip') NOT NULL DEFAULT 'warning',
  reason        VARCHAR(600) NOT NULL,
  plan          VARCHAR(1000) NULL,                   -- PIP: what must improve, by when
  due_date      DATE         NULL,
  status        ENUM('open','met','failed','withdrawn') NOT NULL DEFAULT 'open',
  raised_by     INT          NULL,
  source        VARCHAR(30)  NOT NULL DEFAULT 'manual',   -- manual | score | team_score | sla
  outcome       VARCHAR(300) NULL,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  closed_at     DATETIME     NULL,
  KEY idx_warn_staff (staff_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_staff_changes (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  staff_id      INT          NOT NULL,
  action        ENUM('promote','demote','suspend','reinstate','move') NOT NULL,
  to_position_id INT         NULL,
  to_reports_to INT          NULL,
  reason        VARCHAR(600) NOT NULL,
  requested_by  INT          NOT NULL,
  status        ENUM('pending','approved','rejected','cancelled') NOT NULL DEFAULT 'pending',
  decided_by    INT          NULL,
  decided_at    DATETIME     NULL,
  decision_note VARCHAR(400) NULL,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_chg_status (status, created_at),
  KEY idx_chg_staff (staff_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Loan-agent work: who claimed which application and what commission it earns (rate comes from the staff type, amount from the disbursed loan).
CREATE TABLE IF NOT EXISTS sky_staff_commissions (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  staff_id      INT          NOT NULL,
  ref_type      VARCHAR(20)  NOT NULL DEFAULT 'loan',
  ref_id        INT          NOT NULL,
  base_amount   DECIMAL(14,2) NOT NULL DEFAULT 0,
  pct           DECIMAL(5,2) NOT NULL DEFAULT 0,
  amount        DECIMAL(14,2) NOT NULL DEFAULT 0,
  status        ENUM('accrued','approved','paid','void') NOT NULL DEFAULT 'accrued',
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_comm_ref (ref_type, ref_id),
  KEY idx_comm_staff (staff_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
