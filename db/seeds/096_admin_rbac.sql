-- Admin core (RB) — LIVE-SAFE seed: system roles, their permissions, the feature switches, and the existing staff as Owners.
-- Re-runnable (INSERT IGNORE). Owner and Super admin are "all modules" roles (is_all = 1), so modules added later are covered automatically.

INSERT IGNORE INTO sky_admin_roles (role_key, name, description, is_system, is_all) VALUES
 ('owner',          'Owner',            'Everything, always. Cannot be changed or removed by anyone else.', 1, 1),
 ('super_admin',    'Super admin',      'Full access to every module, including staff and roles.', 1, 1),
 ('operations',     'Operations',       'Runs orders, products, documents, entrepreneurs and day-to-day support.', 1, 0),
 ('support_agent',  'Support agent',    'Helps customers and entrepreneurs: user 360, chats, callbacks, requests.', 1, 0),
 ('content_editor', 'Content editor',   'SEO and blog, courses, tutorials, banners and storefront content.', 1, 0),
 ('finance',        'Finance',          'Plans, billing, payments, books and payout reports.', 1, 0),
 ('sales_leads',    'Sales / leads',    'Leads CRM, partner enquiries, advertising and entrepreneur onboarding.', 1, 0),
 ('analyst',        'Read-only analyst','Can look at and export data everywhere useful, but change nothing.', 1, 0);

