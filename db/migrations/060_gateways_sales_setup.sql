-- 060: merchant payment gateways, subscription billing cycles on products, upcoming sales (opt-in).
-- New tables only; legacy tables are untouched. Idempotent.

-- A business's own payment gateway (Razorpay / Cashfree / Paytm). Secrets are AES-256-GCM encrypted by the app.
CREATE TABLE IF NOT EXISTS sky_merchant_gateways (
  id             INT          NOT NULL AUTO_INCREMENT,
  eb_vendor_id   INT          NOT NULL,                              -- eb_vendor_list.id
  gateway        ENUM('razorpay','cashfree','paytm') NOT NULL,
  mode           ENUM('test','live') NOT NULL DEFAULT 'test',
  key_id         VARCHAR(160) NOT NULL,                              -- Razorpay key id / Cashfree app id / Paytm MID
  secret_enc     TEXT         NOT NULL,                              -- iv.tag.ciphertext (base64) — never sent to the browser
  extra_enc      TEXT         NULL,                                  -- encrypted JSON: paytm merchant key, website name, webhook secret
  secret_last4   VARCHAR(4)   NOT NULL DEFAULT '',                   -- for the masked display only
  webhook_token  VARCHAR(40)  NOT NULL,                              -- unguessable id used in the webhook URL
  status         ENUM('saved','verified','invalid') NOT NULL DEFAULT 'saved',
  last_error     VARCHAR(255) NULL,
  is_default     TINYINT(1)   NOT NULL DEFAULT 0,
  verified_at    DATETIME     NULL,
  created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_merchant_gateway (eb_vendor_id, gateway),
  UNIQUE KEY uq_merchant_gateway_token (webhook_token)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Payments taken through a merchant's gateway (one row per gateway order).
CREATE TABLE IF NOT EXISTS sky_gateway_orders (
  id               INT           NOT NULL AUTO_INCREMENT,
  eb_vendor_id     INT           NOT NULL,
  gateway          ENUM('razorpay','cashfree','paytm') NOT NULL,
  ref              VARCHAR(64)   NOT NULL,                           -- the shop's own order code
  gateway_order_id VARCHAR(80)   NOT NULL,
  amount           DECIMAL(12,2) NOT NULL,
  currency         CHAR(3)       NOT NULL DEFAULT 'INR',
  status           ENUM('created','paid','failed') NOT NULL DEFAULT 'created',
  gateway_payment_id VARCHAR(80) NULL,
  created_at       DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  paid_at          DATETIME      NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_gateway_order (gateway, gateway_order_id),
  KEY idx_gateway_orders_ref (eb_vendor_id, ref)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One-time vs subscription products. No row = one-time.
CREATE TABLE IF NOT EXISTS sky_product_billing (
  product_id  INT           NOT NULL,                                -- product_list.id
  cycle       ENUM('one_time','monthly','quarterly','yearly') NOT NULL DEFAULT 'one_time',
  price       DECIMAL(12,2) NULL,                                    -- price per cycle (defaults to the product price)
  trial_days  INT           NOT NULL DEFAULT 0,
  updated_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (product_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Upcoming sales created by staff; businesses and sellers opt products in.
CREATE TABLE IF NOT EXISTS sky_sales (
  id            INT          NOT NULL AUTO_INCREMENT,
  slug          VARCHAR(80)  NOT NULL,
  name          VARCHAR(160) NOT NULL,
  tagline       VARCHAR(255) NULL,
  description   TEXT         NULL,
  banner_image  VARCHAR(255) NULL,
  starts_at     DATETIME     NOT NULL,
  ends_at       DATETIME     NOT NULL,
  min_discount  TINYINT      NOT NULL DEFAULT 10,                    -- % off the regular price required to join
  category_ids  VARCHAR(500) NULL,                                   -- comma separated category_list.id; empty = every category
  auto_approve  TINYINT(1)   NOT NULL DEFAULT 0,
  status        ENUM('draft','published','archived') NOT NULL DEFAULT 'published',
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_sky_sales_slug (slug),
  KEY idx_sky_sales_window (status, starts_at, ends_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_sale_entries (
  id          INT           NOT NULL AUTO_INCREMENT,
  sale_id     INT           NOT NULL,
  product_id  INT           NOT NULL,
  owner_role  ENUM('entrepreneur','vendor','retailer') NOT NULL,
  owner_id    INT           NOT NULL,
  sale_price  DECIMAL(12,2) NOT NULL,
  status      ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  note        VARCHAR(255)  NULL,
  created_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_sale_product (sale_id, product_id),
  KEY idx_sale_entries_owner (owner_role, owner_id),
  KEY idx_sale_entries_status (sale_id, status),
  CONSTRAINT fk_sale_entries_sale FOREIGN KEY (sale_id) REFERENCES sky_sales (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Route "gateway:<name>" chats and callbacks to the billing team.
UPDATE sky_support_teams SET topic_prefixes = CONCAT(topic_prefixes, ',gateway')
 WHERE team_key = 'billing' AND NOT FIND_IN_SET('gateway', topic_prefixes);
