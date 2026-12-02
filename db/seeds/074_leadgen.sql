-- Lead generator reference data (re-runnable).
INSERT IGNORE INTO sky_platforms (slug, name, kind, domains, legacy_code, color, blurb, sort_order) VALUES
  ('amazon', 'Amazon', 'marketplace', 'amazon.in,amazon.com,amzn.in,amzn.to', 'amazon', 'from-[#232f3e] to-[#ff9900]', 'India''s biggest marketplace — Prime buyers in every pin code.', 10),
  ('flipkart', 'Flipkart', 'marketplace', 'flipkart.com,fkrt.it', 'flipkart', 'from-[#2874f0] to-[#ffe500]', 'Huge reach in tier 2 and 3 cities.', 20),
  ('meesho', 'Meesho', 'marketplace', 'meesho.com,msho.in', 'meesho', 'from-[#570a57] to-[#f43397]', 'Zero-commission reselling for value buyers.', 30),
  ('jiomart', 'JioMart', 'marketplace', 'jiomart.com', 'jiomart', 'from-[#0078ad] to-[#d71f26]', 'Grocery, home and lifestyle with Jio reach.', 40),
  ('ondc', 'ONDC', 'marketplace', '*', 'ondc', 'from-[#0b3d91] to-[#22d3ee]', 'India''s open network — one listing, many buyer apps.', 50),
  ('indiamart', 'IndiaMART', 'b2b', 'indiamart.com', NULL, 'from-[#2e3192] to-[#00a8e8]', 'B2B buyers searching for suppliers every minute.', 60),
  ('tradeindia', 'TradeIndia', 'b2b', 'tradeindia.com', NULL, 'from-[#0b5394] to-[#f6b26b]', 'Bulk enquiries from traders and exporters.', 70),
  ('shopify', 'Shopify', 'marketplace', '*', 'shopify', 'from-[#5e8e3e] to-[#95bf47]', 'Your own online store on Shopify.', 80),
  ('woo', 'WooCommerce', 'marketplace', '*', 'woo', 'from-[#7f54b3] to-[#a46497]', 'Your WordPress store, synced.', 90),
  ('instagram', 'Instagram Shop', 'social_shop', 'instagram.com,instagr.am', 'instagram', 'from-[#833ab4] via-[#fd1d1d] to-[#fcb045]', 'Sell from reels, stories and your profile.', 100),
  ('facebook', 'Facebook Shop', 'social_shop', 'facebook.com,fb.com,fb.me,m.facebook.com', NULL, 'from-[#1877f2] to-[#42a5f5]', 'Shops, Marketplace and groups.', 110),
  ('whatsapp', 'WhatsApp Business', 'social_shop', 'wa.me,whatsapp.com,api.whatsapp.com', NULL, 'from-[#075e54] to-[#25d366]', 'Catalogue and orders on chat.', 120),
  ('google_business', 'Google Business Profile', 'local', 'g.page,goo.gl,maps.app.goo.gl,google.com,business.site', NULL, 'from-[#4285f4] via-[#34a853] to-[#fbbc05]', 'Show up on Maps and local search.', 130),
  ('justdial', 'Justdial', 'local', 'justdial.com,jsdl.in', NULL, 'from-[#0f4c81] to-[#ff7a00]', 'Local discovery for shops and services.', 140),
  ('amazon_ads', 'Amazon Ads', 'ads', '*', NULL, 'from-[#232f3e] to-[#ff9900]', 'Sponsored Products & Brands — impressions, clicks, spend, ACOS, sales.', 200),
  ('meta', 'Facebook, Instagram & Click-to-WhatsApp', 'ads', '*', NULL, 'from-[#1877f2] via-[#e1306c] to-[#25d366]', 'Reach, impressions, spend and conversions across Meta.', 210),
  ('google_ads', 'YouTube & Google Ads', 'ads', '*', NULL, 'from-[#ff0000] via-[#4285f4] to-[#fbbc05]', 'YouTube, Search and Display through the Google Ads API.', 220);

INSERT IGNORE INTO leadgen_packs (slug, name, impressions, est_leads, price, per_lead, is_featured, sort_order) VALUES
  ('spark-5k', 'Spark 5K', 5000, 25, 499.00, 20.00, 0, 10),
  ('boost-20k', 'Boost 20K', 20000, 110, 1799.00, 16.35, 1, 20),
  ('surge-50k', 'Surge 50K', 50000, 300, 3999.00, 13.33, 0, 30),
  ('blitz-150k', 'Blitz 150K', 150000, 1000, 9999.00, 10.00, 0, 40);
