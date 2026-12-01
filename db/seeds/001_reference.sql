-- Re-runnable on a live database: INSERT IGNORE skips rows whose unique key (e.g. registration_types.code) already exists.
-- Reference data the app needs to run (safe for production). Edit later in the admin panel.

INSERT INTO settings (`key`, `value`) VALUES
  ('site_name', 'Sky Brand'),
  ('tagline', 'One world. Many possibilities.'),
  ('free_trial_months', '3'),
  ('trial_plan', 'growth'),
  ('support_email', 'support@skybrand.in'),
  ('support_phone', '+91 80 4718 2026'),
  ('support_whatsapp', '+91 98200 12026'),
  ('free_shipping_over', '999'),
  ('flat_shipping', '79'),
  ('cod_enabled', '1')
ON DUPLICATE KEY UPDATE `value` = VALUES(`value`);

-- Plans for entrepreneurs. plan_id matches eb_vendor_list.subscription_plan.
INSERT IGNORE INTO subscription_plans (plan_id, plan_name, plan_type, plan_duration_months, plan_price, plan_features, is_active) VALUES
  ('starter', 'Starter', 'eb_vendor', 1, 0.00,
   '["1 storefront on sky.brand","Up to 25 products","Business Engine wizard","Standard templates","Community support"]', 1),
  ('growth', 'Growth', 'eb_vendor', 1, 999.00,
   '["Everything in Starter","Unlimited products","Custom domain","Documentation assist (GST, Udyam, Trademark)","Supplier & purchase-order ledger","Marketplace sync (Amazon, Flipkart, Meesho)","Call & chat with an advisor"]', 1),
  ('accelerator', 'Accelerator', 'eb_vendor', 1, 2499.00,
   '["Everything in Growth","Dedicated advisor","Ad campaigns manager","Funding desk (MUDRA, SIDBI, bank loans)","Affiliate program for your products","Mobile app for your store"]', 1),
  ('enterprise', 'Enterprise', 'eb_vendor', 12, 99999.00,
   '["Everything in Accelerator","Multi-warehouse & multi-brand","B2B price lists & bulk orders","Import/export documentation (IEC, HSN)","SSO & staff roles","Priority SLA"]', 1);

-- Registrations / documents an entrepreneur can file through Sky (Engine → Documents)
INSERT IGNORE INTO registration_types (name, code, description, is_mandatory, threshold_amount, price, is_active) VALUES
  ('GST Registration', 'GST', 'Goods & Services Tax registration. Mandatory above ₹40 lakh turnover (₹20 lakh for services) or for inter-state online sales.', 1, 4000000.00, 999.00, 1),
  ('Udyam (MSME) Registration', 'UDYAM', 'Government MSME certificate — unlocks priority lending, subsidies and tender benefits.', 0, NULL, 0.00, 1),
  ('Trademark Filing', 'TM', 'Protect your brand name and logo across India (one class).', 0, NULL, 4499.00, 1),
  ('Importer Exporter Code', 'IEC', 'Required to import or export goods and services from India (DGFT).', 0, NULL, 1499.00, 1),
  ('FSSAI Food Licence', 'FSSAI', 'Basic / State / Central licence for any food business.', 0, NULL, 2499.00, 1),
  ('Shop & Establishment Licence', 'SHOP', 'State licence for a physical shop, office or warehouse.', 0, NULL, 1999.00, 1),
  ('Private Limited Incorporation', 'PVTLTD', 'Company incorporation with PAN, TAN, DIN and bank-ready documents.', 0, NULL, 6999.00, 1),
  ('LLP Incorporation', 'LLP', 'Limited Liability Partnership registration.', 0, NULL, 5499.00, 1),
  ('Drug Licence (Retail)', 'DRUG', 'Retail drug licence for pharmacy and medical stores.', 0, NULL, 7999.00, 1),
  ('Startup India (DPIIT)', 'DPIIT', 'DPIIT recognition — tax holiday eligibility and faster IP filing.', 0, NULL, 2999.00, 1);

