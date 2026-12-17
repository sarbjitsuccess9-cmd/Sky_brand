-- Round 8 / H: Opportunities (jobs), hiring from the Engine, Sky HR pipeline. Additive + idempotent. Docs: docs/modules/opportunities.md
-- NOTE: `sky_jobs` is the automation scheduler (docs/modules/automation.md), so postings live in sky_opportunities.
-- Owner of a posting: Sky itself (owner_kind='sky', owner_id=0) or an entrepreneur (owner_id = eb_vendor_list.id).
-- Candidates are signed-in members (applicant_role + applicant_id) or guests (token_hash gives them a private status link).

CREATE TABLE IF NOT EXISTS sky_opportunities (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  slug            VARCHAR(190) NOT NULL,
  owner_kind      ENUM('sky','entrepreneur') NOT NULL DEFAULT 'sky',
  owner_id        INT NOT NULL DEFAULT 0,
  company_name    VARCHAR(160) NOT NULL,
  company_logo    VARCHAR(255) DEFAULT NULL,
  company_site    VARCHAR(255) DEFAULT NULL,
  title           VARCHAR(160) NOT NULL,
  kind            ENUM('job','internship','freelance','gig','contract') NOT NULL DEFAULT 'job',
  category        VARCHAR(60) NOT NULL DEFAULT 'general',
  summary         VARCHAR(300) DEFAULT NULL,
  description     TEXT NOT NULL,
  requirements    TEXT DEFAULT NULL,
  perks           TEXT DEFAULT NULL,
  skills          VARCHAR(500) DEFAULT NULL,
  location_mode   ENUM('onsite','remote','hybrid') NOT NULL DEFAULT 'onsite',
  city            VARCHAR(80) DEFAULT NULL,
  state           VARCHAR(80) DEFAULT NULL,
  country_code    CHAR(2) NOT NULL DEFAULT 'IN',
  pay_min         DECIMAL(12,2) DEFAULT NULL,
  pay_max         DECIMAL(12,2) DEFAULT NULL,
  pay_period      ENUM('hour','day','month','year','project','unpaid') NOT NULL DEFAULT 'month',
  show_pay        TINYINT(1) NOT NULL DEFAULT 1,
  openings        SMALLINT NOT NULL DEFAULT 1,
  experience_min  TINYINT NOT NULL DEFAULT 0,
  hire_mode       ENUM('sky','direct') NOT NULL DEFAULT 'direct',
  status          ENUM('draft','pending','open','paused','closed','rejected') NOT NULL DEFAULT 'draft',
  review_note     VARCHAR(300) DEFAULT NULL,
  is_featured     TINYINT(1) NOT NULL DEFAULT 0,
  apply_by        DATE DEFAULT NULL,
  posted_at       DATETIME DEFAULT NULL,
  views           INT NOT NULL DEFAULT 0,
  created_by_role VARCHAR(20) DEFAULT NULL,
  created_by      INT DEFAULT NULL,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_job_slug (slug),
  KEY idx_job_owner (owner_kind, owner_id),
  KEY idx_job_status (status, posted_at),
  KEY idx_job_kind (kind, category)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- stage: applied -> sky_screening -> shortlisted -> company_hr -> interview -> offer -> hired | rejected | withdrawn
-- visible_to_company: 'direct' jobs = 1 from the start; 'sky' jobs = 0 until Sky HR shortlists (hands the candidate to the company).
CREATE TABLE IF NOT EXISTS sky_job_applications (
  id                 INT AUTO_INCREMENT PRIMARY KEY,
  job_id             INT NOT NULL,
  applicant_role     VARCHAR(20) DEFAULT NULL,
  applicant_id       INT DEFAULT NULL,
  token_hash         CHAR(64) DEFAULT NULL,
  name               VARCHAR(120) NOT NULL,
  email              VARCHAR(160) NOT NULL,
  phone              VARCHAR(30) DEFAULT NULL,
  city               VARCHAR(80) DEFAULT NULL,
  headline           VARCHAR(160) DEFAULT NULL,
  cover_note         TEXT DEFAULT NULL,
  experience_years   DECIMAL(4,1) DEFAULT NULL,
  expected_pay       VARCHAR(60) DEFAULT NULL,
  notice_days        SMALLINT DEFAULT NULL,
  portfolio_url      VARCHAR(255) DEFAULT NULL,
  resume_path        VARCHAR(255) DEFAULT NULL,
  resume_name        VARCHAR(190) DEFAULT NULL,
  resume_mime        VARCHAR(80) DEFAULT NULL,
  resume_size        INT DEFAULT NULL,
  stage              ENUM('applied','sky_screening','shortlisted','company_hr','interview','offer','hired','rejected','withdrawn') NOT NULL DEFAULT 'applied',
  stage_changed_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  visible_to_company TINYINT(1) NOT NULL DEFAULT 0,
  shared_at          DATETIME DEFAULT NULL,
  hr_owner           INT DEFAULT NULL,
  sky_score          TINYINT DEFAULT NULL,
  company_score      TINYINT DEFAULT NULL,
  reject_reason      VARCHAR(300) DEFAULT NULL,
  rejected_by        ENUM('sky','company') DEFAULT NULL,
  hired_at           DATETIME DEFAULT NULL,
  consent_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_app_job_email (job_id, email),
  KEY idx_app_job_stage (job_id, stage),
  KEY idx_app_member (applicant_role, applicant_id),
  KEY idx_app_token (token_hash),
  KEY idx_app_hr (hr_owner, stage)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Status history. who = candidate | sky_hr | company | system. Each row says who may read it.
CREATE TABLE IF NOT EXISTS sky_application_events (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  application_id INT NOT NULL,
  who            ENUM('candidate','sky_hr','company','system') NOT NULL,
  actor_id       INT DEFAULT NULL,
  from_stage     VARCHAR(20) DEFAULT NULL,
  to_stage       VARCHAR(20) DEFAULT NULL,
  note           VARCHAR(500) DEFAULT NULL,
  to_candidate   TINYINT(1) NOT NULL DEFAULT 1,
  to_company     TINYINT(1) NOT NULL DEFAULT 1,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_ev_app (application_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Private notes + scores. scope 'sky' = Sky HR only; 'company' = the hiring company only. The candidate never reads notes.
CREATE TABLE IF NOT EXISTS sky_application_notes (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  application_id INT NOT NULL,
  scope          ENUM('sky','company') NOT NULL,
  author_id      INT NOT NULL,
  author_name    VARCHAR(120) DEFAULT NULL,
  body           VARCHAR(2000) NOT NULL,
  score          TINYINT DEFAULT NULL,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_note_app (application_id, scope, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Candidate <-> Sky HR <-> company messages (one thread per application).
CREATE TABLE IF NOT EXISTS sky_application_messages (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  application_id INT NOT NULL,
  sender         ENUM('candidate','sky_hr','company') NOT NULL,
  sender_id      INT DEFAULT NULL,
  sender_name    VARCHAR(120) DEFAULT NULL,
  body           VARCHAR(2000) NOT NULL,
  read_by_candidate TINYINT(1) NOT NULL DEFAULT 0,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_msg_app (application_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_interviews (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  application_id INT NOT NULL,
  round_kind     ENUM('sky_hr','company_hr','technical','final') NOT NULL DEFAULT 'company_hr',
  mode           ENUM('phone','video','onsite') NOT NULL DEFAULT 'video',
  scheduled_at   DATETIME NOT NULL,
  duration_min   SMALLINT NOT NULL DEFAULT 30,
  where_or_link  VARCHAR(255) DEFAULT NULL,
  interviewer    VARCHAR(120) DEFAULT NULL,
  status         ENUM('scheduled','done','cancelled','no_show') NOT NULL DEFAULT 'scheduled',
  feedback       VARCHAR(1000) DEFAULT NULL,
  set_by         ENUM('sky_hr','company') NOT NULL,
  set_by_id      INT DEFAULT NULL,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_iv_app (application_id, scheduled_at),
  KEY idx_iv_when (status, scheduled_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_hiring_settings (
  skey   VARCHAR(60) NOT NULL PRIMARY KEY,
  svalue VARCHAR(255) NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
