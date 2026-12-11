-- Sky market chart (MK): defaults, feature switches, series and ILLUSTRATIVE starter history (is_seed = 1).
-- Live-safe (INSERT IGNORE). The first real aggregation run replaces the starter history with real activity.

INSERT IGNORE INTO sky_market_settings (skey, svalue) VALUES
 ('weights',        '{"orders":30,"gmv":30,"signups":20,"searches":10,"visits":10}'),
 ('window_hours',   '72'),
 ('smoothing',      '0.30'),
 ('base_days',      '60'),
 ('backfill_days',  '60'),
 ('refresh_minutes','60'),
 ('client_refresh_sec','300'),
 ('min_activity',   '8'),
 ('ticker_max',     '8');

-- Feature switches (market_chart itself is registered by the admin-core seed; repeated here so this seed stands alone).
INSERT IGNORE INTO sky_feature_flags (flag_key, label, description, enabled, scope, is_system) VALUES
 ('market_chart',          'Sky market activity chart',        'Shows the platform activity index card and /market in the user panels. Turn off to hide it for everyone.', 1, 'global',   1),
 ('market_chart_customer', 'Market card: customer account',    'Show the compact Sky market card on the shopper account page.',                     1, 'customer', 1),
 ('market_chart_engine',   'Market card: Business Engine',     'Show the compact Sky market card on the Engine dashboard.',                         1, 'engine',   1),
 ('market_chart_seller',   'Market card: Seller Hub',          'Show the compact Sky market card in the Seller Hub overview.',                      1, 'seller',   1),
 ('market_chart_network',  'Market card: Network',             'Show the compact Sky market card on the network member home.',                      1, 'network',  1),
 ('market_chart_public',   'Market page: visitors (signed out)','Let people who are not signed in open /market. Off = sign-in required.',            1, 'global',   1);

-- Series registry.
INSERT IGNORE INTO sky_market_series (series, kind, label, enabled, ticker, sort_order, source) VALUES
 ('index', 'index', 'Sky Brand activity index', 1, 1, 0, 'seed');

INSERT IGNORE INTO sky_market_series (series, kind, label, enabled, ticker, sort_order, source)
SELECT CONCAT('cat:', c.id), 'category', LEFT(c.name, 160), 1, IF(c.id <= 4, 1, 0), c.id, 'seed'
FROM category_list c WHERE c.status = 1 AND c.delete_flag = 0 AND c.vendor_id = 0 AND c.eb_vendor_id IS NULL;

INSERT IGNORE INTO sky_market_series (series, kind, label, enabled, ticker, sort_order, source) VALUES
 ('state:delhi', 'state', 'Delhi', 1, 1, 1, 'seed'), ('state:maharashtra', 'state', 'Maharashtra', 1, 1, 2, 'seed'),
 ('state:karnataka', 'state', 'Karnataka', 1, 0, 3, 'seed'), ('state:gujarat', 'state', 'Gujarat', 1, 0, 4, 'seed'),
 ('state:tamil-nadu', 'state', 'Tamil Nadu', 1, 0, 5, 'seed'), ('state:uttar-pradesh', 'state', 'Uttar Pradesh', 1, 0, 6, 'seed'),
 ('state:rajasthan', 'state', 'Rajasthan', 1, 0, 7, 'seed'), ('state:haryana', 'state', 'Haryana', 1, 0, 8, 'seed'),
 ('state:west-bengal', 'state', 'West Bengal', 1, 0, 9, 'seed'), ('state:telangana', 'state', 'Telangana', 1, 0, 10, 'seed'),
 ('state:kerala', 'state', 'Kerala', 1, 0, 11, 'seed'), ('state:punjab', 'state', 'Punjab', 1, 0, 12, 'seed'),
 ('type:customer', 'type', 'Shoppers', 1, 0, 1, 'seed'), ('type:entrepreneur', 'type', 'Entrepreneurs', 1, 0, 2, 'seed'),
 ('type:vendor', 'type', 'B2B sellers', 1, 0, 3, 'seed'), ('type:retailer', 'type', 'Retail sellers', 1, 0, 4, 'seed'),
 ('type:network', 'type', 'Network members', 1, 0, 5, 'seed'), ('type:franchise', 'type', 'Franchise', 1, 0, 6, 'seed');

-- Illustrative starter history: 30 days of smooth hourly ticks per series (gentle trend + two slow waves + a daily rhythm).
INSERT IGNORE INTO sky_market_ticks (series, bucket_at, value, activity, is_seed)
SELECT s.series, t.ts,
  ROUND(100 + 0.012 * t.i + IF(s.kind = 'index', 4.2, 8.5) * SIN(t.i / (41 + (CRC32(s.series) MOD 17))) + IF(s.kind = 'index', 1.6, 3.4) * SIN(t.i / (9 + (CRC32(s.series) MOD 5)) + (CRC32(s.series) MOD 7))
      + 2.2 * SIN(6.2831853 * (HOUR(t.ts) - 9) / 24), 3),
  ROUND(100 + 0.012 * t.i + IF(s.kind = 'index', 4.2, 8.5) * SIN(t.i / (41 + (CRC32(s.series) MOD 17))) + 2.2 * SIN(6.2831853 * (HOUR(t.ts) - 9) / 24), 3),
  1
FROM sky_market_series s
JOIN (
  SELECT CAST(DATE_FORMAT(NOW(), '%Y-%m-%d %H:00:00') AS DATETIME) - INTERVAL x.n HOUR AS ts, 719 - x.n AS i
  FROM (SELECT a.d + 10 * b.d + 100 * c.d AS n
        FROM (SELECT 0 d UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9) a,
             (SELECT 0 d UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9) b,
             (SELECT 0 d UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7) c) x
  WHERE x.n < 720
) t
WHERE s.source = 'seed';
