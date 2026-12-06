-- Influencer programme reference data (safe on live databases; demo creators are in 094_demo_influencers.sql).
INSERT IGNORE INTO sky_influencer_settings (skey, svalue) VALUES
  ('fee_percent', '15'),          -- Sky's fee, taken from the creator's side of each payout
  ('brand_gst_percent', '0'),     -- GST added on top of what the brand pays into escrow
  ('min_budget', '1000'),         -- smallest offer per creator (₹)
  ('max_revisions', '2'),         -- free revision rounds per engagement
  ('max_creators_per_brief', '5');

INSERT IGNORE INTO sky_influencer_options (kind, slug, label, sort_order) VALUES
  ('platform','instagram','Instagram',1),('platform','youtube','YouTube',2),('platform','facebook','Facebook',3),
  ('platform','x','X (Twitter)',4),('platform','linkedin','LinkedIn',5),('platform','moj','Moj',6),('platform','sharechat','ShareChat',7),
  ('niche','fashion','Fashion & style',1),('niche','beauty','Beauty & skincare',2),('niche','food','Food & cooking',3),
  ('niche','travel','Travel',4),('niche','fitness','Fitness & wellness',5),('niche','tech','Tech & gadgets',6),
  ('niche','home','Home & decor',7),('niche','parenting','Parenting & family',8),('niche','finance','Finance & investing',9),
  ('niche','business','Business & startups',10),('niche','education','Education & careers',11),('niche','comedy','Comedy & entertainment',12),
  ('niche','gaming','Gaming',13),('niche','auto','Auto & EV',14),('niche','agri','Agriculture & farming',15),('niche','lifestyle','Lifestyle',16),
  ('language','english','English',1),('language','hindi','Hindi',2),('language','tamil','Tamil',3),('language','telugu','Telugu',4),
  ('language','kannada','Kannada',5),('language','malayalam','Malayalam',6),('language','marathi','Marathi',7),('language','bengali','Bengali',8),
  ('language','gujarati','Gujarati',9),('language','punjabi','Punjabi',10),('language','odia','Odia',11),('language','urdu','Urdu',12),
  ('deliverable','reel','Instagram Reel',1),('deliverable','short','YouTube Short',2),('deliverable','video','Long video',3),
  ('deliverable','story','Story set',4),('deliverable','post','Photo post',5),('deliverable','live','Live session',6),
  ('band','nano','Nano · under 10K',1),('band','micro','Micro · 10K–50K',2),('band','mid','Mid · 50K–250K',3),
  ('band','macro','Macro · 250K–1M',4),('band','mega','Mega · 1M+',5),
  ('goal','awareness','Get my brand known',1),('goal','sales','Drive sales',2),('goal','leads','Collect leads',3),
  ('goal','launch','Launch a product',4),('goal','content','Fresh content for my page',5),
  ('rights','organic','Creator posts on their own page only',1),('rights','ads_30','Brand may run it as ads for 30 days',2),
  ('rights','ads_90','Brand may run it as ads for 90 days',3),('rights','perpetual','Brand may reuse it anywhere, forever',4);
