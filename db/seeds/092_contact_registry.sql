-- Staff roles, contact options and team→role links (re-runnable; edit in Admin → Support → Staff roles / Contact options).
INSERT IGNORE INTO sky_staff_roles (role_key, label, description, sort_order) VALUES
 ('support',              'Customer support',          'First line: chats, call-backs and general questions', 10),
 ('documentation_ca',     'Documentation & CA',        'GST, MSME/Udyam, FSSAI, trademark, IEC and other filings', 20),
 ('tax_gst',              'Tax & GST desk',            'Returns, invoices, TDS and tax planning', 30),
 ('legal',                'Legal desk',                'Contracts, trademark disputes, agreements', 40),
 ('loan_desk',            'Funding & loan desk',       'Loan, subsidy and investor-readiness requests', 50),
 ('motivator',            'Motivators (personal meetings)', 'Mentoring and in-person / online personal meetings with founders', 60),
 ('influencer_manager',   'Influencer manager',        'Online influencer and creator campaigns', 70),
 ('marketplace_onboarding','Marketplace & platform onboarding', 'Connect Amazon/Flipkart/Shopify, gateways, store links', 80),
 ('mlm_support',          'Network (MLM) support',     'Joining, wallets, withdrawals, placement questions', 90),
 ('warehouse',            'Warehousing',               'Warehouse bookings and stock-in/out', 100),
 ('billing',              'Billing & payments',        'Plans, invoices, refunds, offline collections', 110),
 ('sales',                'Sales & growth',            'Lead generator, ads, upgrades', 120),
 ('admin_ops',            'Operations',                'Escalations and everything else', 130);

UPDATE sky_support_teams SET role_key = CASE team_key
  WHEN 'general' THEN 'support' WHEN 'billing' THEN 'billing' WHEN 'mlm' THEN 'mlm_support' WHEN 'marketplace' THEN 'marketplace_onboarding'
  WHEN 'growth' THEN 'sales' WHEN 'warehousing' THEN 'warehouse' WHEN 'supply' THEN 'admin_ops' WHEN 'experts' THEN 'support' END
WHERE role_key IS NULL;

