-- Reference data for visibility / ranking / promotions / reviews. INSERT IGNORE only: safe to re-run, never overwrites admin edits.

INSERT IGNORE INTO sky_rank_settings (setting_key, setting_value, description) VALUES
('tier_order',        '["promoted","viewed","sellers","new"]', 'Order of the sections on home, category and search: promoted, viewed (most viewed & used), sellers (top sellers), new (new sellers).'),
('tier_counts',       '{"promoted":6,"viewed":8,"sellers":8,"new":8}', 'How many items each section shows.'),
('weights',           '{"highlight":1000,"sky":150,"views":10,"sales":14,"uses":12,"rating":22,"fresh":18,"rotate":6}', 'Score weights. highlight = explicit highlight (x weight 1-100); views/sales/uses use ln(1+n); rating uses (Bayesian rating - 3); fresh decays over 30 days; rotate = hourly shuffle among equals.'),
('plan_points',       '{"spark":10,"ignite":25,"ascend":45,"summit":70,"titan":100,"empire":140}', 'Ranking points by plan, big to small (entrepreneurs; sellers are mapped to the nearest tier).'),
('sky_boost_on',      '1', 'Sky Brand own products, services and courses are always boosted (1 = on).'),
('sky_boost',         '150', 'Points added for Sky Brand own listings.'),
('sky_max_promoted',  '2', 'At most this many Sky Brand own items inside the promoted section of one page.'),
('promoted_per_page', '6', 'Never show more than this many promoted items on one page.'),
('max_per_brand',     '2', 'One brand can take at most this many places inside one section.'),
('new_days',          '120', 'A seller or listing counts as new for this many days.'),
('plan_feature_min',  'summit', 'Plans at or above this tier get an automatic Featured place (empty = off).'),
('plan_free_days',    '{"spark":0,"ignite":2,"ascend":5,"summit":10,"titan":20,"empire":40}', 'Free highlight days per month included in each plan.'),
('scope_multipliers', '{"global":1,"country":0.9,"category":0.6,"state":0.5,"city":0.3}', 'Price multiplier by location scope when buying a highlight.'),
('bayes_prior_mean',  '3.8', 'Rating a new listing starts with (Bayesian average).'),
('bayes_prior_weight','5', 'How many reviews the prior counts for. Higher = one review matters less.'),
('review_auto_publish','1', '1 = reviews go live straight away unless the filter flags them; 0 = every review waits for moderation.'),
('review_daily_limit','5', 'Reviews one account may write per day.'),
('profanity_words',   'fuck,shit,bastard,bitch,asshole,scam,fraud,cheat,chor,madarchod,bhenchod,randi', 'Comma list. A review containing any of these waits in the moderation queue.');

INSERT IGNORE INTO sky_promo_prices (slot, label, description, price_per_day, min_days, max_days, weight, target_types, sort_order) VALUES
('home_hero',       'Home page — top of the page',  'First highlighted row on the Sky Brand home page.',               399, 3, 30, 95, 'brand,product,course', 1),
('home_rail',       'Home page — highlighted rail', 'The Featured section further down the home page.',                199, 3, 60, 80, 'brand,product,course', 2),
('category_top',    'Category page — top',          'Top of the category page your product belongs to.',                149, 3, 90, 75, 'brand,product',        3),
('search_top',      'Search results — top',         'Above the organic results when shoppers search.',                  129, 3, 90, 70, 'brand,product',        4),
('product_related', 'Product page — related',       'Shown beside similar products.',                                    79, 3, 90, 60, 'product',              5),
('course_rail',     'Courses — featured',           'Top of Sky Academy and the home courses rail.',                     99, 3, 90, 70, 'course',               6),
('webinar_rail',    'Webinars & events — featured', 'Top of the events list.',                                           69, 3, 60, 60, 'brand,course',         7);

-- Backfill rating summaries from the legacy product_reviews table (published rows only) so ranking has ratings from day one.
INSERT IGNORE INTO sky_rating_summary (target_type, target_role, target_id, rating_avg, rating_count, c1, c2, c3, c4, c5, bayes)
SELECT 'product', '', r.product_id, AVG(r.rating), COUNT(*),
       SUM(ROUND(r.rating) = 1), SUM(ROUND(r.rating) = 2), SUM(ROUND(r.rating) = 3), SUM(ROUND(r.rating) = 4), SUM(ROUND(r.rating) = 5),
       (3.8 * 5 + SUM(r.rating)) / (5 + COUNT(*))
FROM product_reviews r WHERE r.status = 1 GROUP BY r.product_id;

-- A few demo verified reviews (only when the demo accounts exist).
INSERT IGNORE INTO sky_reviews (target_type, target_role, target_id, reviewer_role, reviewer_id, reviewer_name, ref_type, verified, rating, title, body, status)
SELECT 'business', 'entrepreneur', 201, 'customer', c.id, COALESCE(NULLIF(TRIM(CONCAT_WS(' ', c.firstname, c.lastname)), ''), 'Customer'), 'order', 1, 5, 'Beautiful pieces, quick delivery', 'Ordered a lamp and a throw. Packed with care and delivered in three days. Will order again.', 'published'
FROM client_list c WHERE c.email = 'rhea.khanna@example.in' AND EXISTS (SELECT 1 FROM eb_vendor_list WHERE id = 201);
