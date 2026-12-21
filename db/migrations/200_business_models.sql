-- Business models beyond "cart and checkout": routes & departures, rooms by date, appointment slots, tickets, quotes, listings/enquiries,
-- plus a portfolio / resume builder. One generic set of tables serves every model (an "offer" has "slots" and receives "bookings").
-- eb_vendor_id = eb_vendor_list.id (the entrepreneur). Nothing here touches legacy tables.
CREATE TABLE IF NOT EXISTS sky_biz_models (
  eb_vendor_id  INT UNSIGNED NOT NULL,
  primary_model VARCHAR(16)  NOT NULL DEFAULT 'shop' COMMENT 'shop|route|stay|slots|tickets|quotes|listings|portfolio',
  models        VARCHAR(160) NOT NULL DEFAULT 'shop' COMMENT 'comma separated, every model switched on',
  updated_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (eb_vendor_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_offers (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  eb_vendor_id  INT UNSIGNED NOT NULL,
  kind          VARCHAR(12)  NOT NULL COMMENT 'route|room|service|event|quote|listing',
  slug          VARCHAR(140) NOT NULL,
  title         VARCHAR(160) NOT NULL,
  summary       VARCHAR(600) NULL,
  description   TEXT         NULL,
  from_place    VARCHAR(120) NULL,
  to_place      VARCHAR(120) NULL,
  city          VARCHAR(80)  NULL,
  image         VARCHAR(300) NULL,
  price_from    DECIMAL(12,2) NULL,
  unit          VARCHAR(24)  NULL COMMENT 'per seat | per night | per session | per ticket | per enquiry',
  capacity      INT UNSIGNED NOT NULL DEFAULT 1 COMMENT 'seats per departure / units of a room type / guests per slot / tickets per session',
  duration_min  INT UNSIGNED NULL,
  data          TEXT         NULL COMMENT 'JSON: mode, tiers, amenities, seasons, hours, min_stay, policies…',
  status        VARCHAR(8)   NOT NULL DEFAULT 'live' COMMENT 'live|paused',
  sort          INT          NOT NULL DEFAULT 0,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_offer_slug (eb_vendor_id, slug),
  KEY idx_offer_owner (eb_vendor_id, kind, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A dated, capacity-limited occurrence of an offer: a departure, an event session. (Rooms and appointments are worked out from bookings.)
CREATE TABLE IF NOT EXISTS sky_offer_slots (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  offer_id      INT UNSIGNED NOT NULL,
  eb_vendor_id  INT UNSIGNED NOT NULL,
  starts_at     DATETIME     NOT NULL,
  ends_at       DATETIME     NULL,
  capacity      INT UNSIGNED NOT NULL,
  fares         VARCHAR(600) NULL COMMENT 'JSON {"Economy":4500,"Business":9000}',
  ref           VARCHAR(40)  NULL COMMENT 'flight / bus / train number, gate, platform, hall',
  status        VARCHAR(10)  NOT NULL DEFAULT 'open' COMMENT 'open|closed|cancelled|delayed',
  delay_min     INT UNSIGNED NOT NULL DEFAULT 0,
  note          VARCHAR(240) NULL,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_slot_offer (offer_id, starts_at),
  KEY idx_slot_owner (eb_vendor_id, starts_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_bookings (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  code          VARCHAR(12)  NOT NULL,
  eb_vendor_id  INT UNSIGNED NOT NULL,
  offer_id      INT UNSIGNED NOT NULL,
  slot_id       INT UNSIGNED NULL,
  kind          VARCHAR(12)  NOT NULL,
  name          VARCHAR(120) NOT NULL,
  phone         VARCHAR(24)  NOT NULL,
  email         VARCHAR(160) NULL,
  qty           INT UNSIGNED NOT NULL DEFAULT 1,
  tier          VARCHAR(40)  NULL,
  date_from     DATE         NULL,
  date_to       DATE         NULL,
  starts_at     DATETIME     NULL,
  details       TEXT         NULL COMMENT 'JSON: passengers, guests, specs, message',
  amount        DECIMAL(12,2) NULL,
  status        VARCHAR(12)  NOT NULL DEFAULT 'requested' COMMENT 'requested|confirmed|checked_in|completed|cancelled|quoted|accepted|declined',
  seats         VARCHAR(120) NULL,
  owner_note    VARCHAR(400) NULL,
  quote_amount  DECIMAL(12,2) NULL,
  quote_note    VARCHAR(600) NULL,
  quote_until   DATE         NULL,
  checked_in_at DATETIME     NULL,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_booking_code (code),
  KEY idx_booking_owner (eb_vendor_id, status, created_at),
  KEY idx_booking_slot (slot_id, status),
  KEY idx_booking_offer_dates (offer_id, date_from, date_to)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_portfolios (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  eb_vendor_id  INT UNSIGNED NOT NULL,
  slug          VARCHAR(80)  NOT NULL,
  kind          VARCHAR(8)   NOT NULL DEFAULT 'person' COMMENT 'person|company',
  data          MEDIUMTEXT   NOT NULL COMMENT 'JSON: name, headline, about, skills, experience, education, projects, links, contact, accent',
  is_published  TINYINT(1)   NOT NULL DEFAULT 0,
  updated_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_portfolio_owner (eb_vendor_id),
  UNIQUE KEY uq_portfolio_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
