-- KA seed: ad inventory, Sky Ads settings, feature switches, starter keyword bank. INSERT IGNORE only — safe to re-run, never overwrites what staff changed.

INSERT IGNORE INTO sky_ad_slots (slot_key, label, description, location, formats, width, height, price_model, price, max_ads, highlight_slot, is_active, sort_order) VALUES
('home_hero', 'Home page — top banner', 'The first thing every visitor sees on the Sky Brand home page.', 'Home page, under the main header', 'image,video,text', 1200, 360, 'flat_day', 499, 1, 'home_hero', 1, 1),
('home_rail', 'Home page — sponsored rail', 'A sponsored card row halfway down the home page.', 'Home page, between sections', 'image,text', 360, 240, 'cpm', 120, 3, 'home_rail', 1, 2),
('category_top', 'Category page — top', 'Above the products of a category page; can be targeted by category.', 'Shop → category pages', 'image,text', 970, 120, 'cpc', 6, 2, 'category_top', 1, 3),
('search_top', 'Search results — top', 'Above the results when shoppers search; can be targeted by keyword.', 'Shop → search results', 'image,text', 970, 120, 'cpc', 8, 2, 'search_top', 1, 4),
('product_related', 'Product page — beside similar products', 'Next to similar products on a product page.', 'Shop → product page', 'image,text', 300, 250, 'cpc', 4, 2, 'product_related', 1, 5),
('store_directory', 'Store directory', 'A sponsored card in the directory of storefronts.', 'Stores directory', 'image,text', 360, 240, 'cpm', 90, 2, '', 1, 6),
('blog_inline', 'Blog & guides', 'Inside articles and the blog index; can be targeted by keyword.', 'Blog index and articles', 'image,text', 728, 90, 'cpm', 70, 1, '', 1, 7),
('webinar_list', 'Webinars & events', 'On the events list, in front of people ready to learn.', 'Webinars list', 'image,text', 970, 120, 'cpm', 60, 1, 'webinar_rail', 1, 8),
('panel_engine', 'Business Engine banner', 'Inside the dashboard of entrepreneurs; can be targeted by plan.', 'Engine dashboard', 'image,text', 728, 90, 'cpm', 50, 1, '', 1, 9),
('panel_seller', 'Seller Hub banner', 'Inside the Seller Hub of B2B and retail sellers.', 'Seller Hub dashboard', 'image,text', 728, 90, 'cpm', 50, 1, '', 1, 10),
('panel_account', 'Shopper account banner', 'In the account area of shoppers.', 'Customer account', 'image,text', 728, 90, 'cpm', 40, 1, '', 1, 11),
('panel_network', 'Network member banner', 'In the member area of Sky''s network.', 'Network dashboard', 'image,text', 728, 90, 'cpm', 40, 1, '', 1, 12);

INSERT IGNORE INTO sky_ad_settings (setting_key, setting_value, description) VALUES
('min_topup', '500', 'Smallest wallet top-up (₹, before GST)'),
('max_topup', '500000', 'Largest single wallet top-up (₹)'),
('gst_percent', '18', 'GST added on wallet top-ups (%)'),
('min_campaign_budget', '300', 'Smallest total campaign budget (₹)'),
('min_daily_budget', '100', 'Smallest daily budget (₹)'),
('click_dedupe_minutes', '60', 'Repeat clicks on one ad from one visitor inside this window are not charged'),
('click_burst_limit', '5', 'Clicks from one network on one ad in 10 minutes before they stop being charged and are flagged'),
('ctr_flag_percent', '35', 'Flag campaigns whose click-through rate is above this % (needs 200+ views)'),
('low_balance_amount', '200', 'Tell the advertiser when the wallet falls under this (₹)'),
('legacy_seller_ads', '1', 'Also serve Seller Hub CPC campaigns in matching Sky Ads places (1 = yes)'),
('skip_highlighted', '1', 'Do not show an ad for a brand or product that already has a live highlight in the matching place (1 = yes)');

INSERT IGNORE INTO sky_feature_flags (flag_key, label, description, enabled, scope, is_system) VALUES
('advertising', 'Advertising', 'Master switch for every paid ad (Sky Ads and Seller Hub ads). Off = no ad is shown or charged anywhere.', 1, 'global', 1),
('ads_self_serve', 'Advertiser self-serve', 'Let businesses and sellers create Sky Ads campaigns and top up their ad wallet themselves.', 1, 'global', 1),
('ads_auto_approve', 'Auto-approve trusted advertisers', 'Campaigns from advertisers marked Trusted skip the review queue (the policy scan still runs).', 0, 'admin', 1),
('keyword_mining', 'Search-log keyword mining', 'Show the on-site search miner and keyword suggestions in Admin → Keywords.', 1, 'admin', 1);

