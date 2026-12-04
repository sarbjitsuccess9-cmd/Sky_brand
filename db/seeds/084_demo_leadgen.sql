-- DEMO ONLY (loads with SEED_DEMO=1). Lead generator sample data for the demo accounts:
--   Halo Decor (201, Ascend)  → inside the free first month, ad history + leads
--   VoltRide (202, Accelerator) → free month over, locked (upgrade or buy packs)
--   Kabir Exports (204, Enterprise) → unlocked by plan
--   Kraft & Bulk Traders (vendor 501) → impression credits, ad history, a pending ₹150 + GST profile request
--   Urban Thread (retailer 501) → locked, Meesho setup requested

INSERT IGNORE INTO leadgen_accounts (user_role, user_id, free_until, credits, credits_used) VALUES
  ('entrepreneur', 201, CURDATE() + INTERVAL 10 DAY, 0, 0),
  ('entrepreneur', 202, CURDATE() - INTERVAL 40 DAY, 0, 0),
  ('entrepreneur', 204, CURDATE() - INTERVAL 200 DAY, 0, 0),
  ('vendor', 501, CURDATE() - INTERVAL 120 DAY, 20000, 6500),
  ('retailer', 501, CURDATE() - INTERVAL 90 DAY, 0, 0);

INSERT IGNORE INTO sky_platform_connections (user_role, user_id, platform, store_url, status, connected_at, requested_at, contact_phone) VALUES
  ('entrepreneur', 201, 'amazon', 'https://www.amazon.in/s?me=HALODECOR', 'connected', NOW() - INTERVAL 14 DAY, NULL, NULL),
  ('entrepreneur', 201, 'instagram', 'https://instagram.com/halodecor', 'connected', NOW() - INTERVAL 18 DAY, NULL, NULL),
  ('entrepreneur', 201, 'meesho', NULL, 'setup_requested', NULL, NOW() - INTERVAL 2 DAY, '9822014201'),
  ('vendor', 501, 'indiamart', 'https://www.indiamart.com/kraftbulk/', 'connected', NOW() - INTERVAL 60 DAY, NULL, NULL),
  ('vendor', 501, 'amazon', 'https://www.amazon.in/sp?seller=KRAFTBULK', 'connected', NOW() - INTERVAL 45 DAY, NULL, NULL),
  ('retailer', 501, 'flipkart', 'https://www.flipkart.com/urbanthread', 'connected', NOW() - INTERVAL 30 DAY, NULL, NULL),
  ('retailer', 501, 'meesho', NULL, 'setup_requested', NULL, NOW() - INTERVAL 1 DAY, '9876500501');

INSERT IGNORE INTO sky_domains (name, fqdn, type, owner_role, owner_id, status) VALUES
  ('halo-lighting', 'halo-lighting.skybrand.in', 'sky', 'entrepreneur', 201, 'claimed');

-- Ad accounts (history is free when you already have the account)
INSERT IGNORE INTO ad_platform_accounts (user_role, user_id, platform, account_ref, has_profile, status) VALUES
  ('entrepreneur', 201, 'amazon_ads', 'A1HALODECOR', 1, 'active'),
  ('entrepreneur', 201, 'meta', 'act_5521778890', 1, 'active'),
  ('entrepreneur', 202, 'amazon_ads', 'A2VOLTRIDE', 1, 'active'),
  ('vendor', 501, 'google_ads', '418-220-7781', 1, 'active');

INSERT IGNORE INTO sky_service_requests (requester_role, requester_id, kind, subject, plan_at_request, free_by_plan, price, gst_percent, payment_status, status, assigned_agent, contact_phone, notes, staff_notes, created_at) VALUES
  ('entrepreneur', 201, 'leadgen_setup', 'leadgen:google', 'ascend', 1, NULL, 18, 'not_required', 'done', 'Neha Arora (Sky agent)', '9822014201', 'Want walnut lamp leads from Pune and Mumbai.', 'Campaign live — 2 ad groups, ₹300/day.', NOW() - INTERVAL 9 DAY),
  ('entrepreneur', 201, 'platform_id', 'meesho', 'ascend', 1, NULL, 18, 'not_required', 'requested', NULL, '9822014201', NULL, NULL, NOW() - INTERVAL 2 DAY),
  ('vendor', 501, 'ad_profile', 'meta', NULL, 0, 150.00, 18, 'pending', 'requested', NULL, '9890011501', NULL, NULL, NOW() - INTERVAL 1 DAY);
INSERT IGNORE INTO ad_platform_accounts (user_role, user_id, platform, has_profile, status, request_id)
  SELECT 'vendor', 501, 'meta', 0, 'setup_requested', id FROM sky_service_requests WHERE requester_role = 'vendor' AND requester_id = 501 AND kind = 'ad_profile' LIMIT 1;

