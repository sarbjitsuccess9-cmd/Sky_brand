-- LD: Leads CRM, enquiry engine (anonymised → offered → picked → assigned), documentation management (cases, checklists, private files).
-- Additive only — no legacy table or column is touched. partner_leads, user_registrations and registration_types keep working as before.
-- Docs: docs/modules/leads.md, docs/modules/enquiries.md, docs/modules/docmgmt.md.

/* ───────────────────────── Leads CRM ───────────────────────── */

CREATE TABLE IF NOT EXISTS sky_lead_stages (
  stage_key   VARCHAR(30) NOT NULL PRIMARY KEY,
  label       VARCHAR(60) NOT NULL,
  color       VARCHAR(12) NOT NULL DEFAULT '#1463ff',
  kind        ENUM('open','won','lost') NOT NULL DEFAULT 'open',
  sort_order  INT NOT NULL DEFAULT 0,
  is_active   TINYINT(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_lead_sources (
  source_key       VARCHAR(30) NOT NULL PRIMARY KEY,
  label            VARCHAR(80) NOT NULL,
  sla_minutes      INT NOT NULL DEFAULT 240,               -- time to first response
  default_role_key VARCHAR(30) NULL,                       -- staff role (sky_staff_roles.role_key) that works leads of this source
  monthly_cost     DECIMAL(12,2) NOT NULL DEFAULT 0,       -- what Sky spends on this source each month (for the ROI report)
  is_active        TINYINT(1) NOT NULL DEFAULT 1,
  sort_order       INT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_leads (
  id                INT AUTO_INCREMENT PRIMARY KEY,
  source_key        VARCHAR(30)  NOT NULL DEFAULT 'other',
  source_ref        VARCHAR(60)  NULL,                      -- "partner_leads:12", "callback:7", "chat:30" — unique, makes syncing idempotent
  interest          VARCHAR(40)  NULL,
  name              VARCHAR(120) NOT NULL,
  email             VARCHAR(160) NULL,
  phone             VARCHAR(30)  NULL,
  company           VARCHAR(160) NULL,
  city              VARCHAR(80)  NULL,
  state             VARCHAR(80)  NULL,
  message           TEXT NULL,
  member_role       VARCHAR(20)  NULL,                      -- set when the person already has an account
  member_id         INT NULL,
  stage_key         VARCHAR(30)  NOT NULL DEFAULT 'new',
  score             INT NOT NULL DEFAULT 0,
  priority          TINYINT NOT NULL DEFAULT 2,             -- 1 low · 2 normal · 3 high
  value_estimate    DECIMAL(12,2) NULL,
  won_value         DECIMAL(12,2) NULL,
  lost_reason       VARCHAR(160) NULL,
  owner_staff_id    INT NULL,                               -- users.id
  assigned_at       DATETIME NULL,
  first_response_at DATETIME NULL,
  sla_due_at        DATETIME NULL,
  sla_breached_at   DATETIME NULL,
  next_followup_at  DATETIME NULL,
  last_activity_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  dup_of            INT NULL,                               -- another lead this one repeats
  utm               VARCHAR(255) NULL,
  enquiry_id        INT NULL,                               -- sky_enquiries.id when it came from the enquiry engine
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  closed_at         DATETIME NULL,
  UNIQUE KEY uq_lead_ref (source_ref),
  KEY idx_lead_stage (stage_key, created_at),
  KEY idx_lead_owner (owner_staff_id, stage_key),
  KEY idx_lead_source (source_key, created_at),
  KEY idx_lead_email (email),
  KEY idx_lead_phone (phone),
  KEY idx_lead_follow (next_followup_at),
  KEY idx_lead_sla (sla_due_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_lead_tags (
  lead_id INT NOT NULL,
  tag     VARCHAR(40) NOT NULL,
  PRIMARY KEY (lead_id, tag),
  KEY idx_lead_tag (tag)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_lead_activities (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  lead_id    INT NOT NULL,
  kind       VARCHAR(20) NOT NULL,                          -- created note call email whatsapp stage assign score tag task merge import system
  staff_id   INT NULL,
  body       VARCHAR(1000) NOT NULL DEFAULT '',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_lead_act (lead_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_lead_tasks (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  lead_id     INT NOT NULL,
  title       VARCHAR(200) NOT NULL,
  due_at      DATETIME NOT NULL,
  staff_id    INT NULL,                                     -- who should do it
  created_by  INT NULL,
  done_at     DATETIME NULL,
  done_by     INT NULL,
  reminded_at DATETIME NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_lead_task (lead_id, done_at),
  KEY idx_task_due (done_at, due_at),
  KEY idx_task_staff (staff_id, done_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_lead_scoring_rules (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  label      VARCHAR(120) NOT NULL,
  field      VARCHAR(30)  NOT NULL,                         -- source interest has_phone has_email has_company city state message_length value member tag
  op         VARCHAR(12)  NOT NULL DEFAULT 'eq',            -- eq neq in gte lte contains yes no
  value      VARCHAR(160) NOT NULL DEFAULT '',
  points     INT NOT NULL DEFAULT 0,
  is_active  TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_lead_assign_rules (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  label           VARCHAR(120) NOT NULL,
  priority        INT NOT NULL DEFAULT 100,                 -- lowest number is tried first
  match_source    VARCHAR(255) NULL,                        -- comma lists; empty = any
  match_interest  VARCHAR(255) NULL,
  match_state     VARCHAR(255) NULL,
  match_city      VARCHAR(255) NULL,
  min_score       INT NULL,
  role_key        VARCHAR(30) NULL,                         -- pool = staff holding this role (staff_role_assignments), round-robin by fewest open leads
  staff_id        INT NULL,                                 -- or one fixed person
  is_active       TINYINT(1) NOT NULL DEFAULT 1,
  KEY idx_assign_prio (is_active, priority)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_lead_views (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  staff_id   INT NOT NULL,
  name       VARCHAR(80) NOT NULL,
  filters    TEXT NOT NULL,                                 -- JSON of the list filters
  is_shared  TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_view_staff (staff_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

/* ───────────────────────── Enquiry engine ───────────────────────── */

CREATE TABLE IF NOT EXISTS sky_enquiry_categories (
  cat_key       VARCHAR(40) NOT NULL PRIMARY KEY,           -- gst, itr, trademark, agreements, bookkeeping, company_setup …
  label         VARCHAR(80) NOT NULL,
  partner_types VARCHAR(255) NOT NULL DEFAULT '',            -- which partner types may take it (PR: ca,lawyer…); empty = any partner
  pick_credits  TINYINT NOT NULL DEFAULT 1,                  -- credits one pick costs
  is_active     TINYINT(1) NOT NULL DEFAULT 1,
  sort_order    INT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_enquiries (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  code          VARCHAR(16) NOT NULL,
  source_key    VARCHAR(30) NOT NULL DEFAULT 'enquiry',      -- enquiry, product, store, pro, venture, ad …
  source_ref    VARCHAR(60) NULL,                            -- "venture:drone-delivery", "product:12"
  category      VARCHAR(40) NOT NULL,
  need_text     TEXT NOT NULL,                               -- what was asked, with phone numbers / e-mails already removed
  first_name    VARCHAR(60) NOT NULL,                        -- the ONLY name partners see
  full_name     VARCHAR(120) NULL,                           -- private (staff only)
  phone         VARCHAR(30) NULL,                            -- private
  email         VARCHAR(160) NULL,                           -- private
  owner_role    VARCHAR(20) NULL,                            -- requester's account (NULL = guest)
  owner_id      INT NULL,
  city          VARCHAR(80) NULL,
  state         VARCHAR(80) NULL,
  budget_band   VARCHAR(30) NULL,                            -- under_5k 5k_25k 25k_1l 1l_5l above_5l
  urgency       VARCHAR(20) NULL,                            -- now this_week this_month exploring
  details       LONGTEXT NULL,                               -- JSON, private
  partner_role  VARCHAR(20) NOT NULL DEFAULT 'pro',          -- which kind of account may pick it
  direct_role   VARCHAR(20) NULL,                            -- enquiry sent to one specific partner (profile "Ask this CA")
  direct_id     INT NULL,
  status        ENUM('open','assigned','closed','expired','cancelled') NOT NULL DEFAULT 'open',
  max_picks     TINYINT NOT NULL DEFAULT 1,                  -- how many partners may pick (default: exactly one)
  picks_count   TINYINT NOT NULL DEFAULT 0,
  assigned_role VARCHAR(20) NULL,                            -- first partner who picked it
  assigned_id   INT NULL,
  assigned_at   DATETIME NULL,
  thread_id     INT NULL,                                    -- recorded chat opened on assignment (biz_threads.id)
  lead_id       INT NULL,                                    -- the CRM lead staff see
  expires_at    DATETIME NULL,
  close_reason  VARCHAR(200) NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  closed_at     DATETIME NULL,
  UNIQUE KEY uq_enq_code (code),
  KEY idx_enq_status (status, created_at),
  KEY idx_enq_cat (category, status),
  KEY idx_enq_owner (owner_role, owner_id),
  KEY idx_enq_assigned (assigned_role, assigned_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_enquiry_offers (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  enquiry_id   INT NOT NULL,
  partner_role VARCHAR(20) NOT NULL,
  partner_id   INT NOT NULL,
  score        DECIMAL(7,2) NOT NULL DEFAULT 0,
  reason       VARCHAR(200) NULL,
  state        ENUM('offered','viewed','declined','picked','expired','withdrawn') NOT NULL DEFAULT 'offered',
  offered_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  viewed_at    DATETIME NULL,
  decided_at   DATETIME NULL,
  expires_at   DATETIME NULL,
  UNIQUE KEY uq_offer (enquiry_id, partner_role, partner_id),
  KEY idx_offer_partner (partner_role, partner_id, state)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_enquiry_picks (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  enquiry_id     INT NOT NULL,
  partner_role   VARCHAR(20) NOT NULL,
  partner_id     INT NOT NULL,
  credits        INT NOT NULL DEFAULT 1,
  period         CHAR(7) NOT NULL,                           -- quota month "2026-12" the pick was charged to
  state          ENUM('active','released','completed') NOT NULL DEFAULT 'active',
  thread_id      INT NULL,
  picked_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  released_at    DATETIME NULL,
  release_reason VARCHAR(200) NULL,
  refunded       TINYINT(1) NOT NULL DEFAULT 0,
  UNIQUE KEY uq_pick (enquiry_id, partner_role, partner_id),
  KEY idx_pick_partner (partner_role, partner_id, state)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- What the engine needs to know about a partner to decide who may see an enquiry. PR writes a row per professional (upsertPartner()).
CREATE TABLE IF NOT EXISTS sky_enquiry_partners (
  partner_role  VARCHAR(20) NOT NULL,
  partner_id    INT NOT NULL,
  display_name  VARCHAR(120) NOT NULL DEFAULT '',
  partner_type  VARCHAR(40) NOT NULL DEFAULT '',             -- ca, lawyer, documenter …
  categories    VARCHAR(255) NOT NULL DEFAULT '',            -- comma list of cat_keys they take; empty = all of their type's
  states        VARCHAR(255) NOT NULL DEFAULT '',            -- comma lists (lower case); empty = anywhere
  cities        VARCHAR(255) NOT NULL DEFAULT '',
  plan_key      VARCHAR(30)  NOT NULL DEFAULT 'free',        -- sky_enquiry_plan_quota.plan_key
  rating        DECIMAL(3,2) NOT NULL DEFAULT 0,
  max_open      INT NOT NULL DEFAULT 10,                     -- picked cases they can carry at once
  is_active     TINYINT(1) NOT NULL DEFAULT 1,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (partner_role, partner_id),
  KEY idx_ep_active (is_active, partner_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_enquiry_plan_quota (
  plan_key     VARCHAR(30) NOT NULL PRIMARY KEY,
  label        VARCHAR(60) NOT NULL,
  monthly_picks INT NOT NULL DEFAULT 3,                       -- credits a month
  priority     INT NOT NULL DEFAULT 0,                        -- higher plans are offered new enquiries first
  sort_order   INT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Per partner per month: plan quota snapshot + extra credits (bought, gifted by staff) + credits used.
CREATE TABLE IF NOT EXISTS sky_enquiry_quota (
  partner_role VARCHAR(20) NOT NULL,
  partner_id   INT NOT NULL,
  period       CHAR(7) NOT NULL,
  quota        INT NOT NULL DEFAULT 0,
  extra        INT NOT NULL DEFAULT 0,
  used         INT NOT NULL DEFAULT 0,
  updated_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (partner_role, partner_id, period)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_enquiry_settings (
  setting_key   VARCHAR(40) NOT NULL PRIMARY KEY,
  setting_value VARCHAR(255) NOT NULL DEFAULT '',
  description   VARCHAR(255) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_enquiry_events (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  enquiry_id INT NOT NULL,
  kind       VARCHAR(20) NOT NULL,                            -- created offered viewed declined picked released assigned closed expired note
  actor_role VARCHAR(20) NULL,
  actor_id   INT NULL,
  detail     VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_enq_ev (enquiry_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

/* ───────────────────────── Documentation management ───────────────────────── */

CREATE TABLE IF NOT EXISTS sky_doc_types (
  id                 INT AUTO_INCREMENT PRIMARY KEY,
  code               VARCHAR(30)  NOT NULL,
  name               VARCHAR(120) NOT NULL,
  category           VARCHAR(30)  NOT NULL DEFAULT 'registration', -- registration tax ip licence company other
  description        VARCHAR(500) NULL,
  fee                DECIMAL(10,2) NOT NULL DEFAULT 0,
  sla_days           INT NOT NULL DEFAULT 7,                       -- target turnaround from the day the client's papers are complete
  renewal_months     INT NULL,                                     -- the registration lapses after this long (FSSAI 12, trademark 120 …)
  recurrence         ENUM('none','monthly','quarterly','yearly') NOT NULL DEFAULT 'none', -- GST returns, ITR …
  remind_days_before INT NOT NULL DEFAULT 30,
  registration_code  VARCHAR(20)  NULL,                            -- registration_types.code the Engine filing form uses for it
  is_active          TINYINT(1) NOT NULL DEFAULT 1,
  sort_order         INT NOT NULL DEFAULT 0,
  created_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_doc_type_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_doc_checklist (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  type_id    INT NOT NULL,
  item_key   VARCHAR(40) NOT NULL,
  label      VARCHAR(160) NOT NULL,
  help       VARCHAR(255) NULL,
  required   TINYINT(1) NOT NULL DEFAULT 1,
  kind       ENUM('upload','info') NOT NULL DEFAULT 'upload',
  sort_order INT NOT NULL DEFAULT 0,
  UNIQUE KEY uq_doc_check (type_id, item_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_doc_cases (
  id                 INT AUTO_INCREMENT PRIMARY KEY,
  code               VARCHAR(14) NOT NULL,
  type_id            INT NOT NULL,
  client_role        VARCHAR(20) NOT NULL DEFAULT 'entrepreneur',
  client_id          INT NOT NULL,
  title              VARCHAR(160) NOT NULL,
  status             VARCHAR(20) NOT NULL DEFAULT 'new',           -- new collecting review filing done on_hold cancelled
  priority           TINYINT NOT NULL DEFAULT 2,
  assignee_kind      ENUM('staff','pro') NULL,                     -- a Sky staff member, or a professional partner (PR)
  assignee_id        INT NULL,
  assigned_at        DATETIME NULL,
  due_at             DATETIME NULL,
  fee                DECIMAL(10,2) NOT NULL DEFAULT 0,
  fee_status         ENUM('none','pending','paid','waived') NOT NULL DEFAULT 'none',
  registration_id    INT NULL,                                     -- user_registrations.id this case mirrors
  reference_no       VARCHAR(100) NULL,                            -- registration number / ARN once filed
  renewal_due_at     DATE NULL,
  esign_required     TINYINT(1) NOT NULL DEFAULT 0,                -- e-signature fields are stored but no provider is connected yet
  esign_status       ENUM('not_required','not_sent','sent','signed','declined') NOT NULL DEFAULT 'not_required',
  esign_provider     VARCHAR(30) NULL,
  esign_ref          VARCHAR(80) NULL,
  esign_signed_at    DATETIME NULL,
  last_client_at     DATETIME NULL,
  created_by         INT NULL,
  created_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  completed_at       DATETIME NULL,
  UNIQUE KEY uq_case_code (code),
  UNIQUE KEY uq_case_reg (registration_id),
  KEY idx_case_client (client_role, client_id),
  KEY idx_case_status (status, due_at),
  KEY idx_case_assignee (assignee_kind, assignee_id, status),
  KEY idx_case_renew (renewal_due_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_doc_case_items (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  case_id      INT NOT NULL,
  checklist_id INT NULL,
  label        VARCHAR(160) NOT NULL,
  help         VARCHAR(255) NULL,
  required     TINYINT(1) NOT NULL DEFAULT 1,
  kind         ENUM('upload','info') NOT NULL DEFAULT 'upload',
  status       ENUM('pending','uploaded','accepted','rejected','na') NOT NULL DEFAULT 'pending',
  note         VARCHAR(255) NULL,
  sort_order   INT NOT NULL DEFAULT 0,
  updated_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_item_case (case_id, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Files live OUTSIDE the public uploads folder (storage/private/doccases/…) and are served only by /api/docmgmt/file/[id].
CREATE TABLE IF NOT EXISTS sky_doc_files (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  case_id       INT NOT NULL,
  item_id       INT NULL,
  version       INT NOT NULL DEFAULT 1,
  original_name VARCHAR(200) NOT NULL,
  stored_path   VARCHAR(255) NOT NULL,
  mime          VARCHAR(80)  NOT NULL DEFAULT 'application/octet-stream',
  size_bytes    INT NOT NULL DEFAULT 0,
  sha256        CHAR(64) NULL,
  uploader_kind ENUM('client','staff','pro') NOT NULL DEFAULT 'client',
  uploader_id   INT NULL,
  deliverable   TINYINT(1) NOT NULL DEFAULT 0,                     -- the finished paper handed back to the client (certificate, acknowledgement)
  note          VARCHAR(255) NULL,
  is_current    TINYINT(1) NOT NULL DEFAULT 1,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_file_case (case_id, is_current),
  KEY idx_file_item (item_id, version)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_doc_notes (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  case_id        INT NOT NULL,
  author_kind    ENUM('staff','client','pro','system') NOT NULL DEFAULT 'staff',
  author_id      INT NULL,
  body           TEXT NOT NULL,
  client_visible TINYINT(1) NOT NULL DEFAULT 0,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_note_case (case_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_doc_events (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  case_id    INT NOT NULL,
  kind       VARCHAR(20) NOT NULL,                                  -- created status assign upload review note reminder renewal
  actor_kind VARCHAR(10) NULL,
  actor_id   INT NULL,
  detail     VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_doc_ev (case_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_doc_reminders (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  case_id     INT NULL,
  client_role VARCHAR(20) NOT NULL DEFAULT 'entrepreneur',
  client_id   INT NOT NULL,
  kind        ENUM('due','expiry','renewal','followup','custom') NOT NULL DEFAULT 'custom',
  remind_at   DATETIME NOT NULL,
  message     VARCHAR(300) NOT NULL,
  sent_at     DATETIME NULL,
  created_by  INT NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_rem_due (sent_at, remind_at),
  KEY idx_rem_case (case_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_doc_templates (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  slug        VARCHAR(60)  NOT NULL,
  title       VARCHAR(160) NOT NULL,
  category    VARCHAR(30)  NOT NULL DEFAULT 'general',
  description VARCHAR(300) NULL,
  type_id     INT NULL,
  body        MEDIUMTEXT NULL,                                       -- plain text with {{client_name}} {{business}} {{date}} {{case_code}} placeholders
  is_active   TINYINT(1) NOT NULL DEFAULT 1,
  sort_order  INT NOT NULL DEFAULT 0,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_doc_tpl (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
