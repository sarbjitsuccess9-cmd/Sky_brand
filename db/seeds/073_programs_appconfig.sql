-- Search words for the business-type suggestions (sky_business_types.synonyms, added by migration 053).
-- Ranking weights live in src/features/business/suggest.ts: name > keywords/synonyms > sector > description.

UPDATE sky_business_types SET synonyms = 'farming farm farmer crops dairy milk poultry organic kisan agri tractor seeds fertiliser' WHERE sector = 'agriculture' AND (synonyms IS NULL OR synonyms = '');
UPDATE sky_business_types SET synonyms = 'car bike scooter garage workshop showroom spare parts dealership mechanic vehicle' WHERE sector = 'automobile' AND (synonyms IS NULL OR synonyms = '');
UPDATE sky_business_types SET synonyms = 'wholesale trading distributor supplier bulk dealer stockist trade b2b moq' WHERE sector = 'b2b-wholesale' AND (synonyms IS NULL OR synonyms = '');
UPDATE sky_business_types SET synonyms = 'beauty salon parlour spa makeup skincare cosmetics grooming barber wellness massage' WHERE sector = 'beauty-wellness' AND (synonyms IS NULL OR synonyms = '');
UPDATE sky_business_types SET synonyms = 'builder contractor interior civil architect renovation plumbing electrician carpentry' WHERE sector = 'construction' AND (synonyms IS NULL OR synonyms = '');
UPDATE sky_business_types SET synonyms = 'design printing graphic studio photography video branding logo packaging art' WHERE sector = 'creative-design' AND (synonyms IS NULL OR synonyms = '');
UPDATE sky_business_types SET synonyms = 'security cyber it infrastructure firewall network audit hacking vapt cctv' WHERE sector = 'cybersecurity' AND (synonyms IS NULL OR synonyms = '');
UPDATE sky_business_types SET synonyms = 'school coaching tuition classes training institute skill course teaching edtech' WHERE sector = 'education' AND (synonyms IS NULL OR synonyms = '');
UPDATE sky_business_types SET synonyms = 'electronics gadgets mobile repair laptop computer appliance phone accessories' WHERE sector = 'electronics' AND (synonyms IS NULL OR synonyms = '');
UPDATE sky_business_types SET synonyms = 'ev electric scooter charging battery rickshaw mobility bike rental' WHERE sector = 'ev-mobility' AND (synonyms IS NULL OR synonyms = '');
UPDATE sky_business_types SET synonyms = 'events wedding media entertainment production music studio anchor dj' WHERE sector = 'events-media' AND (synonyms IS NULL OR synonyms = '');
UPDATE sky_business_types SET synonyms = 'fashion clothing garments apparel boutique textile saree tailor kurti tshirt' WHERE sector = 'fashion' AND (synonyms IS NULL OR synonyms = '');
UPDATE sky_business_types SET synonyms = 'billing accounting invoice payments gst software bookkeeping erp pos' WHERE sector = 'finance-billing' AND (synonyms IS NULL OR synonyms = '');
UPDATE sky_business_types SET synonyms = 'gym fitness yoga sports coach trainer turf academy nutrition' WHERE sector = 'fitness-sports' AND (synonyms IS NULL OR synonyms = '');
UPDATE sky_business_types SET synonyms = 'food processing fmcg packaged masala pickle snacks namkeen bakery manufacturing' WHERE sector = 'food-processing' AND (synonyms IS NULL OR synonyms = '');
UPDATE sky_business_types SET synonyms = 'restaurant cafe caf food cloud kitchen tiffin catering bakery juice bar dhaba' WHERE sector = 'food-restaurants' AND (synonyms IS NULL OR synonyms = '');
UPDATE sky_business_types SET synonyms = 'franchise distributor distribution network dealership master franchise' WHERE sector = 'franchise-distribution' AND (synonyms IS NULL OR synonyms = '');
UPDATE sky_business_types SET synonyms = 'solar green energy renewable wind biogas inverter battery panel' WHERE sector = 'green-energy' AND (synonyms IS NULL OR synonyms = '');
UPDATE sky_business_types SET synonyms = 'furniture home decor interior lighting kitchenware bedding curtains' WHERE sector = 'home-living' AND (synonyms IS NULL OR synonyms = '');
UPDATE sky_business_types SET synonyms = 'home services repair cleaning plumber electrician pest control ac service maid' WHERE sector = 'home-services' AND (synonyms IS NULL OR synonyms = '');
UPDATE sky_business_types SET synonyms = 'hotel travel tourism tours resort homestay hostel booking taxi' WHERE sector = 'hospitality-travel' AND (synonyms IS NULL OR synonyms = '');
UPDATE sky_business_types SET synonyms = 'import export exporter importer trading shipping customs iec global trade' WHERE sector = 'import-export' AND (synonyms IS NULL OR synonyms = '');
UPDATE sky_business_types SET synonyms = 'insurance loan finance investment mutual funds advisor nbfc credit' WHERE sector = 'insurance-finance' AND (synonyms IS NULL OR synonyms = '');
UPDATE sky_business_types SET synonyms = 'jewellery gold silver diamond watches luxury ornaments artificial' WHERE sector = 'jewellery-luxury' AND (synonyms IS NULL OR synonyms = '');
UPDATE sky_business_types SET synonyms = 'logistics courier cargo transport warehouse warehousing delivery fleet trucking packers movers' WHERE sector = 'logistics' AND (synonyms IS NULL OR synonyms = '');
UPDATE sky_business_types SET synonyms = 'manufacturing manufacturer factory production unit industrial oem fabrication machinery' WHERE sector = 'manufacturing' AND (synonyms IS NULL OR synonyms = '');
UPDATE sky_business_types SET synonyms = 'marketing advertising ads seo social media influencer agency digital promotion' WHERE sector = 'marketing' AND (synonyms IS NULL OR synonyms = '');
UPDATE sky_business_types SET synonyms = 'pets animals dog cat veterinary grooming pet food aquarium' WHERE sector = 'pets-animals' AND (synonyms IS NULL OR synonyms = '');
UPDATE sky_business_types SET synonyms = 'pharmacy medical medicine clinic hospital doctor diagnostic lab health dental pathology' WHERE sector = 'pharmacy-healthcare' AND (synonyms IS NULL OR synonyms = '');
UPDATE sky_business_types SET synonyms = 'consulting consultant professional services advisory freelancer agency legal hr recruitment' WHERE sector = 'professional-services' AND (synonyms IS NULL OR synonyms = '');
UPDATE sky_business_types SET synonyms = 'real estate property broker plots flats rentals developer land housing' WHERE sector = 'real-estate' AND (synonyms IS NULL OR synonyms = '');
UPDATE sky_business_types SET synonyms = 'retail ecommerce online store shop kirana grocery dropshipping d2c reselling' WHERE sector = 'retail-ecommerce' AND (synonyms IS NULL OR synonyms = '');
UPDATE sky_business_types SET synonyms = 'server hosting cloud vps domain datacenter colocation web hosting build assemble' WHERE sector = 'servers-hosting' AND (synonyms IS NULL OR synonyms = '');
UPDATE sky_business_types SET synonyms = 'social enterprise ngo trust nonprofit charity impact cooperative' WHERE sector = 'social-enterprise' AND (synonyms IS NULL OR synonyms = '');
UPDATE sky_business_types SET synonyms = 'software app saas web development website mobile app startup it company' WHERE sector = 'software-apps' AND (synonyms IS NULL OR synonyms = '');
UPDATE sky_business_types SET synonyms = 'tax gst income tax ca chartered accountant legal lawyer compliance filing audit trademark' WHERE sector = 'tax-legal' AND (synonyms IS NULL OR synonyms = '');
UPDATE sky_business_types SET synonyms = TRIM(CONCAT_WS(' ', synonyms, 'soap bath body handmade natural cosmetics skincare herbal')) WHERE slug REGEXP 'soap' AND (synonyms IS NULL OR synonyms NOT LIKE '%soap%herbal%');
UPDATE sky_business_types SET synonyms = TRIM(CONCAT_WS(' ', synonyms, 'candle fragrance handmade gifts decor wax')) WHERE slug REGEXP 'candle' AND (synonyms IS NULL OR synonyms NOT LIKE '%candle%wax%');
UPDATE sky_business_types SET synonyms = TRIM(CONCAT_WS(' ', synonyms, 'clinic doctor medical health hospital opd consultation')) WHERE slug REGEXP 'clinic' AND (synonyms IS NULL OR synonyms NOT LIKE '%clinic%consultation%');
UPDATE sky_business_types SET synonyms = TRIM(CONCAT_WS(' ', synonyms, 'salon parlour beauty hair grooming barber')) WHERE slug REGEXP 'salon' AND (synonyms IS NULL OR synonyms NOT LIKE '%salon%barber%');
UPDATE sky_business_types SET synonyms = TRIM(CONCAT_WS(' ', synonyms, 'pharmacy medical store chemist medicines drugs')) WHERE slug REGEXP 'pharmacy' AND (synonyms IS NULL OR synonyms NOT LIKE '%pharmacy%drugs%');
UPDATE sky_business_types SET synonyms = TRIM(CONCAT_WS(' ', synonyms, 'cafe coffee tea shop snacks')) WHERE slug REGEXP 'caf|cafe|coffee' AND (synonyms IS NULL OR synonyms NOT LIKE '%cafe%snacks%');
UPDATE sky_business_types SET synonyms = TRIM(CONCAT_WS(' ', synonyms, 'restaurant food kitchen dining cloud kitchen')) WHERE slug REGEXP 'restaurant|kitchen' AND (synonyms IS NULL OR synonyms NOT LIKE '%restaurant%kitchen%');
UPDATE sky_business_types SET synonyms = TRIM(CONCAT_WS(' ', synonyms, 'server hosting vps cloud datacenter infrastructure')) WHERE slug REGEXP 'server|hosting|vps|colocation' AND (synonyms IS NULL OR synonyms NOT LIKE '%server%infrastructure%');
UPDATE sky_business_types SET synonyms = TRIM(CONCAT_WS(' ', synonyms, 'gst tax filing returns ca accountant compliance')) WHERE slug REGEXP 'gst|tax|ca-practice' AND (synonyms IS NULL OR synonyms NOT LIKE '%gst%compliance%');
UPDATE sky_business_types SET synonyms = TRIM(CONCAT_WS(' ', synonyms, 'export import international trade customs iec global')) WHERE slug REGEXP 'export|import' AND (synonyms IS NULL OR synonyms NOT LIKE '%export%global%');
UPDATE sky_business_types SET synonyms = TRIM(CONCAT_WS(' ', synonyms, 'manufacturing factory production unit make')) WHERE slug REGEXP 'manufactur|making' AND (synonyms IS NULL OR synonyms NOT LIKE '%manufacturing%make%');
UPDATE sky_business_types SET synonyms = TRIM(CONCAT_WS(' ', synonyms, 'kirana grocery general store supermarket')) WHERE slug REGEXP 'grocery|kirana' AND (synonyms IS NULL OR synonyms NOT LIKE '%kirana%supermarket%');
UPDATE sky_business_types SET synonyms = TRIM(CONCAT_WS(' ', synonyms, 'courier logistics parcel delivery shipping cargo')) WHERE slug REGEXP 'courier|logistics|cargo' AND (synonyms IS NULL OR synonyms NOT LIKE '%courier%cargo%');
UPDATE sky_business_types SET synonyms = TRIM(CONCAT_WS(' ', synonyms, 'tuition coaching classes teacher tutor')) WHERE slug REGEXP 'tuition|coaching' AND (synonyms IS NULL OR synonyms NOT LIKE '%tuition%tutor%');
UPDATE sky_business_types SET synonyms = TRIM(CONCAT_WS(' ', synonyms, 'gym fitness yoga trainer workout')) WHERE slug REGEXP 'gym|fitness|yoga' AND (synonyms IS NULL OR synonyms NOT LIKE '%gym%workout%');
UPDATE sky_business_types SET synonyms = TRIM(CONCAT_WS(' ', synonyms, 'solar rooftop panel renewable energy')) WHERE slug REGEXP 'solar' AND (synonyms IS NULL OR synonyms NOT LIKE '%solar%energy%');
UPDATE sky_business_types SET synonyms = TRIM(CONCAT_WS(' ', synonyms, 'ev electric vehicle scooter charging')) WHERE slug REGEXP 'ev-|-ev|electric' AND (synonyms IS NULL OR synonyms NOT LIKE '%ev%charging%');
UPDATE sky_business_types SET synonyms = TRIM(CONCAT_WS(' ', synonyms, 'boutique clothes garments fashion tailor')) WHERE slug REGEXP 'boutique|garment|ethnic' AND (synonyms IS NULL OR synonyms NOT LIKE '%boutique%tailor%');
UPDATE sky_business_types SET synonyms = TRIM(CONCAT_WS(' ', synonyms, 'photography photographer studio shoot')) WHERE slug REGEXP 'photography|photo' AND (synonyms IS NULL OR synonyms NOT LIKE '%photography%shoot%');
UPDATE sky_business_types SET synonyms = TRIM(CONCAT_WS(' ', synonyms, 'wedding event planner decor banquet')) WHERE slug REGEXP 'wedding|event' AND (synonyms IS NULL OR synonyms NOT LIKE '%wedding%banquet%');
UPDATE sky_business_types SET synonyms = TRIM(CONCAT_WS(' ', synonyms, 'dairy milk paneer ghee curd farm')) WHERE slug REGEXP 'dairy|milk' AND (synonyms IS NULL OR synonyms NOT LIKE '%dairy%farm%');
UPDATE sky_business_types SET synonyms = TRIM(CONCAT_WS(' ', synonyms, 'bakery cake pastry bread sweets')) WHERE slug REGEXP 'bakery|cake' AND (synonyms IS NULL OR synonyms NOT LIKE '%bakery%sweets%');
UPDATE sky_business_types SET synonyms = TRIM(CONCAT_WS(' ', synonyms, 'software app saas development it')) WHERE slug REGEXP 'software|app|saas' AND (synonyms IS NULL OR synonyms NOT LIKE '%software%it%');
UPDATE sky_business_types SET synonyms = TRIM(CONCAT_WS(' ', synonyms, 'jewellery jewelry gold silver ornaments')) WHERE slug REGEXP 'jewel' AND (synonyms IS NULL OR synonyms NOT LIKE '%jewellery%ornaments%');
UPDATE sky_business_types SET synonyms = TRIM(CONCAT_WS(' ', synonyms, 'soap soaps bath body handmade natural herbal shampoo lotion')) WHERE slug REGEXP 'cosmetic|personal-care|bath|skincare|herbal|ayurved';
UPDATE sky_business_types SET synonyms = TRIM(CONCAT_WS(' ', synonyms, 'soap detergent cleaning chemicals household phenyl')) WHERE slug REGEXP 'chemical|cleaning|detergent|household|fmcg';
UPDATE sky_business_types SET synonyms = TRIM(CONCAT_WS(' ', synonyms, 'handmade craft gifts decor candles soap')) WHERE slug REGEXP 'candle|handicraft|gift|hamper';

