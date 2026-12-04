-- DEMO supply network (SEED_DEMO=1 only — also guarded: every statement needs the demo account Halo Decor (eb_vendor_list 201 meera@halodecor.in),
-- so it does nothing on a live database even if it is run by mistake). Register in scripts/db-migrate.mjs DEMO_SEEDS.
-- Plans for the demo: Halo Decor = Ascend (pipeline builder), Kabir Exports = Summit (pay-after on Sky services).
UPDATE eb_vendor_list SET sky_plan = 'ascend', subscription_plan = 'accelerator' WHERE id = 201 AND email = 'meera@halodecor.in' AND (sky_plan IS NULL OR sky_plan IN ('starter','growth','spark','ignite'));
UPDATE eb_vendor_list SET sky_plan = 'summit', subscription_plan = 'enterprise' WHERE id = 204 AND email = 'kabir@kabirexports.com' AND (sky_plan IS NULL OR sky_plan IN ('starter','growth','spark','ignite','ascend','accelerator'));

-- Bulk (B2B, MOQ) products of the demo B2B seller Kraft & Bulk Traders (vendor_list 501), if the Seller Hub demo is loaded.
INSERT IGNORE INTO sky_product_channels (product_id, channel, moq, listed_by_role, listed_by_id)
SELECT p.id, 'b2b', 10, 'vendor', 501 FROM product_list p
WHERE p.id IN (601, 602) AND p.vendor_id = 501 AND EXISTS (SELECT 1 FROM eb_vendor_list WHERE id = 201 AND email = 'meera@halodecor.in');
INSERT IGNORE INTO sky_product_channels (product_id, channel, moq, listed_by_role, listed_by_id)
SELECT p.id, 'b2b', 5, 'vendor', 501 FROM product_list p
WHERE p.id = 603 AND p.vendor_id = 501 AND EXISTS (SELECT 1 FROM eb_vendor_list WHERE id = 201 AND email = 'meera@halodecor.in');

-- Connections: Halo ⇄ Kraft & Bulk (accepted), Kabir buys from Kraft (accepted), VoltRide asks Halo (pending, waiting on Meera).
INSERT IGNORE INTO sky_supply_connections (id, from_role, from_id, to_role, to_id, relation, note, status, responded_at)
SELECT 9001, 'entrepreneur', 201, 'vendor', 501, 'supplier', 'We need wooden packaging cartons and bulk wax in MOQ lots.', 'accepted', NOW() - INTERVAL 5 DAY
FROM eb_vendor_list WHERE id = 201 AND email = 'meera@halodecor.in' AND EXISTS (SELECT 1 FROM vendor_list WHERE id = 501);
INSERT IGNORE INTO sky_supply_connections (id, from_role, from_id, to_role, to_id, relation, note, status, responded_at)
SELECT 9002, 'entrepreneur', 204, 'vendor', 501, 'supplier', 'Interested in your tea for export.', 'accepted', NOW() - INTERVAL 3 DAY
FROM eb_vendor_list WHERE id = 201 AND email = 'meera@halodecor.in' AND EXISTS (SELECT 1 FROM vendor_list WHERE id = 501);
INSERT IGNORE INTO sky_supply_connections (id, from_role, from_id, to_role, to_id, relation, note, status)
SELECT 9003, 'entrepreneur', 202, 'entrepreneur', 201, 'partner', 'Your lamps would look great in our Indiranagar studio. Open to a partnership?', 'pending'
FROM eb_vendor_list WHERE id = 201 AND email = 'meera@halodecor.in';

INSERT IGNORE INTO sky_supply_messages (id, connection_id, sender_role, sender_id, body, created_at)
SELECT 9001, 9001, 'entrepreneur', 201, 'Hi! What is the MOQ and lead time on 20 kg carton lots?', NOW() - INTERVAL 4 DAY FROM sky_supply_connections WHERE id = 9001;
INSERT IGNORE INTO sky_supply_messages (id, connection_id, sender_role, sender_id, body, created_at)
SELECT 9002, 9001, 'vendor', 501, 'Hello Meera — MOQ is 10 cartons, dispatch in 3 working days from Bengaluru.', NOW() - INTERVAL 4 DAY + INTERVAL 2 HOUR FROM sky_supply_connections WHERE id = 9001;
INSERT IGNORE INTO sky_supply_messages (id, connection_id, sender_role, sender_id, body, created_at)
SELECT 9003, 9001, 'vendor', 501, 'Happy to send a sample set if you share your pincode.', NOW() - INTERVAL 1 DAY FROM sky_supply_connections WHERE id = 9001;

