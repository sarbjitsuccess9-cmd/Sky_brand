-- Demo storefront enquiries for Halo Decor (entrepreneur 201) so Engine → Enquiries isn't empty. SEED_DEMO=1 only.
INSERT INTO sky_store_enquiries (website_id, owner_id, kind, name, phone, email, preferred_at, quantity, message, status, created_at)
SELECT w.id, 201, v.kind, v.name, v.phone, v.email, v.preferred_at, v.quantity, v.message, v.status, v.created_at
FROM user_websites w
JOIN (
  SELECT 'quote' AS kind, 'Anita Deshmukh' AS name, '9820011122' AS phone, 'anita@cafecandle.in' AS email, NULL AS preferred_at, '120 lamps' AS quantity,
         'We are opening three cafés in Pune — can you quote 120 walnut table lamps with our logo engraved?' AS message, 'new' AS status, NOW() - INTERVAL 3 HOUR AS created_at
  UNION ALL SELECT 'booking', 'Rohan Kapoor', '9811100099', 'rohan.k@example.in', NOW() + INTERVAL 3 DAY, NULL,
         'Would like a showroom visit to pick lighting for a 3BHK in Baner.', 'new', NOW() - INTERVAL 1 DAY
  UNION ALL SELECT 'general', 'Meghna Iyer', '9876500011', NULL, NULL, NULL,
         'Do you deliver to Bengaluru, and how long does a custom lamp take?', 'contacted', NOW() - INTERVAL 2 DAY
) v
WHERE w.user_id = 201
  AND NOT EXISTS (SELECT 1 FROM sky_store_enquiries x WHERE x.owner_id = 201 AND x.name = v.name)
LIMIT 3;