INSERT IGNORE INTO sky_keyword_clusters (name, topic, description) VALUES
('Starting a business', 'Start', 'Starter cluster — rename or merge freely.'),
('GST & compliance', 'Compliance', 'Starter cluster — rename or merge freely.'),
('Online selling', 'Selling', 'Starter cluster — rename or merge freely.'),
('Plans & pricing', 'Plans', 'Starter cluster — rename or merge freely.'),
('Sourcing & suppliers', 'Sourcing', 'Starter cluster — rename or merge freely.'),
('Network & franchise', 'Network', 'Starter cluster — rename or merge freely.'),
('Learning', 'Learning', 'Starter cluster — rename or merge freely.');

INSERT IGNORE INTO sky_keywords (term, term_norm, language, intent, priority, status, cluster_id, source, notes)
SELECT 'start an online business in india', 'start an online business in india', 'en', 'transactional', 5, 'target', (SELECT id FROM sky_keyword_clusters WHERE name = 'Starting a business'), 'seo', 'Starter keyword — set volume and difficulty from your SEO tool.' 
UNION ALL SELECT 'how to start a business with no investment', 'how to start a business with no investment', 'en', 'informational', 4, 'target', (SELECT id FROM sky_keyword_clusters WHERE name = 'Starting a business'), 'seo', 'Starter keyword — set volume and difficulty from your SEO tool.' 
UNION ALL SELECT 'business engine for entrepreneurs', 'business engine for entrepreneurs', 'en', 'commercial', 4, 'target', (SELECT id FROM sky_keyword_clusters WHERE name = 'Starting a business'), 'seo', 'Starter keyword — set volume and difficulty from your SEO tool.' 
UNION ALL SELECT 'free online store builder india', 'free online store builder india', 'en', 'transactional', 5, 'target', (SELECT id FROM sky_keyword_clusters WHERE name = 'Online selling'), 'seo', 'Starter keyword — set volume and difficulty from your SEO tool.' 
UNION ALL SELECT 'gst registration for small business', 'gst registration for small business', 'en', 'informational', 4, 'target', (SELECT id FROM sky_keyword_clusters WHERE name = 'GST & compliance'), 'seo', 'Starter keyword — set volume and difficulty from your SEO tool.' 
UNION ALL SELECT 'msme udyam registration online', 'msme udyam registration online', 'en', 'informational', 4, 'target', (SELECT id FROM sky_keyword_clusters WHERE name = 'GST & compliance'), 'seo', 'Starter keyword — set volume and difficulty from your SEO tool.' 
UNION ALL SELECT 'b2b marketplace india for manufacturers', 'b2b marketplace india for manufacturers', 'en', 'commercial', 4, 'target', (SELECT id FROM sky_keyword_clusters WHERE name = 'Sourcing & suppliers'), 'seo', 'Starter keyword — set volume and difficulty from your SEO tool.' 
UNION ALL SELECT 'wholesale suppliers india', 'wholesale suppliers india', 'en', 'commercial', 3, 'target', (SELECT id FROM sky_keyword_clusters WHERE name = 'Sourcing & suppliers'), 'seo', 'Starter keyword — set volume and difficulty from your SEO tool.' 
UNION ALL SELECT 'indiamart alternative', 'indiamart alternative', 'en', 'commercial', 4, 'target', (SELECT id FROM sky_keyword_clusters WHERE name = 'Plans & pricing'), 'seo', 'Starter keyword — set volume and difficulty from your SEO tool.' 
UNION ALL SELECT 'justdial alternative for sellers', 'justdial alternative for sellers', 'en', 'commercial', 3, 'target', (SELECT id FROM sky_keyword_clusters WHERE name = 'Plans & pricing'), 'seo', 'Starter keyword — set volume and difficulty from your SEO tool.' 
UNION ALL SELECT 'best plan for small business owners', 'best plan for small business owners', 'en', 'commercial', 3, 'target', (SELECT id FROM sky_keyword_clusters WHERE name = 'Plans & pricing'), 'seo', 'Starter keyword — set volume and difficulty from your SEO tool.' 
UNION ALL SELECT 'sell on sky brand', 'sell on sky brand', 'en', 'transactional', 4, 'target', (SELECT id FROM sky_keyword_clusters WHERE name = 'Online selling'), 'seo', 'Starter keyword — set volume and difficulty from your SEO tool.' 
UNION ALL SELECT 'business consultants near me', 'business consultants near me', 'en', 'commercial', 3, 'target', (SELECT id FROM sky_keyword_clusters WHERE name = 'Learning'), 'seo', 'Starter keyword — set volume and difficulty from your SEO tool.' 
UNION ALL SELECT 'online business courses with certificate', 'online business courses with certificate', 'en', 'commercial', 3, 'target', (SELECT id FROM sky_keyword_clusters WHERE name = 'Learning'), 'seo', 'Starter keyword — set volume and difficulty from your SEO tool.' 
UNION ALL SELECT 'network marketing business plan india', 'network marketing business plan india', 'en', 'informational', 3, 'target', (SELECT id FROM sky_keyword_clusters WHERE name = 'Network & franchise'), 'seo', 'Starter keyword — set volume and difficulty from your SEO tool.' 
UNION ALL SELECT 'franchise opportunities india', 'franchise opportunities india', 'en', 'commercial', 3, 'target', (SELECT id FROM sky_keyword_clusters WHERE name = 'Network & franchise'), 'seo', 'Starter keyword — set volume and difficulty from your SEO tool.' 
UNION ALL SELECT 'webinars for new entrepreneurs', 'webinars for new entrepreneurs', 'en', 'informational', 2, 'target', (SELECT id FROM sky_keyword_clusters WHERE name = 'Learning'), 'seo', 'Starter keyword — set volume and difficulty from your SEO tool.' 
UNION ALL SELECT 'sky brand', 'sky brand', 'en', 'navigational', 5, 'target', (SELECT id FROM sky_keyword_clusters WHERE name = 'Starting a business'), 'seo', 'Starter keyword — set volume and difficulty from your SEO tool.' ;

