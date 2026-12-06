-- Contact registry: every way a member can reach Sky Brand (chat, call, callback, meeting, request form, email),
-- which staff ROLE handles it, which staff hold that role, and one pipeline (sky_requests) for non-chat contacts.
-- Staff = rows of `users` (user_type = 'admin'). Later staff panels read these tables. Docs: docs/modules/support.md → "Contact registry".

-- 1) What staff can be: one row per role.
CREATE TABLE IF NOT EXISTS sky_staff_roles (
  role_key    VARCHAR(30)  NOT NULL PRIMARY KEY,         -- support, documentation_ca, motivator, influencer_manager …
  label       VARCHAR(80)  NOT NULL,
  description VARCHAR(255) NULL,
  sort_order  INT          NOT NULL DEFAULT 0,
  is_active   TINYINT(1)   NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2) Which staff hold which role, how much they can carry and where/when they work. A person can hold several roles.
CREATE TABLE IF NOT EXISTS staff_role_assignments (
  id          INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  staff_id    INT          NOT NULL,                       -- users.id
  role_key    VARCHAR(30)  NOT NULL,                       -- sky_staff_roles.role_key
  is_active   TINYINT(1)   NOT NULL DEFAULT 1,
  max_open    TINYINT      NOT NULL DEFAULT 5,             -- open requests of THIS role at once (chat cap is staff_presence.max_chats)
  languages   VARCHAR(120) NULL,                           -- comma list, e.g. "hindi,english,marathi"
  states      VARCHAR(255) NULL,                           -- comma list (lower case) of states served for in-person work
  cities      VARCHAR(255) NULL,                           -- comma list (lower case) of cities served for in-person meetings
  online_ok   TINYINT(1)   NOT NULL DEFAULT 1,             -- can do online / phone work
  hours_start TINYINT      NULL,                           -- working hours, India time (0–24); NULL = any time
  hours_end   TINYINT      NULL,
  days        VARCHAR(20)  NOT NULL DEFAULT '1,2,3,4,5,6,7', -- ISO weekdays worked (1 = Monday)
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_staff_role (staff_id, role_key),
  KEY idx_role_active (role_key, is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3) The registry every panel renders "Talk to us" from.
CREATE TABLE IF NOT EXISTS sky_contact_options (
  option_key    VARCHAR(40)  NOT NULL PRIMARY KEY,
  label         VARCHAR(100) NOT NULL,
  blurb         VARCHAR(255) NULL,
  kind          ENUM('chat','voice_call','video_call','callback','meeting','request_form','email') NOT NULL,
  topic         VARCHAR(80)  NOT NULL,                     -- general, billing, mlm, platform:amazon, documentation, personal_meeting, influencer, loan, gateway, warehouse, course:<slug> …
  roles         VARCHAR(255) NOT NULL DEFAULT 'support',   -- staff role(s) that handle it (first is primary), comma list
  audience      VARCHAR(160) NOT NULL DEFAULT 'any',       -- any (incl. guests) | member (any signed-in) | comma list of roles: customer,entrepreneur,vendor,retailer,network,franchise
  min_plan      VARCHAR(20)  NULL,                         -- entrepreneurs only: spark|ignite|ascend|summit|titan|empire (planAtLeast); others see it as locked
  hours_start   TINYINT      NULL,                         -- availability window, India time; NULL = always
  hours_end     TINYINT      NULL,
  days          VARCHAR(20)  NOT NULL DEFAULT '1,2,3,4,5,6,7',
  sla_minutes   INT          NOT NULL DEFAULT 1440,        -- target time to first response / completion (requests get due_at = created + this)
  icon          VARCHAR(30)  NULL,                         -- lucide icon name: MessageCircle, Phone, Video, CalendarClock, FileText, Mail, …
  contact_value VARCHAR(150) NULL,                         -- voice_call: phone number; email: address
  fields        LONGTEXT     NULL,                         -- request_form / meeting: JSON [{key,label,type:text|textarea|select|datetime,options?,required?}]
  sort_order    INT          NOT NULL DEFAULT 0,
  is_active     TINYINT(1)   NOT NULL DEFAULT 1,
  updated_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_contact_active (is_active, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4) One pipeline for every non-chat contact: documentation, meetings, influencer, loan, callbacks …
CREATE TABLE IF NOT EXISTS sky_requests (
  id             INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  option_key     VARCHAR(40)  NULL,                        -- sky_contact_options.option_key it came from
  kind           VARCHAR(20)  NOT NULL,                    -- callback | request_form | meeting | video_call …
  topic          VARCHAR(80)  NOT NULL,
  role_key       VARCHAR(30)  NOT NULL,                    -- staff role that must handle it
  requester_role VARCHAR(20)  NULL,                        -- session role; NULL = guest
  requester_id   INT          NULL,
  name           VARCHAR(120) NOT NULL,
  phone          VARCHAR(20)  NULL,
  email          VARCHAR(150) NULL,
  mode           ENUM('online','in_person','phone') NOT NULL DEFAULT 'online',
  city           VARCHAR(80)  NULL,                        -- lower-cased match key for in-person meetings
  preferred_at   DATETIME     NULL,                        -- requested slot
  details        LONGTEXT     NULL,                        -- JSON of the submitted form (documents wanted, purpose, platform, budget …)
  status         ENUM('requested','assigned','in_progress','done','cancelled') NOT NULL DEFAULT 'requested',
  assigned_staff INT          NULL,                        -- users.id
  assigned_at    DATETIME     NULL,
  queue_since    DATETIME     NULL,                        -- set while nobody could take it
  overloaded     TINYINT(1)   NOT NULL DEFAULT 0,          -- given to someone above their max_open (everyone was full)
  sla_minutes    INT          NOT NULL DEFAULT 1440,
  due_at         DATETIME     NULL,                        -- created_at + sla_minutes
  resolution     VARCHAR(500) NULL,                        -- closing note
  linked_table   VARCHAR(40)  NULL,                        -- optional link to the thing created (consultant_bookings, sky_service_requests …)
  linked_id      INT          NULL,
  created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  closed_at      DATETIME     NULL,
  KEY idx_req_queue (status, role_key, queue_since),
  KEY idx_req_staff (assigned_staff, status),
  KEY idx_req_member (requester_role, requester_id),
  KEY idx_req_due (status, due_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_request_events (
  id         INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  request_id INT          NOT NULL,
  kind       VARCHAR(20)  NOT NULL,                        -- created queued assigned overloaded claimed reassigned status note
  staff_id   INT          NULL,
  detail     VARCHAR(500) NULL,
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_req_events (request_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Chat teams now name the staff role that answers them (chat routing prefers holders of that role).
ALTER TABLE sky_support_teams ADD COLUMN IF NOT EXISTS role_key VARCHAR(30) NULL;
