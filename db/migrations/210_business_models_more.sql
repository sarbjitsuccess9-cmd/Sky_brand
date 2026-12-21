-- Round 12: bids for auctions and tenders. Menu orders, memberships and donation pledges reuse sky_bookings (kind menu|plan|campaign|auction).
CREATE TABLE IF NOT EXISTS sky_bids (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  offer_id      INT UNSIGNED NOT NULL,
  eb_vendor_id  INT UNSIGNED NOT NULL,
  name          VARCHAR(120) NOT NULL,
  phone         VARCHAR(24)  NOT NULL,
  email         VARCHAR(160) NULL,
  amount        DECIMAL(12,2) NOT NULL,
  note          VARCHAR(400) NULL,
  status        VARCHAR(8)   NOT NULL DEFAULT 'live' COMMENT 'live|won|void',
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_bid_offer (offer_id, amount),
  KEY idx_bid_owner (eb_vendor_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