-- Member-listed automation services (Sky's own are in 075_supply.sql).
INSERT IGNORE INTO sky_automation_services (slug, provider_type, provider_role, provider_id, name, category, description, price, unit, payment_timing, turnaround, sort_order)
SELECT 'export-docs-freight-kabir', 'member', 'entrepreneur', 204, 'Export documentation & freight booking', 'logistics',
  'Kabir Exports prepares your shipping bill, invoice, packing list and books sea/air freight for UAE and UK lanes.', 3500, 'per shipment', 'before', '2 working days', 200
FROM eb_vendor_list WHERE id = 201 AND email = 'meera@halodecor.in';
INSERT IGNORE INTO sky_automation_services (slug, provider_type, provider_role, provider_id, name, category, description, price, unit, payment_timing, turnaround, sort_order)
SELECT 'bulk-pack-label-kraft', 'member', 'vendor', 501, 'Bulk packing & private-label stickering', 'operations',
  'We pack, label and barcode your goods in carton lots at our Bengaluru unit.', 12, 'per unit', 'before', '4 working days', 210
FROM eb_vendor_list WHERE id = 201 AND email = 'meera@halodecor.in' AND EXISTS (SELECT 1 FROM vendor_list WHERE id = 501);

-- Halo Decor ordered the Sky courier service (a delivered one, rated) and Kabir's freight service (waiting for payment).
INSERT IGNORE INTO sky_service_orders (id, service_id, buyer_role, buyer_id, qty, amount, payment_timing, payment_status, status, brief)
SELECT 9001, s.id, 'entrepreneur', 201, 1, s.price, 'before', 'paid', 'delivered', 'Courier labels for our Pune dispatches.'
FROM sky_automation_services s WHERE s.slug = 'sky-courier-booking' AND EXISTS (SELECT 1 FROM eb_vendor_list WHERE id = 201 AND email = 'meera@halodecor.in');
INSERT IGNORE INTO sky_service_orders (id, service_id, buyer_role, buyer_id, qty, amount, payment_timing, payment_status, status, brief)
SELECT 9002, s.id, 'entrepreneur', 201, 1, s.price, 'before', 'unpaid', 'requested', 'First sample shipment of lamps to Dubai.'
FROM sky_automation_services s WHERE s.slug = 'export-docs-freight-kabir' AND EXISTS (SELECT 1 FROM eb_vendor_list WHERE id = 201 AND email = 'meera@halodecor.in');

-- Ratings.
INSERT IGNORE INTO sky_ratings (target_type, target_role, target_id, rater_role, rater_id, stars, comment)
SELECT 'supplier', 'vendor', 501, 'entrepreneur', 204, 5, 'Consistent quality and quick dispatch.' FROM sky_supply_connections WHERE id = 9002;
INSERT IGNORE INTO sky_ratings (target_type, target_role, target_id, rater_role, rater_id, stars, comment)
SELECT 'supplier', 'vendor', 501, 'entrepreneur', 201, 4, 'Good packaging, replies fast.' FROM sky_supply_connections WHERE id = 9001;
INSERT IGNORE INTO sky_ratings (target_type, target_role, target_id, rater_role, rater_id, stars, comment)
SELECT 'service', '', s.id, 'entrepreneur', 201, 5, 'Saved us an hour a day.' FROM sky_automation_services s WHERE s.slug = 'sky-courier-booking' AND EXISTS (SELECT 1 FROM sky_service_orders WHERE id = 9001);
INSERT IGNORE INTO sky_ratings (target_type, target_role, target_id, rater_role, rater_id, stars, comment)
SELECT 'service', '', s.id, 'entrepreneur', 204, 4, 'Reliable.' FROM sky_automation_services s WHERE s.slug = 'sky-courier-booking' AND EXISTS (SELECT 1 FROM sky_service_orders WHERE id = 9001);

-- Halo Decor's pipeline + a reorder rule.
INSERT IGNORE INTO sky_pipelines (id, owner_role, owner_id, name, description, status)
SELECT 9001, 'entrepreneur', 201, 'Lamp supply chain', 'Wood and wax in, finished lamps out to Pune and online buyers.', 'active'
FROM eb_vendor_list WHERE id = 201 AND email = 'meera@halodecor.in';
INSERT IGNORE INTO sky_pipeline_steps (id, pipeline_id, position, kind, label, ref_type, ref_id, config)
SELECT 9001, 9001, 0, 'supplier', 'Kraft & Bulk Traders', 'connection', '9001', '{"note":"Cartons + wax, 3-day dispatch"}' FROM sky_pipelines WHERE id = 9001
UNION ALL SELECT 9002, 9001, 1, 'warehouse', 'Sky Brand Warehouse — Kewal Park', 'store', CAST(s.id AS CHAR), '{}' FROM sky_pipelines pl JOIN sky_stores s ON s.slug = 'kewal-park-delhi' WHERE pl.id = 9001
UNION ALL SELECT 9003, 9001, 2, 'me', 'Halo Decor workshop — finishing & QC', NULL, NULL, '{"note":"Hand-finished in Pune"}' FROM sky_pipelines WHERE id = 9001
UNION ALL SELECT 9004, 9001, 3, 'automation', 'Courier booking & tracking updates', 'service', CAST(a.id AS CHAR), '{}' FROM sky_pipelines pl JOIN sky_automation_services a ON a.slug = 'sky-courier-booking' WHERE pl.id = 9001
UNION ALL SELECT 9005, 9001, 4, 'channel', 'My Sky storefront', 'channel', 'storefront', '{}' FROM sky_pipelines WHERE id = 9001
UNION ALL SELECT 9006, 9001, 5, 'customer', 'Customer', NULL, NULL, '{"note":"Delivery in 3–5 days"}' FROM sky_pipelines WHERE id = 9001;
INSERT IGNORE INTO sky_reorder_rules (owner_role, owner_id, product_id, reorder_point, reorder_qty, supplier_connection_id, pipeline_id)
SELECT 'entrepreneur', 201, p.id, 12, 40, 9001, 9001 FROM product_list p
WHERE p.eb_vendor_id = 201 AND p.delete_flag = 0 AND EXISTS (SELECT 1 FROM sky_supply_connections WHERE id = 9001) ORDER BY p.id LIMIT 1;

-- A warehouse booking request.
INSERT IGNORE INTO sky_warehouse_bookings (id, store_id, member_role, member_id, space_sqft, duration_months, goods_type, start_date, contact_phone, est_amount, status)
SELECT 9001, s.id, 'entrepreneur', 201, 250, 3, 'Handmade walnut lamps & candles, ~180 cartons', CURDATE() + INTERVAL 14 DAY, '9822014201', s.rate_per_sqft * 250 * 3, 'requested'
FROM sky_stores s WHERE s.slug = 'kewal-park-delhi' AND EXISTS (SELECT 1 FROM eb_vendor_list WHERE id = 201 AND email = 'meera@halodecor.in');