INSERT IGNORE INTO sky_admin_role_perms (role_id, module, can_view, can_edit, can_delete, can_export)
SELECT r.id, p.module, p.v, p.e, p.d, p.x FROM sky_admin_roles r JOIN (
SELECT 'operations' AS rk, 'dashboard' AS module, 1 AS v, 0 AS e, 0 AS d, 1 AS x
 UNION ALL SELECT 'operations' AS rk, 'users360' AS module, 1 AS v, 1 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'operations' AS rk, 'entrepreneurs' AS module, 1 AS v, 1 AS e, 0 AS d, 1 AS x
 UNION ALL SELECT 'operations' AS rk, 'customers' AS module, 1 AS v, 1 AS e, 0 AS d, 1 AS x
 UNION ALL SELECT 'operations' AS rk, 'sellers' AS module, 1 AS v, 1 AS e, 0 AS d, 1 AS x
 UNION ALL SELECT 'operations' AS rk, 'network' AS module, 1 AS v, 0 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'operations' AS rk, 'pros' AS module, 1 AS v, 0 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'operations' AS rk, 'orders' AS module, 1 AS v, 1 AS e, 1 AS d, 1 AS x
 UNION ALL SELECT 'operations' AS rk, 'products' AS module, 1 AS v, 1 AS e, 0 AS d, 1 AS x
 UNION ALL SELECT 'operations' AS rk, 'plans' AS module, 1 AS v, 0 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'operations' AS rk, 'leads' AS module, 1 AS v, 1 AS e, 0 AS d, 1 AS x
 UNION ALL SELECT 'operations' AS rk, 'documents' AS module, 1 AS v, 1 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'operations' AS rk, 'support' AS module, 1 AS v, 1 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'operations' AS rk, 'messages' AS module, 1 AS v, 1 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'operations' AS rk, 'experts' AS module, 1 AS v, 1 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'operations' AS rk, 'academy' AS module, 1 AS v, 0 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'operations' AS rk, 'market' AS module, 1 AS v, 0 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'operations' AS rk, 'influencers' AS module, 1 AS v, 0 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'operations' AS rk, 'ads' AS module, 1 AS v, 0 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'support_agent' AS rk, 'dashboard' AS module, 1 AS v, 0 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'support_agent' AS rk, 'users360' AS module, 1 AS v, 1 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'support_agent' AS rk, 'entrepreneurs' AS module, 1 AS v, 0 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'support_agent' AS rk, 'customers' AS module, 1 AS v, 0 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'support_agent' AS rk, 'sellers' AS module, 1 AS v, 0 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'support_agent' AS rk, 'orders' AS module, 1 AS v, 0 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'support_agent' AS rk, 'leads' AS module, 1 AS v, 0 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'support_agent' AS rk, 'documents' AS module, 1 AS v, 0 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'support_agent' AS rk, 'support' AS module, 1 AS v, 1 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'support_agent' AS rk, 'messages' AS module, 1 AS v, 1 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'support_agent' AS rk, 'experts' AS module, 1 AS v, 0 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'content_editor' AS rk, 'dashboard' AS module, 1 AS v, 0 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'content_editor' AS rk, 'seo' AS module, 1 AS v, 1 AS e, 1 AS d, 1 AS x
 UNION ALL SELECT 'content_editor' AS rk, 'academy' AS module, 1 AS v, 1 AS e, 1 AS d, 1 AS x
 UNION ALL SELECT 'content_editor' AS rk, 'tutorials' AS module, 1 AS v, 1 AS e, 1 AS d, 1 AS x
 UNION ALL SELECT 'content_editor' AS rk, 'ventures' AS module, 1 AS v, 1 AS e, 0 AS d, 1 AS x
 UNION ALL SELECT 'content_editor' AS rk, 'keywords' AS module, 1 AS v, 1 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'content_editor' AS rk, 'products' AS module, 1 AS v, 1 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'content_editor' AS rk, 'ads' AS module, 1 AS v, 0 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'content_editor' AS rk, 'influencers' AS module, 1 AS v, 0 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'content_editor' AS rk, 'experts' AS module, 1 AS v, 1 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'content_editor' AS rk, 'messages' AS module, 1 AS v, 0 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'finance' AS rk, 'dashboard' AS module, 1 AS v, 0 AS e, 0 AS d, 1 AS x
 UNION ALL SELECT 'finance' AS rk, 'plans' AS module, 1 AS v, 1 AS e, 0 AS d, 1 AS x
 UNION ALL SELECT 'finance' AS rk, 'finance' AS module, 1 AS v, 1 AS e, 1 AS d, 1 AS x
 UNION ALL SELECT 'finance' AS rk, 'orders' AS module, 1 AS v, 0 AS e, 0 AS d, 1 AS x
 UNION ALL SELECT 'finance' AS rk, 'customers' AS module, 1 AS v, 0 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'finance' AS rk, 'entrepreneurs' AS module, 1 AS v, 0 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'finance' AS rk, 'sellers' AS module, 1 AS v, 0 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'finance' AS rk, 'network' AS module, 1 AS v, 0 AS e, 0 AS d, 1 AS x
 UNION ALL SELECT 'finance' AS rk, 'ads' AS module, 1 AS v, 0 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'finance' AS rk, 'market' AS module, 1 AS v, 0 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'finance' AS rk, 'support' AS module, 1 AS v, 0 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'sales_leads' AS rk, 'dashboard' AS module, 1 AS v, 0 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'sales_leads' AS rk, 'leads' AS module, 1 AS v, 1 AS e, 1 AS d, 1 AS x
 UNION ALL SELECT 'sales_leads' AS rk, 'entrepreneurs' AS module, 1 AS v, 1 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'sales_leads' AS rk, 'customers' AS module, 1 AS v, 0 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'sales_leads' AS rk, 'sellers' AS module, 1 AS v, 0 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'sales_leads' AS rk, 'pros' AS module, 1 AS v, 0 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'sales_leads' AS rk, 'ads' AS module, 1 AS v, 1 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'sales_leads' AS rk, 'keywords' AS module, 1 AS v, 0 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'sales_leads' AS rk, 'messages' AS module, 1 AS v, 1 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'sales_leads' AS rk, 'support' AS module, 1 AS v, 0 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'sales_leads' AS rk, 'documents' AS module, 1 AS v, 0 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'sales_leads' AS rk, 'users360' AS module, 1 AS v, 0 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'sales_leads' AS rk, 'influencers' AS module, 1 AS v, 1 AS e, 0 AS d, 0 AS x
 UNION ALL SELECT 'analyst' AS rk, 'dashboard' AS module, 1 AS v, 0 AS e, 0 AS d, 1 AS x
 UNION ALL SELECT 'analyst' AS rk, 'users360' AS module, 1 AS v, 0 AS e, 0 AS d, 1 AS x
 UNION ALL SELECT 'analyst' AS rk, 'entrepreneurs' AS module, 1 AS v, 0 AS e, 0 AS d, 1 AS x
 UNION ALL SELECT 'analyst' AS rk, 'customers' AS module, 1 AS v, 0 AS e, 0 AS d, 1 AS x
 UNION ALL SELECT 'analyst' AS rk, 'sellers' AS module, 1 AS v, 0 AS e, 0 AS d, 1 AS x
 UNION ALL SELECT 'analyst' AS rk, 'network' AS module, 1 AS v, 0 AS e, 0 AS d, 1 AS x
 UNION ALL SELECT 'analyst' AS rk, 'pros' AS module, 1 AS v, 0 AS e, 0 AS d, 1 AS x
 UNION ALL SELECT 'analyst' AS rk, 'orders' AS module, 1 AS v, 0 AS e, 0 AS d, 1 AS x
 UNION ALL SELECT 'analyst' AS rk, 'products' AS module, 1 AS v, 0 AS e, 0 AS d, 1 AS x
 UNION ALL SELECT 'analyst' AS rk, 'plans' AS module, 1 AS v, 0 AS e, 0 AS d, 1 AS x
 UNION ALL SELECT 'analyst' AS rk, 'finance' AS module, 1 AS v, 0 AS e, 0 AS d, 1 AS x
 UNION ALL SELECT 'analyst' AS rk, 'leads' AS module, 1 AS v, 0 AS e, 0 AS d, 1 AS x
 UNION ALL SELECT 'analyst' AS rk, 'documents' AS module, 1 AS v, 0 AS e, 0 AS d, 1 AS x
 UNION ALL SELECT 'analyst' AS rk, 'keywords' AS module, 1 AS v, 0 AS e, 0 AS d, 1 AS x
 UNION ALL SELECT 'analyst' AS rk, 'ads' AS module, 1 AS v, 0 AS e, 0 AS d, 1 AS x
 UNION ALL SELECT 'analyst' AS rk, 'seo' AS module, 1 AS v, 0 AS e, 0 AS d, 1 AS x
 UNION ALL SELECT 'analyst' AS rk, 'academy' AS module, 1 AS v, 0 AS e, 0 AS d, 1 AS x
 UNION ALL SELECT 'analyst' AS rk, 'tutorials' AS module, 1 AS v, 0 AS e, 0 AS d, 1 AS x
 UNION ALL SELECT 'analyst' AS rk, 'ventures' AS module, 1 AS v, 0 AS e, 0 AS d, 1 AS x
 UNION ALL SELECT 'analyst' AS rk, 'support' AS module, 1 AS v, 0 AS e, 0 AS d, 1 AS x
 UNION ALL SELECT 'analyst' AS rk, 'market' AS module, 1 AS v, 0 AS e, 0 AS d, 1 AS x
 UNION ALL SELECT 'analyst' AS rk, 'experts' AS module, 1 AS v, 0 AS e, 0 AS d, 1 AS x
 UNION ALL SELECT 'analyst' AS rk, 'influencers' AS module, 1 AS v, 0 AS e, 0 AS d, 1 AS x
) p ON p.rk = r.role_key;

