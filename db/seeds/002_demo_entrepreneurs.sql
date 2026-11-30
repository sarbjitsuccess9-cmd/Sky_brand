-- Demo entrepreneur accounts (Business Engine users). Remove before going live if you want an empty platform.
-- Logins:  meera@halodecor.in / demo1234   (main demo account, Halo Decor)
--          arjun@voltride.in / demo1234 · sana@lumenwellness.in / demo1234 · kabir@kabirexports.com / demo1234
--          business@test.com / password123  (row 200 from the original dump, legacy MD5 password)

UPDATE eb_vendor_list SET
  profile_image = '/demo/logos/neha-digital.svg',
  business_type = 'sole_proprietorship',
  business_category = 'web_development',
  business_subcategory = 'Websites & compliance services',
  business_description = 'Websites, hosting and GST/trademark filing for small businesses across Maharashtra.',
  industry_sector = 'technology',
  business_city = 'Mumbai', business_state = 'Maharashtra', business_country = 'India',
  subscription_plan = 'growth', subscription_id = 'TRIAL-EBUS200',
  subscription_start_date = CURDATE() - INTERVAL 40 DAY, subscription_end_date = CURDATE() + INTERVAL 50 DAY,
  is_verified = 1, profile_completion_percentage = 70
WHERE id = 200;

INSERT INTO eb_vendor_list
  (id, user_id, password, name, mobile, email, profile_image, banner_image, gstin, pan_number,
   subscription_id, subscription_plan, subscription_start_date, subscription_end_date,
   business_name, business_type, business_category, business_subcategory, business_description, business_preference,
   industry_sector, years_in_business, annual_turnover, employee_count,
   business_address, business_city, business_state, business_pincode, business_country,
   website_url, instagram_url, personal_message, is_verified, is_active, is_featured, profile_completion_percentage, registration_date)
VALUES
  (201, 'EBUS201', '$2b$10$xCLmv2ho3n8RLbkiA9tFYuJyTSW9J7ASOWwknoas1sS8NAgRt.VhS', 'Meera Kulkarni', '9822014201', 'meera@halodecor.in',
   '/demo/logos/halo-decor.svg', '/media/products/p-desk-lamp.jpg', '27AABCH1234M1Z5', 'AABCH1234M',
   'TRIAL-EBUS201', 'growth', CURDATE() - INTERVAL 16 DAY, CURDATE() + INTERVAL 74 DAY,
   'Halo Decor', 'sole_proprietorship', 'furniture_store', 'Lighting & decor',
   'Hand-turned walnut lamps, candles and slow-living furniture made with a father–son workshop in Pune.',
   '{"idea":"Hand-made lighting for calm homes","platforms":["b2c","ecommerce"],"source":"wizard"}',
   'retail', 2, 1800000.00, 6, 'Plot 14, Baner Road', 'Pune', 'Maharashtra', '411045', 'India',
   NULL, 'https://instagram.com/halodecor', 'A quieter kind of light.', 1, 1, 1, 85, NOW() - INTERVAL 16 DAY),
  (202, 'EBUS202', '$2b$10$xCLmv2ho3n8RLbkiA9tFYuJyTSW9J7ASOWwknoas1sS8NAgRt.VhS', 'Arjun Rao', '9845014202', 'arjun@voltride.in',
   '/demo/logos/voltride.svg', '/media/products/p-electric-scooter.jpg', '29AACCV5678N1Z2', 'AACCV5678N',
   'SUB-EBUS202', 'accelerator', CURDATE() - INTERVAL 120 DAY, CURDATE() + INTERVAL 245 DAY,
   'VoltRide EV', 'pvt_ltd', 'ev_charging', 'Electric scooters & e-bikes',
   'Electric scooters, e-bikes and home solar kits for Bengaluru commuters — test rides at our Indiranagar studio.',
   '{"idea":"EVs for the last mile","platforms":["b2c","automobile"],"source":"wizard"}',
   'mobility', 3, 42000000.00, 24, '100 Feet Road, Indiranagar', 'Bengaluru', 'Karnataka', '560038', 'India',
   NULL, 'https://instagram.com/voltride.ev', 'Ride the quiet revolution.', 1, 1, 1, 95, NOW() - INTERVAL 120 DAY),
  (203, 'EBUS203', '$2b$10$xCLmv2ho3n8RLbkiA9tFYuJyTSW9J7ASOWwknoas1sS8NAgRt.VhS', 'Sana Sheikh', '9820014203', 'sana@lumenwellness.in',
   '/demo/logos/lumen-wellness.svg', '/media/banners/banner-wellness.jpg', NULL, 'AAKPS9012Q',
   'TRIAL-EBUS203', 'growth', CURDATE() - INTERVAL 30 DAY, CURDATE() + INTERVAL 60 DAY,
   'Lumen Wellness', 'llp', 'nutrition_diet', 'Supplements & superfoods',
   'Clean-label supplements, single-estate teas and raw honey for calmer, stronger days.',
   '{"idea":"Clean nutrition for busy people","platforms":["b2c","ecommerce"],"source":"wizard"}',
   'health', 1, 650000.00, 3, 'Bandra West', 'Mumbai', 'Maharashtra', '400050', 'India',
   NULL, 'https://instagram.com/lumen.wellness', 'Feel lighter, live longer.', 1, 1, 1, 75, NOW() - INTERVAL 30 DAY),
  (204, 'EBUS204', '$2b$10$xCLmv2ho3n8RLbkiA9tFYuJyTSW9J7ASOWwknoas1sS8NAgRt.VhS', 'Kabir Mehta', '9825014204', 'kabir@kabirexports.com',
   '/demo/logos/kabir-exports.svg', '/media/business/biz-import-export.jpg', '24AAFCK3456P1Z9', 'AAFCK3456P',
   'SUB-EBUS204', 'enterprise', CURDATE() - INTERVAL 300 DAY, CURDATE() + INTERVAL 65 DAY,
   'Kabir Exports', 'pvt_ltd', 'import_export', 'Textiles, tea & private label',
   'Export-quality textiles, bulk tea and private-label leather for retailers in India, UAE and the UK.',
   '{"idea":"Indian craft for global retail","platforms":["b2b","import_export","manufacturing"],"source":"wizard"}',
   'trading', 9, 185000000.00, 64, 'Ring Road, Udhna', 'Surat', 'Gujarat', '394210', 'India',
   'https://kabirexports.com', NULL, 'Craft at scale.', 1, 1, 1, 100, NOW() - INTERVAL 300 DAY);