INSERT IGNORE INTO sky_contact_options (option_key, label, blurb, kind, topic, roles, audience, min_plan, hours_start, hours_end, sla_minutes, icon, contact_value, fields, sort_order, is_active) VALUES
 ('chat_help',     'Live chat',                 'Talk to a real person — usually in a few minutes', 'chat',     'general',  'support',            'any',    NULL, NULL, NULL, 10,   'MessageCircle', NULL, NULL, 10, 1),
 ('call_me',       'Request a call-back',       'Leave your number — we call you',                    'callback', 'general',  'support',            'any',    NULL, NULL, NULL, 240,  'PhoneCall',     NULL, NULL, 20, 1),
 ('chat_billing',  'Chat about plans & billing','Invoices, payments, plan changes',                   'chat',     'billing',  'billing',            'member', NULL, NULL, NULL, 15,   'Receipt',       NULL, NULL, 30, 1),
 ('chat_mlm',      'Network support',           'Joining, wallet and placement questions',            'chat',     'mlm',      'mlm_support',        'any',    NULL, NULL, NULL, 15,   'Network',       NULL, NULL, 40, 1),
 ('chat_platform', 'Connect my selling platform','Amazon, Flipkart, Shopify, Meesho — we set it up with you', 'chat', 'platform:general', 'marketplace_onboarding', 'entrepreneur,vendor,retailer', NULL, NULL, NULL, 20, 'Store', NULL, NULL, 50, 1),
 ('documentation', 'Documentation help (CA)',   'GST, MSME, FSSAI, trademark — a CA files it with you', 'request_form', 'documentation', 'documentation_ca', 'member', NULL, NULL, NULL, 1440, 'FileText', NULL,
   '[{"key":"documents","label":"Which documents do you need?","type":"select","options":["GST registration","GST returns","MSME / Udyam","FSSAI licence","Trademark","IEC (import-export)","Trade licence / Shop Act","Company / LLP registration","Something else"],"required":true},{"key":"stage","label":"Where are you now?","type":"select","options":["Haven''t started","Have some papers","Applied, stuck"]},{"key":"notes","label":"Anything we should know?","type":"textarea"}]', 60, 1),
 ('tax_gst_help',  'Tax & GST questions',       'Returns, invoicing and tax planning',                'request_form', 'tax',     'tax_gst',            'member', NULL, NULL, NULL, 1440, 'Calculator', NULL,
   '[{"key":"question","label":"What do you need help with?","type":"textarea","required":true}]', 70, 1),
 ('legal_help',    'Legal & contracts',         'Agreements, trademark disputes, notices',            'request_form', 'legal',   'legal',              'member', NULL, NULL, NULL, 2880, 'Scale', NULL,
   '[{"key":"question","label":"Describe the situation","type":"textarea","required":true}]', 80, 1),
 ('loan_help',     'Funding & loan help',       'Which loan or subsidy fits — and how to apply',      'request_form', 'loan',    'loan_desk',          'entrepreneur,vendor,retailer,franchise', NULL, NULL, NULL, 1440, 'Landmark', NULL,
   '[{"key":"amount","label":"How much do you need? (₹)","type":"text","required":true},{"key":"purpose","label":"What for?","type":"select","options":["Stock / inventory","Machinery","Working capital","Shop / office","Marketing","Something else"],"required":true},{"key":"notes","label":"Notes","type":"textarea"}]', 90, 1),
 ('personal_meeting','Meet a motivator',        'A personal one-to-one — in your city or online',     'meeting',  'personal_meeting', 'motivator', 'member', NULL, 9, 21, 2880, 'CalendarClock', NULL,
   '[{"key":"mode","label":"How would you like to meet?","type":"select","options":["online","in_person"],"required":true},{"key":"city","label":"Your city (for in-person)","type":"text"},{"key":"preferred_at","label":"Preferred date & time","type":"datetime","required":true},{"key":"purpose","label":"What do you want to talk about?","type":"textarea","required":true}]', 100, 1),
 ('influencer',    'Online influencers',        'Creators and campaigns that bring your brand customers', 'request_form', 'influencer', 'influencer_manager', 'entrepreneur,vendor,retailer', 'ascend', NULL, NULL, 1440, 'Megaphone', NULL,
   '[{"key":"platform","label":"Where should they post?","type":"select","options":["Instagram","YouTube","Facebook","WhatsApp communities","Anywhere"],"required":true},{"key":"niche","label":"Your product / niche","type":"text","required":true},{"key":"budget","label":"Budget (₹)","type":"text"},{"key":"notes","label":"Notes","type":"textarea"}]', 110, 1),
 ('gateway_setup', 'Payment gateway set-up',    'Razorpay, PayU, Cashfree — connect your own gateway', 'request_form', 'gateway', 'marketplace_onboarding', 'entrepreneur', NULL, NULL, NULL, 480, 'CreditCard', NULL,
   '[{"key":"gateway","label":"Which gateway?","type":"select","options":["Razorpay","PayU","Cashfree","Other"],"required":true},{"key":"notes","label":"Notes","type":"textarea"}]', 120, 1),
 ('warehouse_help','Warehousing',               'Book space near you or ask about stock handling',    'request_form', 'warehouse','warehouse',         'entrepreneur,vendor,retailer,franchise', NULL, 10, 19, 1440, 'Warehouse', NULL,
   '[{"key":"city","label":"City","type":"text","required":true},{"key":"need","label":"What do you need?","type":"textarea","required":true}]', 130, 1),
 ('video_specialist','Video call with a specialist','Screen-share with a business specialist',      'video_call','growth',  'sales',              'entrepreneur', 'ignite', 9, 21, 1440, 'Video', NULL,
   '[{"key":"preferred_at","label":"Preferred date & time","type":"datetime","required":true},{"key":"purpose","label":"What should we cover?","type":"textarea","required":true}]', 140, 1),
 ('email_us',      'Email us',                  'For documents and anything not urgent',              'email',    'general',  'support',            'any',    NULL, NULL, NULL, 1440, 'Mail',          'help@skybrand.in', NULL, 150, 1),
 ('helpline',      'Helpline (phone)',          'Call our helpline — add the number to switch this on', 'voice_call','general','support',            'any',    NULL, 9, 21, 5,    'Phone',         NULL, NULL, 160, 0);
