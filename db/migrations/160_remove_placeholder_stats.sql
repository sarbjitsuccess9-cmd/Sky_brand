-- Remove the invented headline numbers that 050_home_stats.sql seeded (1M customers, 10K partners, 500 categories, 50 countries).
-- Only rows still holding the exact placeholder value are removed; anything an admin typed is kept.
DELETE FROM settings WHERE `key` = 'stat_customers' AND `value` = '1000000';
DELETE FROM settings WHERE `key` = 'stat_partners' AND `value` = '10000';
DELETE FROM settings WHERE `key` = 'stat_categories' AND `value` = '500';
DELETE FROM settings WHERE `key` = 'stat_countries' AND `value` = '50';
