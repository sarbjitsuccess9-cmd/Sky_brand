-- Checkout per seller + buyer returns (fork B).

-- One row per seller parcel in an order: who ships it, what courier charge applied and why.
-- seller_role: sky (Sky Brand / legacy products) | entrepreneur (eb_vendor_list) | vendor (vendor_list) | retailer (b_vendor_list)
CREATE TABLE IF NOT EXISTS sky_order_shipping (
  id           INT           NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_id     INT           NOT NULL,                 -- order_list.id
  seller_role  VARCHAR(20)   NOT NULL,
  seller_id    INT           NOT NULL DEFAULT 0,       -- 0 for sky
  seller_name  VARCHAR(200)  NULL,
  items_total  DECIMAL(12,2) NOT NULL DEFAULT 0,
  charge       DECIMAL(10,2) NOT NULL DEFAULT 0,       -- courier charge paid for this parcel
  eta_days     TINYINT       NULL,
  rule         VARCHAR(120)  NULL,                     -- e.g. "City rate · Mumbai", "Store default", "Free over ₹999"
  created_at   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_ship_order (order_id),
  KEY idx_ship_seller (seller_role, seller_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Buyer-initiated returns reuse seller_returns (Seller Hub). Extra columns:
--   requested_by = buyer | seller · client_id = client_list.id when a signed-in shopper asked · photos = JSON array of upload URLs.
-- seller_role there may also be 'sky' (seller_id 0) or 'entrepreneur' for products not sold through the Seller Hub.
ALTER TABLE seller_returns
  ADD COLUMN IF NOT EXISTS requested_by VARCHAR(20) NOT NULL DEFAULT 'seller',
  ADD COLUMN IF NOT EXISTS client_id    INT         NULL,
  ADD COLUMN IF NOT EXISTS photos       TEXT        NULL;
CREATE INDEX IF NOT EXISTS idx_returns_order ON seller_returns (order_id, order_item_id);