-- Storefront designs (config = palette + typography + layout the storefront renderer uses)
INSERT IGNORE INTO website_templates (name, slug, description, preview_image, category, is_premium, is_active, config) VALUES
  ('Aurora', 'aurora', 'Bright, clean and fast — works for any catalogue.', '/media/hero/hero-shopping.jpg', 'general', 0, 1,
   '{"bg":"#ffffff","ink":"#0b1020","accent":"#1463ff","soft":"#f2f6ff","font":"sans","hero":"split","radius":"lg"}'),
  ('Midnight', 'midnight', 'Dark luxury with glowing accents — fashion, tech, fragrance.', '/media/banners/banner-workspace-glow.jpg', 'luxury', 0, 1,
   '{"bg":"#07090f","ink":"#f4f6fb","accent":"#4d8dff","soft":"#111a2e","font":"display","hero":"full","radius":"md"}'),
  ('Atelier', 'atelier', 'Editorial, big type, product on a pedestal — fashion & decor.', '/media/banners/banner-product-pedestal.jpg', 'fashion', 0, 1,
   '{"bg":"#efebe4","ink":"#1b1712","accent":"#1b1712","soft":"#e4ded3","font":"serif","hero":"editorial","radius":"none"}'),
  ('Verde', 'verde', 'Airy, organic and calm — wellness, food, beauty.', '/media/banners/banner-wellness.jpg', 'wellness', 0, 1,
   '{"bg":"#f3f8f6","ink":"#0f2a22","accent":"#11a27a","soft":"#e2f1ec","font":"sans","hero":"split","radius":"xl"}'),
  ('Volt', 'volt', 'Bold, high-energy layout — EV, electronics, sports.', '/media/hero/hero-city-night.jpg', 'tech', 1, 1,
   '{"bg":"#05070d","ink":"#ffffff","accent":"#22d3ee","soft":"#0d1424","font":"display","hero":"full","radius":"sm"}'),
  ('Bazaar', 'bazaar', 'Dense, colourful marketplace grid — wholesale & B2B catalogues.', '/media/banners/banner-b2b-warehouse.jpg', 'b2b', 0, 1,
   '{"bg":"#ffffff","ink":"#111827","accent":"#f59e0b","soft":"#fff7e6","font":"sans","hero":"banner","radius":"md"}');

INSERT IGNORE INTO marketplace_integrations (name, code, icon, api_endpoint, is_active) VALUES
  ('Amazon', 'amazon', 'amazon', 'https://sellingpartnerapi-eu.amazon.com', 1),
  ('Flipkart', 'flipkart', 'flipkart', 'https://api.flipkart.net/sellers', 1),
  ('Meesho', 'meesho', 'meesho', NULL, 1),
  ('ONDC', 'ondc', 'ondc', NULL, 1),
  ('Shopify', 'shopify', 'shopify', NULL, 1),
  ('WooCommerce', 'woo', 'woocommerce', NULL, 1),
  ('Instagram Shop', 'instagram', 'instagram', NULL, 1),
  ('JioMart', 'jiomart', 'jiomart', NULL, 1);

INSERT IGNORE INTO funding_options (bank_name, plan_name, min_amount, max_amount, interest_rate, tenure_months, description, is_active) VALUES
  ('Government of India', 'MUDRA Shishu', 10000, 50000, 9.50, 36, 'Collateral-free loan for very early businesses.', 1),
  ('Government of India', 'MUDRA Kishor', 50000, 500000, 10.50, 60, 'For businesses that are up and running and need to grow.', 1),
  ('Government of India', 'MUDRA Tarun', 500000, 1000000, 11.00, 60, 'For established small businesses expanding operations.', 1),
  ('SIDBI', 'SIDBI Startup Loan', 1000000, 25000000, 10.25, 84, 'Term loans and working capital for MSMEs and startups.', 1),
  ('State Bank of India', 'SBI e-Mudra & SME Loan', 50000, 10000000, 10.75, 60, 'Fast digital SME loans for current account holders.', 1),
  ('HDFC Bank', 'Business Growth Loan', 75000, 7500000, 11.50, 48, 'Unsecured business loan with quick disbursal.', 1),
  ('Government of India', 'Stand-Up India', 1000000, 10000000, 9.75, 84, 'For women and SC/ST entrepreneurs starting greenfield ventures.', 1),
  ('KVIC', 'PMEGP Subsidy Loan', 100000, 5000000, 0.00, 84, '15–35% capital subsidy for new manufacturing and service units.', 1);

INSERT IGNORE INTO operations_advisors (name, email, phone, specialization, max_clients, is_active) VALUES
  ('Ritika Sharma', 'ritika@skybrand.in', '+91 98200 11021', 'Launch, branding & storefront design', 60, 1),
  ('Aditya Menon', 'aditya@skybrand.in', '+91 98200 11022', 'GST, compliance & documentation', 80, 1),
  ('Farhan Qureshi', 'farhan@skybrand.in', '+91 98200 11023', 'B2B, import/export & marketplaces', 50, 1);