INSERT IGNORE INTO sky_keyword_targets (keyword_id, target_type, target_ref, target_path, target_title, is_primary)
SELECT (SELECT id FROM sky_keywords WHERE term_norm = 'start an online business in india' AND language = 'en'), 'page', '/start', '/start', NULL, 1
UNION ALL SELECT (SELECT id FROM sky_keywords WHERE term_norm = 'how to start a business with no investment' AND language = 'en'), 'blog', '/blog', '/blog', NULL, 1
UNION ALL SELECT (SELECT id FROM sky_keywords WHERE term_norm = 'business engine for entrepreneurs' AND language = 'en'), 'page', '/you', '/you', NULL, 1
UNION ALL SELECT (SELECT id FROM sky_keywords WHERE term_norm = 'free online store builder india' AND language = 'en'), 'page', '/start', '/start', NULL, 1
UNION ALL SELECT (SELECT id FROM sky_keywords WHERE term_norm = 'gst registration for small business' AND language = 'en'), 'page', '/faq', '/faq', NULL, 1
UNION ALL SELECT (SELECT id FROM sky_keywords WHERE term_norm = 'msme udyam registration online' AND language = 'en'), 'page', '/faq', '/faq', NULL, 1
UNION ALL SELECT (SELECT id FROM sky_keywords WHERE term_norm = 'b2b marketplace india for manufacturers' AND language = 'en'), 'page', '/shop', '/shop', NULL, 1
UNION ALL SELECT (SELECT id FROM sky_keywords WHERE term_norm = 'wholesale suppliers india' AND language = 'en'), 'page', '/shop', '/shop', NULL, 1
UNION ALL SELECT (SELECT id FROM sky_keywords WHERE term_norm = 'indiamart alternative' AND language = 'en'), 'page', '/compare', '/compare', NULL, 1
UNION ALL SELECT (SELECT id FROM sky_keywords WHERE term_norm = 'justdial alternative for sellers' AND language = 'en'), 'page', '/compare', '/compare', NULL, 1
UNION ALL SELECT (SELECT id FROM sky_keywords WHERE term_norm = 'best plan for small business owners' AND language = 'en'), 'page', '/you', '/you', NULL, 1
UNION ALL SELECT (SELECT id FROM sky_keywords WHERE term_norm = 'sell on sky brand' AND language = 'en'), 'page', '/partner', '/partner', NULL, 1
UNION ALL SELECT (SELECT id FROM sky_keywords WHERE term_norm = 'business consultants near me' AND language = 'en'), 'page', '/experts', '/experts', NULL, 1
UNION ALL SELECT (SELECT id FROM sky_keywords WHERE term_norm = 'online business courses with certificate' AND language = 'en'), 'page', '/learn', '/learn', NULL, 1
UNION ALL SELECT (SELECT id FROM sky_keywords WHERE term_norm = 'network marketing business plan india' AND language = 'en'), 'page', '/network', '/network', NULL, 1
UNION ALL SELECT (SELECT id FROM sky_keywords WHERE term_norm = 'franchise opportunities india' AND language = 'en'), 'page', '/franchise', '/franchise', NULL, 1
UNION ALL SELECT (SELECT id FROM sky_keywords WHERE term_norm = 'webinars for new entrepreneurs' AND language = 'en'), 'page', '/webinars', '/webinars', NULL, 1
UNION ALL SELECT (SELECT id FROM sky_keywords WHERE term_norm = 'sky brand' AND language = 'en'), 'page', '/', '/', NULL, 1;