-- 30 days of daily numbers
INSERT IGNORE INTO ad_platform_stats (account_id, stat_date, impressions, reach, clicks, spend, conversions, sales, source)
SELECT x.id, CURDATE() - INTERVAL x.d DAY, x.imp, FLOOR(x.imp * 0.7), x.clk, ROUND(x.clk * (6 + MOD(x.d, 4)), 2), FLOOR(x.clk * 0.06), FLOOR(x.clk * 0.06) * 850, 'csv'
FROM (
  SELECT a.id, n.d, 6000 + MOD(n.d * 7919 + a.id * 131, 4000) + (30 - n.d) * 120 AS imp,
         FLOOR((6000 + MOD(n.d * 7919 + a.id * 131, 4000) + (30 - n.d) * 120) * (0.018 + MOD(n.d, 5) * 0.003)) AS clk
  FROM ad_platform_accounts a
  JOIN (SELECT t1.i + t2.i * 10 AS d FROM (SELECT 0 i UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9) t1
        CROSS JOIN (SELECT 0 i UNION ALL SELECT 1 UNION ALL SELECT 2) t2) n ON n.d < 30
  WHERE a.account_ref IN ('A1HALODECOR', 'act_5521778890', 'A2VOLTRIDE', '418-220-7781')
) x;

INSERT INTO leadgen_leads (user_role, user_id, platform, campaign, name, phone, email, city, interest, status, notes, created_at) VALUES
  ('entrepreneur', 201, 'google', 'Walnut lamps — Pune', 'Ananya Deshpande', '9823400111', 'ananya.d@example.in', 'Pune', 'Bedside lamp set, 4 pieces', 'contacted', 'Wants a gift box. Call back Friday.', NOW() - INTERVAL 1 DAY),
  ('entrepreneur', 201, 'instagram', 'Reels — slow living', 'Rohan Mehta', '9820055522', NULL, 'Mumbai', 'Custom pendant light', 'new', NULL, NOW() - INTERVAL 2 DAY),
  ('entrepreneur', 201, 'google', 'Walnut lamps — Pune', 'Kavya Nair', '9886600123', 'kavya.n@example.in', 'Bengaluru', 'Table lamp + candles', 'qualified', 'Ready to order after Diwali offers.', NOW() - INTERVAL 3 DAY),
  ('entrepreneur', 201, 'facebook', 'Home decor — West India', 'Sandeep Joshi', '9922011877', NULL, 'Nashik', 'Wholesale for 3 cafés', 'new', NULL, NOW() - INTERVAL 3 DAY),
  ('entrepreneur', 201, 'google', 'Walnut lamps — Pune', 'Meera Bhatt', '9890123400', 'meera.b@example.in', 'Pune', 'Floor lamp', 'won', 'Paid ₹14,500 on UPI.', NOW() - INTERVAL 6 DAY),
  ('entrepreneur', 201, 'whatsapp', 'Click-to-WhatsApp', 'Imran Shaikh', '9867012345', NULL, 'Thane', 'Candle gift hampers', 'contacted', NULL, NOW() - INTERVAL 7 DAY),
  ('entrepreneur', 201, 'seo', NULL, 'Priya Kulkarni', '9822233344', 'priya.k@example.in', 'Pune', 'Interior designer — trade pricing', 'qualified', 'Wants a catalogue PDF.', NOW() - INTERVAL 8 DAY),
  ('entrepreneur', 201, 'instagram', 'Reels — slow living', 'Tanvi Rao', '9845098765', NULL, 'Mysuru', 'Bedside lamp', 'lost', 'Found cheaper elsewhere.', NOW() - INTERVAL 10 DAY),
  ('entrepreneur', 204, 'google', 'Export textiles', 'Ahmed Al Nuaimi', '+971501234567', 'ahmed@gulftrade.example', 'Dubai', 'Cotton bedsheets, 5,000 pieces', 'contacted', NULL, NOW() - INTERVAL 2 DAY),
  ('entrepreneur', 204, 'google', 'Export textiles', 'Sarah Whitfield', '+447700900123', 'sarah@homeware.example', 'Leeds', 'Private-label tea range', 'new', NULL, NOW() - INTERVAL 4 DAY),
  ('vendor', 501, 'google', 'Bulk tea — Assam CTC', 'Nikhil Agarwal', '9831122334', 'nikhil@chaicorner.example', 'Kolkata', '2 tonnes CTC tea monthly', 'qualified', 'Sent rate card.', NOW() - INTERVAL 1 DAY),
  ('vendor', 501, 'google', 'RO purifiers — dealers', 'Faisal Khan', '9810099887', NULL, 'Delhi', 'Dealer pack of 25', 'new', NULL, NOW() - INTERVAL 3 DAY),
  ('vendor', 501, 'seo', NULL, 'Lakshmi Iyer', '9840022211', 'lakshmi@canteen.example', 'Chennai', 'Bulk planters for a hotel', 'contacted', NULL, NOW() - INTERVAL 5 DAY);