INSERT IGNORE INTO sky_app_config (`key`, `value`, description) VALUES
  ('announcement', '{"on":true,"text":"Plans from ₹1,299 a month — Ignite comes with 2 months free","link":"/you#plans","tone":"brand"}', 'Top-of-site announcement bar'),
  ('maintenance', '{"site":false,"app":false,"message":"We are making Sky Brand better. Back in a few minutes.","until":""}', 'Maintenance screen for the website and the app (staff can still sign in)'),
  ('app', '{"min_version":"1.0.0","latest_version":"1.0.0","android_url":"","ios_url":"","force_update_message":"Please update the Sky Brand app to continue."}', 'Capacitor app versions and store links'),
  ('flags', '{"leadgen":true,"mlm_shop":true,"supply":true,"live_chat":true,"funding":true,"mlm_builder":true,"upcoming_sales":true,"gateways":true}', 'Feature switches — turn whole sections on or off'),
  ('support', '{"phone":"","email":"","whatsapp":"","hours":"24×7"}', 'Support contacts shown across the site and app'),
  ('tabbar', '[{"href":"/","label":"Home","icon":"Home"},{"href":"/shop","label":"Shop","icon":"Grid3X3"},{"href":"/you","label":"YOU","icon":"Sparkles","center":true},{"href":"/cart","label":"Cart","icon":"ShoppingBag"},{"href":"/account","label":"Account","icon":"User"}]', 'Phone tab bar items (3–5)'),
  ('hero_slides', '[]', 'Home hero slides override (empty = built-in slides)');
