-- Headline figures for the home-page stats band (src/features/home/queries.ts → getPlatformStats).
-- These are marketing numbers — set them to your real figures in Admin → Settings.
INSERT INTO settings (`key`, `value`) VALUES
  ('stat_customers', '1000000'),
  ('stat_partners', '10000'),
  ('stat_categories', '500'),
  ('stat_countries', '50')
ON DUPLICATE KEY UPDATE `value` = `value`;