-- Everyone who could already sign in to /admin keeps full power: they become Owners.
INSERT IGNORE INTO sky_staff_profiles (user_id, role_id, is_owner, status, created_by)
SELECT u.id, (SELECT id FROM sky_admin_roles WHERE role_key = 'owner'), 1, 'active', NULL
FROM users u WHERE u.user_type = 'admin';

-- Feature switches (flag("key") on the server). Defaults keep today's behaviour.
INSERT IGNORE INTO sky_feature_flags (flag_key, label, description, enabled, scope, is_system) VALUES
 ('market_chart',        'Sky market activity chart',       'Shows the platform activity index card and /market in the user panels. Turn off to hide it for everyone.', 1, 'global',   1),
 ('ai_assistant',        'AI assistant mode',               'Suggested replies for staff in chat and enquiries. Draft only; a person always sends.', 0, 'admin',    1),
 ('ai_auto_reply',       'AI auto-reply for FAQ questions', 'Lets the assistant answer simple FAQ-type chat questions on its own, with hand-off to a person.', 0, 'customer', 1),
 ('new_signups',         'Accept new sign-ups',             'Turn off to pause registrations (existing members can still sign in).', 1, 'global',   1),
 ('maintenance_banner',  'Maintenance banner',              'Shows a "we are updating" notice at the top of the site and panels.', 0, 'global',   1),
 ('advertising',         'Paid advertising placements',     'Master switch for sponsored placements.', 1, 'global',   1),
 ('notifications_email', 'E-mail notifications',            'Allows the platform to send notification e-mails.', 1, 'global',   1),
 ('webhooks_out',        'Outbound webhooks',               'Allows automation rules to POST to external webhook endpoints.', 1, 'admin',    1),
 ('beta_features',       'Beta features',                   'Early-access screens for staff and testers.', 0, 'admin',    1),
 ('staff_two_step_reminder','Staff password rotation reminder','Nudge staff to change their password every 90 days.', 0, 'admin',    1);
