-- Support teams and the topics they answer (re-runnable; edit rows to re-route chats and callbacks).
INSERT IGNORE INTO sky_support_teams (team_key, name, topic_prefixes, phone, email, hours, sort_order) VALUES
  ('mlm',         'Network (MLM) support team',  'mlm,network',                       NULL, 'network@skybrand.in',   '9 AM – 9 PM, all days', 10),
  ('marketplace', 'Marketplace & platforms team', 'platform,marketplace,storefront',  NULL, 'platforms@skybrand.in', '9 AM – 9 PM, all days', 20),
  ('growth',      'Growth & lead generation team', 'leadgen,ads,seo,domain,growth',   NULL, 'growth@skybrand.in',    '9 AM – 9 PM, all days', 30),
  ('warehousing', 'Warehousing team',             'warehouse,warehousing',            NULL, 'warehouse@skybrand.in', '10 AM – 7 PM, Mon–Sat', 40),
  ('supply',      'Supply network & automation',  'supply,automation,pipeline',       NULL, 'supply@skybrand.in',    '10 AM – 7 PM, Mon–Sat', 50),
  ('billing',     'Plans & billing',              'plan,billing,payment',             NULL, 'billing@skybrand.in',   '10 AM – 7 PM, Mon–Sat', 60),
  ('experts',     'Experts desk',                 'expert,consult',                   NULL, 'experts@skybrand.in',   '10 AM – 7 PM, Mon–Sat', 70),
  ('general',     'Sky Brand help desk',          '',                                 NULL, 'help@skybrand.in',      '24 × 7',                99);
