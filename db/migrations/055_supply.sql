-- Supply network, automation pipelines, automation services and Sky Brand warehousing (docs/modules/supply.md).
-- Members are (role, id): entrepreneur = eb_vendor_list, vendor = vendor_list, retailer = b_vendor_list,
-- franchise = f_distributor_list, network = m_vendor_list.

-- Who works with whom. from_* asked to connect with to_*; relation = what to_* is for from_*.
CREATE TABLE IF NOT EXISTS sky_supply_connections (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  from_role    VARCHAR(20)  NOT NULL,
  from_id      INT          NOT NULL,
  to_role      VARCHAR(20)  NOT NULL,
  to_id        INT          NOT NULL,
  relation     ENUM('supplier','buyer','service','partner') NOT NULL DEFAULT 'supplier',
  note         VARCHAR(500) NULL,
  status       ENUM('pending','accepted','declined') NOT NULL DEFAULT 'pending',
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  responded_at DATETIME     NULL,
  UNIQUE KEY uq_supply_pair (from_role, from_id, to_role, to_id),
  KEY idx_supply_to (to_role, to_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_supply_messages (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  connection_id INT          NOT NULL,
  sender_role   VARCHAR(20)  NOT NULL,
  sender_id     INT          NOT NULL,
  body          TEXT         NOT NULL,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  read_at       DATETIME     NULL,
  KEY idx_supply_msg (connection_id, id),
  CONSTRAINT fk_supply_msg_conn FOREIGN KEY (connection_id) REFERENCES sky_supply_connections (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One rating per rater per target. target_role is set for member targets (suppliers), '' otherwise.
--   supplier → member (target_role, target_id) · service → sky_automation_services.id
--   consultant → consultants.id · agent → users.id (Sky staff)
CREATE TABLE IF NOT EXISTS sky_ratings (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  target_type ENUM('supplier','agent','service','consultant') NOT NULL,
  target_role VARCHAR(20)  NOT NULL DEFAULT '',
  target_id   INT          NOT NULL,
  rater_role  VARCHAR(20)  NOT NULL,
  rater_id    INT          NOT NULL,
  stars       TINYINT      NOT NULL,
  comment     VARCHAR(500) NULL,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_rating (target_type, target_role, target_id, rater_role, rater_id),
  KEY idx_rating_target (target_type, target_role, target_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A member's supply chain: ordered steps Supplier → Warehouse → Me → Channel → Customer (+ automation steps).
CREATE TABLE IF NOT EXISTS sky_pipelines (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  owner_role  VARCHAR(20)  NOT NULL,
  owner_id    INT          NOT NULL,
  name        VARCHAR(120) NOT NULL,
  description VARCHAR(500) NULL,
  status      ENUM('draft','active','paused') NOT NULL DEFAULT 'draft',
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_pipeline_owner (owner_role, owner_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ref_type/ref_id point at the real thing: connection (sky_supply_connections), store (sky_stores),
-- channel (a key such as 'sky_marketplace', 'storefront', 'amazon'), service (sky_automation_services), product (product_list).
CREATE TABLE IF NOT EXISTS sky_pipeline_steps (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  pipeline_id INT          NOT NULL,
  position    INT          NOT NULL DEFAULT 0,
  kind        ENUM('supplier','warehouse','me','channel','customer','automation') NOT NULL,
  label       VARCHAR(160) NOT NULL,
  ref_type    VARCHAR(30)  NULL,
  ref_id      VARCHAR(60)  NULL,
  config      LONGTEXT     NULL,       -- JSON: notes, lead time days, SLA, etc.
  KEY idx_step_pipeline (pipeline_id, position),
  CONSTRAINT fk_step_pipeline FOREIGN KEY (pipeline_id) REFERENCES sky_pipelines (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Stock reorder rules: when stock of product_id falls to reorder_point, order reorder_qty from the supplier connection.
CREATE TABLE IF NOT EXISTS sky_reorder_rules (
  id                     INT AUTO_INCREMENT PRIMARY KEY,
  owner_role             VARCHAR(20) NOT NULL,
  owner_id               INT         NOT NULL,
  pipeline_id            INT         NULL,
  product_id             INT         NOT NULL,
  reorder_point          INT         NOT NULL,
  reorder_qty            INT         NOT NULL,
  supplier_connection_id INT         NULL,
  is_active              TINYINT(1)  NOT NULL DEFAULT 1,
  last_triggered_at      DATETIME    NULL,
  created_at             DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_reorder_product (owner_role, owner_id, product_id),
  KEY idx_reorder_pipeline (pipeline_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Automation services: Sky Brand's own (provider_type 'sky') or listed by members.
-- payment_timing is set by the lister; 'after' is honoured only for Sky services and Summit+ buyers.
CREATE TABLE IF NOT EXISTS sky_automation_services (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  slug           VARCHAR(120)  NOT NULL,
  provider_type  ENUM('sky','member') NOT NULL DEFAULT 'sky',
  provider_role  VARCHAR(20)   NULL,
  provider_id    INT           NULL,
  name           VARCHAR(160)  NOT NULL,
  category       VARCHAR(60)   NOT NULL DEFAULT 'operations',
  description    TEXT          NULL,
  price          DECIMAL(10,2) NOT NULL DEFAULT 0,
  unit           VARCHAR(40)   NOT NULL DEFAULT 'one-time',
  payment_timing ENUM('before','after') NOT NULL DEFAULT 'before',
  turnaround     VARCHAR(60)   NULL,
  status         ENUM('live','hidden') NOT NULL DEFAULT 'live',
  sort_order     INT           NOT NULL DEFAULT 0,
  created_at     DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_service_slug (slug),
  KEY idx_service_provider (provider_type, provider_role, provider_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_service_orders (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  service_id     INT           NOT NULL,
  buyer_role     VARCHAR(20)   NOT NULL,
  buyer_id       INT           NOT NULL,
  qty            INT           NOT NULL DEFAULT 1,
  amount         DECIMAL(10,2) NOT NULL DEFAULT 0,
  payment_timing ENUM('before','after') NOT NULL DEFAULT 'before',
  payment_status ENUM('unpaid','pending','paid','pay_after','refunded') NOT NULL DEFAULT 'unpaid',
  payment_id     INT           NULL,      -- sky_payments.id
  status         ENUM('requested','accepted','in_progress','delivered','cancelled') NOT NULL DEFAULT 'requested',
  brief          TEXT          NULL,
  pipeline_id    INT           NULL,
  created_at     DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_svc_order_buyer (buyer_role, buyer_id),
  KEY idx_svc_order_service (service_id),
  CONSTRAINT fk_svc_order_service FOREIGN KEY (service_id) REFERENCES sky_automation_services (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Sky Brand stores / warehouses (later: retail stores too) and their contact people.
CREATE TABLE IF NOT EXISTS sky_stores (
  id                INT AUTO_INCREMENT PRIMARY KEY,
  slug              VARCHAR(120)  NOT NULL,
  name              VARCHAR(160)  NOT NULL,
  kind              ENUM('warehouse','store','hub') NOT NULL DEFAULT 'warehouse',
  address_line      VARCHAR(255)  NOT NULL,
  area              VARCHAR(120)  NULL,
  city              VARCHAR(80)   NOT NULL,
  state             VARCHAR(80)   NOT NULL,
  pincode           VARCHAR(10)   NOT NULL,
  country           VARCHAR(60)   NOT NULL DEFAULT 'India',
  lat               DECIMAL(10,7) NULL,
  lng               DECIMAL(10,7) NULL,
  services          LONGTEXT      NULL,   -- JSON list of what the site offers
  hours             VARCHAR(120)  NULL,
  capacity_sqft     INT           NULL,
  rate_per_sqft     DECIMAL(8,2)  NULL,   -- ₹ per sq ft per month, for booking estimates
  image             VARCHAR(255)  NULL,
  is_active         TINYINT(1)    NOT NULL DEFAULT 1,
  sort_order        INT           NOT NULL DEFAULT 0,
  created_at        DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_store_slug (slug),
  KEY idx_store_city (city, pincode)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_store_contacts (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  store_id   INT          NOT NULL,
  name       VARCHAR(120) NOT NULL,
  role       VARCHAR(80)  NOT NULL,
  phone      VARCHAR(20)  NULL,
  email      VARCHAR(120) NULL,
  is_primary TINYINT(1)   NOT NULL DEFAULT 0,
  sort_order INT          NOT NULL DEFAULT 0,
  UNIQUE KEY uq_store_contact (store_id, role),
  CONSTRAINT fk_store_contact FOREIGN KEY (store_id) REFERENCES sky_stores (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_warehouse_bookings (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  store_id        INT           NOT NULL,
  member_role     VARCHAR(20)   NOT NULL,
  member_id       INT           NOT NULL,
  space_sqft      INT           NOT NULL,
  duration_months INT           NOT NULL,
  goods_type      VARCHAR(120)  NOT NULL,
  start_date      DATE          NULL,
  contact_phone   VARCHAR(20)   NULL,
  notes           VARCHAR(1000) NULL,
  est_amount      DECIMAL(10,2) NULL,
  payment_status  ENUM('unpaid','pending','paid') NOT NULL DEFAULT 'unpaid',
  payment_id      INT           NULL,     -- sky_payments.id
  status          ENUM('requested','quoted','confirmed','active','ended','cancelled') NOT NULL DEFAULT 'requested',
  created_at      DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_wh_member (member_role, member_id),
  KEY idx_wh_store (store_id, status),
  CONSTRAINT fk_wh_store FOREIGN KEY (store_id) REFERENCES sky_stores (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
