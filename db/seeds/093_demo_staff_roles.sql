-- DEMO ONLY (SEED_DEMO=1): the demo staff user (id 1) holds every role so each contact option has someone to route to.
INSERT IGNORE INTO staff_role_assignments (staff_id, role_key, max_open, languages, cities, online_ok)
SELECT u.id, r.role_key, 5, 'hindi,english', 'pune,mumbai,delhi,bengaluru', 1 FROM users u JOIN sky_staff_roles r WHERE u.id = 1;
