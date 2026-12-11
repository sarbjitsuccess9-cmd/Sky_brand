-- AU: Automation, AI adapter, outbound webhooks, scheduler. Docs: docs/modules/automation.md
-- NOTE: `sky_events` is already the Engine growth-meeting table (045), so the event log here is `sky_auto_events`.
-- All additive; no legacy table is touched. Safe to re-run (IF NOT EXISTS).

-- Every business event ever emitted (emitEvent). `status`: pending → processing → processed | failed.
CREATE TABLE IF NOT EXISTS sky_auto_events (
  id            BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
  type          VARCHAR(80)  NOT NULL,                       -- dotted lowercase: order.paid, chat.message …
  payload       LONGTEXT     NULL,                           -- JSON
  actor_role    VARCHAR(20)  NULL,
  actor_id      INT          NULL,
  status        ENUM('pending','processing','processed','failed') NOT NULL DEFAULT 'pending',
  attempts      TINYINT      NOT NULL DEFAULT 0,
  matched       INT          NOT NULL DEFAULT 0,             -- how many rules matched
  error         VARCHAR(500) NULL,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  processed_at  DATETIME     NULL,
  KEY idx_ae_type (type, created_at),
  KEY idx_ae_status (status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- When → If → Then. `event_pattern` supports `*` (order.*, *.created, *). conditions = {match:"all"|"any", rules:[{field,op,value}]}.
-- actions = [{type, params}]. once_key = template (e.g. "{{payload.threadId}}"): the rule runs once per rendered value.
CREATE TABLE IF NOT EXISTS sky_automation_rules (
  id            INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  rule_key      VARCHAR(60)  NULL UNIQUE,                    -- stable key for seeded rules
  name          VARCHAR(160) NOT NULL,
  description   VARCHAR(500) NULL,
  enabled       TINYINT(1)   NOT NULL DEFAULT 0,
  event_pattern VARCHAR(120) NOT NULL,
  conditions    LONGTEXT     NULL,
  actions       LONGTEXT     NOT NULL,
  priority      INT          NOT NULL DEFAULT 100,           -- lower runs first
  once_key      VARCHAR(200) NULL,
  max_per_hour  INT          NULL,                           -- flood guard (NULL = unlimited)
  is_system     TINYINT(1)   NOT NULL DEFAULT 0,
  run_count     INT          NOT NULL DEFAULT 0,
  last_run_at   DATETIME     NULL,
  created_by    INT          NULL,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_ar_enabled (enabled, priority)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_automation_runs (
  id            BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
  rule_id       INT          NOT NULL,
  event_id      BIGINT       NULL,
  event_type    VARCHAR(80)  NULL,
  status        ENUM('ok','error','skipped','test','dry') NOT NULL DEFAULT 'ok',
  result        LONGTEXT     NULL,                           -- JSON: per-action outcome lines
  error         VARCHAR(500) NULL,
  once_value    VARCHAR(190) NULL,
  duration_ms   INT          NOT NULL DEFAULT 0,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_arun_rule (rule_id, created_at),
  KEY idx_arun_event (event_id),
  KEY idx_arun_once (rule_id, once_value)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- `delay` action: the rest of a rule's actions resume at run_at (processed by the scheduler).
CREATE TABLE IF NOT EXISTS sky_automation_scheduled (
  id            BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
  rule_id       INT          NOT NULL,
  event_id      BIGINT       NULL,
  resume_index  INT          NOT NULL,
  vars          LONGTEXT     NULL,                           -- ctx vars at the time of the delay (assigned staff, task id …)
  run_at        DATETIME     NOT NULL,
  status        ENUM('waiting','done','failed') NOT NULL DEFAULT 'waiting',
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_asch_due (status, run_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Output of `create_task` (staff follow-ups).
CREATE TABLE IF NOT EXISTS sky_automation_tasks (
  id            INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  title         VARCHAR(200) NOT NULL,
  body          VARCHAR(1000) NULL,
  link          VARCHAR(300) NULL,
  priority      ENUM('low','normal','high') NOT NULL DEFAULT 'normal',
  status        ENUM('open','done','dismissed') NOT NULL DEFAULT 'open',
  assigned_staff INT         NULL,                           -- users.id
  due_at        DATETIME     NULL,
  rule_id       INT          NULL,
  event_id      BIGINT       NULL,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  done_at       DATETIME     NULL,
  KEY idx_at_status (status, due_at),
  KEY idx_at_staff (assigned_staff, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Output of `add_tag` (entity_type: customer|entrepreneur|vendor|…|chat|request|order|enquiry).
CREATE TABLE IF NOT EXISTS sky_automation_tags (
  id            INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  entity_type   VARCHAR(30)  NOT NULL,
  entity_id     INT          NOT NULL,
  tag           VARCHAR(60)  NOT NULL,
  rule_id       INT          NULL,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_atag (entity_type, entity_id, tag)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Round-robin pointer for `assign_to_staff`.
CREATE TABLE IF NOT EXISTS sky_automation_rr (
  rr_key        VARCHAR(80)  NOT NULL PRIMARY KEY,
  last_staff_id INT          NOT NULL DEFAULT 0,
  updated_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

/* ── Outbound webhooks ─────────────────────────────────────────────────────────────── */
CREATE TABLE IF NOT EXISTS sky_webhook_endpoints (
  id            INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(120) NOT NULL,
  url           VARCHAR(500) NOT NULL,
  secret_enc    VARCHAR(400) NOT NULL,                       -- AES-GCM (features/gateways/crypto.ts); HMAC key for X-Sky-Signature
  event_pattern VARCHAR(200) NOT NULL DEFAULT '',            -- comma list of patterns to auto-send; empty = only when a rule's `webhook` action targets it
  enabled       TINYINT(1)   NOT NULL DEFAULT 1,
  fail_streak   INT          NOT NULL DEFAULT 0,
  last_status   VARCHAR(20)  NULL,
  last_at       DATETIME     NULL,
  created_by    INT          NULL,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_webhook_deliveries (
  id            BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
  endpoint_id   INT          NOT NULL,
  event_id      BIGINT       NULL,
  event_type    VARCHAR(80)  NOT NULL,
  body          LONGTEXT     NOT NULL,                       -- exact JSON that is signed + sent (PII-redacted)
  status        ENUM('pending','ok','failed','dead') NOT NULL DEFAULT 'pending',
  attempts      TINYINT      NOT NULL DEFAULT 0,
  next_attempt_at DATETIME   NULL,
  response_code INT          NULL,
  response_snippet VARCHAR(300) NULL,
  error         VARCHAR(300) NULL,
  duration_ms   INT          NULL,
  is_test       TINYINT(1)   NOT NULL DEFAULT 0,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_attempt_at DATETIME   NULL,
  KEY idx_wd_due (status, next_attempt_at),
  KEY idx_wd_ep (endpoint_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

/* ── AI adapter layer ──────────────────────────────────────────────────────────────── */
CREATE TABLE IF NOT EXISTS sky_ai_settings (
  setting_key   VARCHAR(60)  NOT NULL PRIMARY KEY,
  setting_value VARCHAR(500) NOT NULL DEFAULT '',
  updated_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Versioned prompt templates. The highest `version` with is_active = 1 for a prompt_key is used.
CREATE TABLE IF NOT EXISTS sky_ai_prompts (
  id            INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  prompt_key    VARCHAR(60)  NOT NULL,
  version       INT          NOT NULL DEFAULT 1,
  title         VARCHAR(160) NOT NULL,
  system_text   TEXT         NOT NULL,
  user_template TEXT         NOT NULL,                       -- {{vars}} filled by code
  max_tokens    INT          NOT NULL DEFAULT 400,
  is_active     TINYINT(1)   NOT NULL DEFAULT 1,
  note          VARCHAR(300) NULL,
  created_by    INT          NULL,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_prompt (prompt_key, version)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_ai_calls (
  id            BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
  purpose       VARCHAR(60)  NOT NULL,
  provider      VARCHAR(20)  NOT NULL,
  model         VARCHAR(80)  NULL,
  prompt_key    VARCHAR(60)  NULL,
  prompt_version INT         NULL,
  tokens_in     INT          NOT NULL DEFAULT 0,
  tokens_out    INT          NOT NULL DEFAULT 0,
  cost_inr      DECIMAL(10,4) NOT NULL DEFAULT 0,            -- estimate
  latency_ms    INT          NOT NULL DEFAULT 0,
  ok            TINYINT(1)   NOT NULL DEFAULT 0,
  error         VARCHAR(300) NULL,
  redactions    INT          NOT NULL DEFAULT 0,
  ref_type      VARCHAR(30)  NULL,
  ref_id        INT          NULL,
  staff_id      INT          NULL,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_aic_day (created_at),
  KEY idx_aic_ref (ref_type, ref_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Drafts the assistant wrote for staff (never sent by themselves; a person edits + sends).
CREATE TABLE IF NOT EXISTS sky_ai_drafts (
  id            INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  ref_type      VARCHAR(20)  NOT NULL,                       -- chat | request
  ref_id        INT          NOT NULL,
  draft         TEXT         NOT NULL,
  intent        VARCHAR(40)  NULL,
  confidence    DECIMAL(4,3) NULL,
  status        ENUM('new','used','dismissed') NOT NULL DEFAULT 'new',
  created_by    INT          NULL,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_aid_ref (ref_type, ref_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Auto-reply bookkeeping per chat thread (how many bot answers, hand-off).
CREATE TABLE IF NOT EXISTS sky_chat_ai_state (
  thread_id     INT          NOT NULL PRIMARY KEY,
  auto_replies  INT          NOT NULL DEFAULT 0,
  handed_off    TINYINT(1)   NOT NULL DEFAULT 0,
  last_confidence DECIMAL(4,3) NULL,
  last_intent   VARCHAR(40)  NULL,
  last_msg_id   INT          NOT NULL DEFAULT 0,
  updated_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

/* ── Scheduler ─────────────────────────────────────────────────────────────────────── */
CREATE TABLE IF NOT EXISTS sky_jobs (
  id            INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  job_key       VARCHAR(60)  NOT NULL UNIQUE,                -- matches a handler in features/automation/jobs.ts
  label         VARCHAR(160) NOT NULL,
  description   VARCHAR(400) NULL,
  every_minutes INT          NOT NULL DEFAULT 60,
  enabled       TINYINT(1)   NOT NULL DEFAULT 1,
  next_run_at   DATETIME     NULL,
  last_run_at   DATETIME     NULL,
  last_status   VARCHAR(12)  NULL,
  last_result   VARCHAR(500) NULL,
  last_ms       INT          NULL,
  locked_until  DATETIME     NULL,                           -- crude lock so two runners don't run one job twice
  is_system     TINYINT(1)   NOT NULL DEFAULT 1,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_job_runs (
  id            BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
  job_key       VARCHAR(60)  NOT NULL,
  status        ENUM('ok','error') NOT NULL DEFAULT 'ok',
  result        VARCHAR(500) NULL,
  error         VARCHAR(500) NULL,
  duration_ms   INT          NOT NULL DEFAULT 0,
  started_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_jr_key (job_key, started_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
