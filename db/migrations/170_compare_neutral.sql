-- 170: comparison pages — remove statements about other companies' fees/plans/visibility from the editable rows.
-- Rule (Round 9): other platforms are described only in generic, widely known terms (what kind of service it is, who typically uses it).
-- No claims about their prices, fees, memberships, traffic, lead quality, policies or ratings. Additive: UPDATEs on rows seeded in 095_seo.sql.

UPDATE sky_competitors SET name = 'ExportersIndia' WHERE slug = 'exporterindia';

UPDATE sky_competitors SET
  model_text = 'Suppliers create a company profile and product catalogue, and buyers search the directory and send enquiries to suppliers. How it works in detail, and what it costs, is set out on the platform''s own website.',
  best_for = 'Businesses that mainly want to be found by B2B buyers already searching on a large directory'
WHERE slug = 'indiamart';

UPDATE sky_competitors SET
  model_text = 'Businesses claim or create a listing so that people searching for a service in their area can find them. Details of its current options are on the platform''s own website.',
  best_for = 'Local service businesses that want to be found by nearby customers searching for a service'
WHERE slug = 'justdial';

UPDATE sky_competitors SET
  model_text = 'Sellers register a company profile and catalogue, and buyers search the portal for products and suppliers. Details of its current options are on the platform''s own website.',
  best_for = 'Manufacturers and traders who want a profile on an established B2B portal'
WHERE slug = 'tradeindia';

UPDATE sky_competitors SET
  model_text = 'Businesses list their company and products so that overseas and domestic buyers can find exporters and manufacturers. Details of its current options are on the platform''s own website.',
  best_for = 'Exporters and manufacturers who want a listing on an export-oriented directory'
WHERE slug = 'exporterindia';

UPDATE sky_competitors SET
  model_text = 'Directory-style portals list businesses so that buyers can find them. Confirm its current model on its own website.',
  best_for = 'Businesses wanting an additional listing on a trade directory'
WHERE slug = 'dialfortrade';

-- Fee / plan statements about other companies are not made on this site: retire the seeded ones.
UPDATE sky_seo_facts SET status = 'retired'
WHERE claim LIKE '%paid%' OR claim LIKE '%membership tiers%' OR claim LIKE '%buy paid%';