INSERT IGNORE INTO homepage_features (icon, title, subtitle, sort_order, status) VALUES
  ('shield-check', '100% Authentic', 'Verified sellers only', 1, 1),
  ('lock', 'Secure Payments', 'UPI, cards, net-banking', 2, 1),
  ('globe', 'Global Shipping', '48 cities same-day', 3, 1),
  ('boxes', 'B2B & Bulk Orders', 'Tiered wholesale pricing', 4, 1),
  ('headset', 'Expert Support', 'Humans on call 24/7', 5, 1),
  ('rocket', 'Business Opportunities', 'Start, partner, invest', 6, 1);

-- Staff account for /admin (change the password after first login): admin@skybrand.in / admin1234
INSERT IGNORE INTO users (firstname, lastname, username, email, user_type, password, `rank`, status, type, is_active)
VALUES ('Sky', 'Admin', 'admin', 'admin@skybrand.in', 'admin',
        '$2b$10$8sbFeiSwQJvbljTUl6sSzejEaXwg.hspjNzsdxO3OVv6uXc5Ej9k2', 1, 1, 1, '1');

INSERT IGNORE INTO tutorials (slug, title, summary, category, level, duration_min, video_url, thumbnail, body, sort_order) VALUES
  ('start-in-five-steps', 'Start your business in five steps', 'Idea, domain, documents, market, orders — the whole Business Engine flow in one sitting.', 'Getting started', 'beginner', 6, '/media/video/presenter.mp4', '/media/wizard/wiz-launch.jpg',
   'Open the Business Engine wizard from the YOU tab. Name your idea (or pick one of 100+ business types), add your brand name and logo, choose where you operate, list your first product and add your contact details. Your storefront is created instantly and you land in the Engine to keep building.', 1),
  ('which-gst-do-i-need', 'Which GST registration do I need?', 'Regular vs composition, turnover thresholds and when online sellers must register.', 'Compliance', 'beginner', 8, NULL, '/media/business/biz-legal-ca.jpg',
   'Online sellers shipping across states need GST from day one. Service businesses register above ₹20 lakh turnover, goods above ₹40 lakh. Composition scheme suits small traders selling within one state. File it from Engine → Documents and an advisor completes it with you.', 2),
  ('photograph-products-on-a-phone', 'Photograph products on your phone', 'Window light, a white sheet and three angles — shots that sell.', 'Storefront', 'beginner', 5, NULL, '/media/products/p-desk-lamp.jpg',
   'Shoot near a window in the morning, use a white sheet as backdrop, take front, 45° and detail shots, and keep the product filling 80% of the frame. Upload one sample in the wizard and the storefront crops it for every size.', 3),
  ('price-for-profit', 'Price for profit, not just sales', 'Landed cost, marketplace fees and the margin you actually keep.', 'Growth', 'intermediate', 9, NULL, '/media/business/biz-trading.jpg',
   'Add product cost, packaging, shipping, payment gateway (2%) and marketplace commission. Price so that contribution margin stays above 30% for D2C or 12% for wholesale. Engine → Pricing shows margin live as you edit.', 4),
  ('sell-on-amazon-flipkart', 'Sell on Amazon, Flipkart and Meesho from one place', 'Connect marketplaces and keep stock in sync with your Sky store.', 'Marketplaces', 'intermediate', 7, NULL, '/media/business/biz-ecommerce.jpg',
   'Connect each marketplace from Engine → Marketplaces. Your catalogue and stock levels sync both ways, and orders from every channel arrive in one inbox.', 5),
  ('first-import-export-order', 'Your first import/export order', 'IEC, HSN codes, incoterms and the documents a buyer will ask for.', 'Trade', 'advanced', 12, NULL, '/media/business/biz-import-export.jpg',
   'Get your IEC, classify products with HSN codes, agree incoterms (FOB/CIF), and prepare commercial invoice, packing list and certificate of origin. Farhan from our trade desk reviews your first shipment for free.', 6),
  ('funding-for-small-business', 'Funding options for small businesses', 'MUDRA, SIDBI, Stand-Up India and PMEGP explained simply.', 'Finance', 'beginner', 8, NULL, '/media/banners/banner-handshake.jpg',
   'MUDRA covers ₹10k–₹10 lakh without collateral. PMEGP adds a 15–35% subsidy for new units. Apply from Engine → Funding with your Udyam certificate and six months of bank statements.', 7),
  ('affiliate-income', 'Earn with the Sky affiliate program', 'Share products you love and earn on every order for 12 months.', 'Affiliate', 'beginner', 4, NULL, '/media/banners/banner-affiliate.jpg',
   'Every product page has a share link with your code. You earn up to 22% of the margin on every order placed through it for 12 months. Payouts every Friday to UPI.', 8);
