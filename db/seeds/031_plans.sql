-- Business Engine plans (re-runnable). New rows only: existing plans in subscription_plans are left as they are,
-- they just stop showing on /you because they have no sky_plan_details row.

INSERT IGNORE INTO subscription_plans (plan_id, plan_name, plan_type, plan_duration_months, plan_price, plan_features, is_active, created_at)
  VALUES ('spark', 'Spark', 'eb_vendor', 1, 1299.00, '["Brand website generated for you", "Sell on the Sky Brand marketplace", "Online guidance whenever you''re stuck", "24×7 customer support", "1 document filed (GST or MSME/Udyam)", "Business Engine back office"]', 1, NOW());
INSERT IGNORE INTO sky_plan_details (plan_id, tagline, free_months, badge, is_featured, contact_only, matrix, sort_order)
  VALUES ('spark', 'Light the first flame — your brand, online, this week.', 0, NULL, 0, 0, '{"support": "24×7", "guidance": true, "website": true, "marketplace": true, "sync": false, "app": false, "documents": "1", "meetings": "—", "manager": false, "adCredits": "—", "leads": false, "customerCare": false}', 10);
INSERT IGNORE INTO subscription_plans (plan_id, plan_name, plan_type, plan_duration_months, plan_price, plan_features, is_active, created_at)
  VALUES ('ignite', 'Ignite', 'eb_vendor', 1, 2999.00, '["Everything in Spark", "2–3 documents filed (GST, MSME, trademark)", "Marketplace sync — list once, sell everywhere", "Your own Android app generated", "Online meetings with a business specialist", "Priority 24×7 support"]', 1, NOW());
INSERT IGNORE INTO sky_plan_details (plan_id, tagline, free_months, badge, is_featured, contact_only, matrix, sort_order)
  VALUES ('ignite', 'From idea to first orders — with your paperwork done.', 2, '2 months free', 1, 0, '{"support": "24×7 priority", "guidance": true, "website": true, "marketplace": true, "sync": true, "app": true, "documents": "2–3", "meetings": "Online", "manager": false, "adCredits": "—", "leads": false, "customerCare": false}', 20);
INSERT IGNORE INTO subscription_plans (plan_id, plan_name, plan_type, plan_duration_months, plan_price, plan_features, is_active, created_at)
  VALUES ('ascend', 'Ascend', 'eb_vendor', 1, 4299.00, '["Everything in Ignite", "A dedicated special manager", "₹5,000 advertising credits on us", "Guaranteed leads in under 1 week", "Face-to-face meetings with a business specialist", "Up to 4 documents filed"]', 1, NOW());
INSERT IGNORE INTO sky_plan_details (plan_id, tagline, free_months, badge, is_featured, contact_only, matrix, sort_order)
  VALUES ('ascend', 'A manager of your own and leads in your first week.', 1, '1 month free', 0, 0, '{"support": "24×7 priority", "guidance": true, "website": true, "marketplace": true, "sync": true, "app": true, "documents": "4", "meetings": "Online + face to face", "manager": true, "adCredits": "₹5,000", "leads": true, "customerCare": false}', 30);
INSERT IGNORE INTO subscription_plans (plan_id, plan_name, plan_type, plan_duration_months, plan_price, plan_features, is_active, created_at)
  VALUES ('summit', 'Summit', 'eb_vendor', 1, 8999.00, '["Everything in Ascend", "Customer care for your own business", "Up to 5 documents filed", "Monthly growth review with your manager", "Android + iOS app generated", "Multi-marketplace sync"]', 1, NOW());
INSERT IGNORE INTO sky_plan_details (plan_id, tagline, free_months, badge, is_featured, contact_only, matrix, sort_order)
  VALUES ('summit', 'Run it like a company — we even answer your customers.', 0, NULL, 0, 0, '{"support": "24×7 priority", "guidance": true, "website": true, "marketplace": true, "sync": true, "app": "Android + iOS", "documents": "5", "meetings": "Online + face to face", "manager": true, "adCredits": "₹5,000", "leads": true, "customerCare": true}', 40);
INSERT IGNORE INTO subscription_plans (plan_id, plan_name, plan_type, plan_duration_months, plan_price, plan_features, is_active, created_at)
  VALUES ('titan', 'Titan', 'eb_vendor', 1, 16999.00, '["Everything in Summit", "Up to 6 documents filed", "Face-to-face meetings on demand", "Lead generation guaranteed every month", "Dedicated customer care desk", "Brand website + apps managed for you"]', 1, NOW());
INSERT IGNORE INTO sky_plan_details (plan_id, tagline, free_months, badge, is_featured, contact_only, matrix, sort_order)
  VALUES ('titan', 'Scale across cities with a specialist team behind you.', 0, NULL, 0, 0, '{"support": "24×7 dedicated", "guidance": true, "website": true, "marketplace": true, "sync": true, "app": "Android + iOS", "documents": "6", "meetings": "On demand", "manager": true, "adCredits": "₹5,000", "leads": "Every month", "customerCare": true}', 50);
INSERT IGNORE INTO subscription_plans (plan_id, plan_name, plan_type, plan_duration_months, plan_price, plan_features, is_active, created_at)
  VALUES ('empire', 'Empire', 'eb_vendor', 1, 0.00, '["Everything in Titan", "6+ documents — as many as you need", "A specialist team, not just a manager", "Custom website, apps and integrations", "Enterprise lead programmes", "Strategy sessions face to face"]', 1, NOW());
INSERT IGNORE INTO sky_plan_details (plan_id, tagline, free_months, badge, is_featured, contact_only, matrix, sort_order)
  VALUES ('empire', 'Built around you — for groups, franchises and exporters.', 0, 'Let''s talk', 0, 1, '{"support": "24×7 dedicated", "guidance": true, "website": "Custom", "marketplace": true, "sync": true, "app": "Custom", "documents": "6+", "meetings": "On demand", "manager": "Specialist team", "adCredits": "Custom", "leads": "Every month", "customerCare": true}', 60);

-- New businesses start on Ignite with its 2 free months (only if the admin hasn't changed the old defaults).
UPDATE settings SET `value` = 'ignite' WHERE `key` = 'trial_plan' AND `value` IN ('growth', '');
UPDATE settings SET `value` = '2' WHERE `key` = 'free_trial_months' AND `value` IN ('3', '');
INSERT IGNORE INTO settings (`key`, `value`) VALUES ('trial_plan', 'ignite'), ('free_trial_months', '2');
