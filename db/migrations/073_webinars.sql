-- Webinars & events: public listing by country / state / city, registrations, reminders, attendance, feedback.
-- Docs: docs/modules/webinars.md. Does not touch sky_events (that table is the Engine / Seller Hub growth-meeting list).
-- All times are stored in UTC (starts_at / ends_at); `timezone` is the event's local zone (IANA) used to display "local time".

CREATE TABLE IF NOT EXISTS webinars (
  id              INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  slug            VARCHAR(140) NOT NULL,
  title           VARCHAR(200) NOT NULL,
  subtitle        VARCHAR(255) NULL,
  summary         VARCHAR(500) NULL,
  description     TEXT NULL,
  kind            ENUM('webinar','workshop','masterclass','summit','meetup','expo') NOT NULL DEFAULT 'webinar',
  topic           VARCHAR(40) NOT NULL DEFAULT 'business',
  language        VARCHAR(40) NOT NULL DEFAULT 'English',
  mode            ENUM('online','offline','hybrid') NOT NULL DEFAULT 'online',
  country_code    CHAR(2) NOT NULL DEFAULT 'IN',
  country         VARCHAR(60) NOT NULL DEFAULT 'India',
  state           VARCHAR(80) NULL,
  city            VARCHAR(80) NULL,
  venue           VARCHAR(200) NULL,
  address         VARCHAR(300) NULL,
  map_url         VARCHAR(400) NULL,
  timezone        VARCHAR(60) NOT NULL DEFAULT 'Asia/Kolkata',
  starts_at       DATETIME NOT NULL,                       -- UTC
  ends_at         DATETIME NOT NULL,                       -- UTC
  price           DECIMAL(10,2) NOT NULL DEFAULT 0,        -- per seat, INR; 0 = free
  capacity        INT NOT NULL DEFAULT 0,                  -- seats; 0 = unlimited
  waitlist_enabled TINYINT(1) NOT NULL DEFAULT 1,
  join_url        VARCHAR(400) NULL,                       -- online/hybrid link, shown to registrants only
  cover           VARCHAR(255) NULL,
  host_type       ENUM('staff','expert','entrepreneur','partner') NOT NULL DEFAULT 'staff',
  host_ref_id     INT NULL,                                -- consultants.id for experts, eb_vendor_list.id for entrepreneurs
  host_name       VARCHAR(120) NOT NULL DEFAULT 'Sky Brand team',
  host_title      VARCHAR(160) NULL,
  host_photo      VARCHAR(255) NULL,
  speakers        LONGTEXT NULL,                           -- JSON [{name,title,photo}]
  agenda          LONGTEXT NULL,                           -- JSON [{time,title,detail}]
  outcomes        LONGTEXT NULL,                           -- JSON ["…"]
  faq             LONGTEXT NULL,                           -- JSON [{q,a}]
  audience        VARCHAR(255) NULL,
  certificate     TINYINT(1) NOT NULL DEFAULT 0,           -- attendance certificate for people who attended
  -- after the event
  replay_url      VARCHAR(400) NULL,
  slides_url      VARCHAR(400) NULL,
  transcript      MEDIUMTEXT NULL,
  -- visibility / ranking hooks (the visibility fork reads these)
  is_featured     TINYINT(1) NOT NULL DEFAULT 0,
  is_promoted     TINYINT(1) NOT NULL DEFAULT 0,
  promo_weight    INT NOT NULL DEFAULT 0,
  -- workflow
  status          ENUM('draft','pending','published','cancelled','rejected') NOT NULL DEFAULT 'published',
  proposed_by_role VARCHAR(20) NULL,
  proposed_by_id  INT NULL,
  review_note     VARCHAR(400) NULL,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_webinar_slug (slug),
  KEY idx_webinar_time (status, starts_at),
  KEY idx_webinar_place (country_code, state, city),
  KEY idx_webinar_promo (is_promoted, promo_weight),
  KEY idx_webinar_proposer (proposed_by_role, proposed_by_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS webinar_registrations (
  id              INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  webinar_id      INT NOT NULL,
  user_role       VARCHAR(20) NULL,                        -- NULL = guest
  user_id         INT NULL,
  name            VARCHAR(120) NOT NULL,
  email           VARCHAR(150) NOT NULL,
  phone           VARCHAR(20) NULL,
  guests          TINYINT NOT NULL DEFAULT 0,              -- extra people (seats = 1 + guests)
  status          ENUM('registered','waitlist','cancelled') NOT NULL DEFAULT 'registered',
  amount          DECIMAL(10,2) NOT NULL DEFAULT 0,        -- price x seats at registration
  pay_status      ENUM('free','pending','paid') NOT NULL DEFAULT 'free',
  payment_id      INT NULL,
  paid_at         DATETIME NULL,
  token           CHAR(32) NOT NULL,                       -- private link: ticket, join, certificate, feedback
  attended        TINYINT(1) NOT NULL DEFAULT 0,
  attended_at     DATETIME NULL,
  attend_via      ENUM('join_click','checkin') NULL,
  reminder_24h_at DATETIME NULL,
  reminder_1h_at  DATETIME NULL,
  rating          TINYINT NULL,
  feedback        VARCHAR(1000) NULL,
  feedback_at     DATETIME NULL,
  certificate_no  VARCHAR(30) NULL,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_webreg_email (webinar_id, email),
  UNIQUE KEY uq_webreg_token (token),
  KEY idx_webreg_user (user_role, user_id),
  KEY idx_webreg_status (webinar_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
