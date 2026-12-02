-- Payments (every paid thing), live chat + callbacks (support), plan subscription history, event attendees,
-- and expert self-listing. Docs: docs/modules/payments.md, docs/modules/support.md.

-- One row per payment attempt. purpose + ref_id say what it pays for (see src/features/payments/types.ts).
CREATE TABLE IF NOT EXISTS sky_payments (
  id                  INT           NOT NULL AUTO_INCREMENT PRIMARY KEY,
  purpose             VARCHAR(30)   NOT NULL,                 -- plan | expert_session | course | agent_setup | lead_pack | automation_service | warehouse | mlm_order
  ref_id              VARCHAR(64)   NOT NULL,                 -- id of the thing paid for (plan_id, booking id, …)
  payer_role          VARCHAR(20)   NOT NULL,                 -- session role (customer, entrepreneur, vendor, …)
  payer_id            INT           NOT NULL,                 -- id in that role's table
  description         VARCHAR(255)  NOT NULL,
  amount              DECIMAL(12,2) NOT NULL,                 -- before GST
  gst_percent         DECIMAL(5,2)  NOT NULL DEFAULT 0,
  total               DECIMAL(12,2) NOT NULL,                 -- amount + GST, what the payer is charged
  currency            CHAR(3)       NOT NULL DEFAULT 'INR',
  mode                ENUM('razorpay','offline') NOT NULL,    -- offline = no gateway keys: team collects by UPI/bank and marks it paid
  razorpay_order_id   VARCHAR(100)  NULL,
  razorpay_payment_id VARCHAR(100)  NULL,
  status              ENUM('created','paid','failed','offline_pending','refunded') NOT NULL DEFAULT 'created',
  fulfilled_at        DATETIME      NULL,                     -- set once the purpose handler has run (idempotency)
  staff_note          VARCHAR(500)  NULL,
  meta                LONGTEXT      NULL,                     -- JSON extras
  created_at          DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  paid_at             DATETIME      NULL,
  updated_at          DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_sky_payments_rzp_order (razorpay_order_id),
  KEY idx_sky_payments_payer (payer_role, payer_id),
  KEY idx_sky_payments_ref (purpose, ref_id),
  KEY idx_sky_payments_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Business Engine plan history: free periods, paid months, admin changes.
CREATE TABLE IF NOT EXISTS sky_plan_subscriptions (
  id             INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  entrepreneur_id INT         NOT NULL,                       -- eb_vendor_list.id
  plan_id        VARCHAR(50)  NOT NULL,                       -- subscription_plans.plan_id
  kind           ENUM('free','paid','admin') NOT NULL,
  starts_on      DATE         NOT NULL,
  ends_on        DATE         NOT NULL,
  payment_id     INT          NULL,                           -- sky_payments.id for paid periods
  created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_sky_plan_subs (entrepreneur_id, plan_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Support teams (editable): which topics each team answers. Topic prefixes are matched in order of sort_order.
CREATE TABLE IF NOT EXISTS sky_support_teams (
  team_key       VARCHAR(40)  NOT NULL PRIMARY KEY,
  name           VARCHAR(120) NOT NULL,
  topic_prefixes VARCHAR(255) NOT NULL DEFAULT '',            -- comma list, e.g. "mlm,network"
  phone          VARCHAR(30)  NULL,
  email          VARCHAR(150) NULL,
  hours          VARCHAR(120) NULL,
  sort_order     INT          NOT NULL DEFAULT 0,
  is_active      TINYINT(1)   NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Live chat. A thread belongs to a signed-in member (member_role/id) or a guest (guest_token cookie).
CREATE TABLE IF NOT EXISTS sky_chat_threads (
  id              INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  topic           VARCHAR(80)  NOT NULL,                      -- e.g. platform:amazon, leadgen, mlm, warehouse
  team            VARCHAR(40)  NOT NULL DEFAULT 'general',    -- sky_support_teams.team_key
  context         VARCHAR(255) NULL,                          -- page/thing the chat started from
  member_role     VARCHAR(20)  NULL,
  member_id       INT          NULL,
  guest_token     CHAR(32)     NULL,
  name            VARCHAR(120) NOT NULL,
  phone           VARCHAR(20)  NULL,
  email           VARCHAR(150) NULL,
  status          ENUM('open','assigned','closed') NOT NULL DEFAULT 'open',
  assigned_admin  INT          NULL,                          -- users.id
  unread_staff    INT          NOT NULL DEFAULT 0,
  unread_member   INT          NOT NULL DEFAULT 0,
  last_message_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  closed_at       DATETIME     NULL,
  KEY idx_chat_queue (status, team, last_message_at),
  KEY idx_chat_member (member_role, member_id),
  KEY idx_chat_guest (guest_token)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_chat_messages (
  id         INT        NOT NULL AUTO_INCREMENT PRIMARY KEY,
  thread_id  INT        NOT NULL,
  sender     ENUM('member','staff','system') NOT NULL,
  staff_id   INT        NULL,                                 -- users.id when sender = staff
  body       TEXT       NOT NULL,
  created_at DATETIME   NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_chat_msgs (thread_id, id),
  CONSTRAINT fk_chat_msgs_thread FOREIGN KEY (thread_id) REFERENCES sky_chat_threads (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- "Call me" requests.
CREATE TABLE IF NOT EXISTS sky_callback_requests (
  id             INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  topic          VARCHAR(80)  NOT NULL,
  team           VARCHAR(40)  NOT NULL DEFAULT 'general',
  context        VARCHAR(255) NULL,
  member_role    VARCHAR(20)  NULL,
  member_id      INT          NULL,
  name           VARCHAR(120) NOT NULL,
  phone          VARCHAR(20)  NOT NULL,
  preferred_time VARCHAR(80)  NULL,
  note           VARCHAR(500) NULL,
  status         ENUM('new','called','closed') NOT NULL DEFAULT 'new',
  assigned_admin INT          NULL,
  staff_note     VARCHAR(500) NULL,
  ip             VARCHAR(45)  NULL,
  created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_callbacks (status, team, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- RSVPs from any member type (sky_event_rsvps only takes sellers).
CREATE TABLE IF NOT EXISTS sky_event_attendees (
  event_id   INT         NOT NULL,                            -- sky_events.id
  user_role  VARCHAR(20) NOT NULL,
  user_id    INT         NOT NULL,
  created_at DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (event_id, user_role, user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Experts: members can list their own consultancy (pending until staff approve).
ALTER TABLE consultants
  ADD COLUMN IF NOT EXISTS listing_status ENUM('approved','pending','rejected') NOT NULL DEFAULT 'approved',
  ADD COLUMN IF NOT EXISTS owner_role VARCHAR(20) NULL,
  ADD COLUMN IF NOT EXISTS owner_id INT NULL,
  ADD COLUMN IF NOT EXISTS specialty VARCHAR(120) NULL,
  ADD COLUMN IF NOT EXISTS phone VARCHAR(20) NULL,
  ADD COLUMN IF NOT EXISTS email VARCHAR(150) NULL,
  ADD COLUMN IF NOT EXISTS review_note VARCHAR(500) NULL;

-- Expert bookings: online payment once the expert confirms.
ALTER TABLE consultant_bookings
  ADD COLUMN IF NOT EXISTS payment_id INT NULL,
  ADD COLUMN IF NOT EXISTS paid_at DATETIME NULL;
