-- Round 8 / H seed: role TEMPLATES (no accounts, no passwords), hiring settings and Sky's standing talent-pool posting. Idempotent.

INSERT IGNORE INTO sky_role_templates (tpl_key,name,description,icon,perms,landing_route,scope_kind,sort_order) VALUES
  ('hr','HR (Sky hiring desk)','Screens candidates for every company that hires through Sky, schedules calls and hands shortlisted people to the company.','users','{"hiring":"view,edit,delete,export","desk":"view,edit","staff":"view","messages":"view,edit","scoring":"view","positions":"view","users360":"view"}','/admin/hiring','city',10),
  ('processing_unit','Processing unit team','Moves confirmed orders through packing and dispatch and keeps document cases moving.','boxes','{"orders":"view,edit","products":"view","documents":"view,edit","support":"view,edit","desk":"view,edit","users360":"view"}','/admin/orders','office',20),
  ('team_lead','Group / team lead','Runs a team: sees its queue, scores and approvals, and answers escalations.','network','{"desk":"view,edit","scoring":"view,edit","positions":"view,edit","staff":"view","support":"view,edit","orders":"view","users360":"view","messages":"view,edit","hiring":"view"}','/admin/desk','team',30),
  ('franchise_manager','Franchise manager','Looks after franchise territories, targets and outlets.','network','{"network":"view,edit,export","sellers":"view","orders":"view","leads":"view,edit","finance":"view","desk":"view,edit","users360":"view"}','/admin/franchise','city',40),
  ('stock_handler','Stock handler','Keeps stock counts, prices and dispatch honest. Cannot see money or people.','package','{"products":"view,edit","orders":"view,edit","desk":"view,edit"}','/admin/products','office',50),
  ('loan_agent_tpl','Loan agent','Works the lender desk: claims loan applications and keeps members updated.','bank','{"funding":"view,edit","documents":"view","users360":"view","support":"view","desk":"view,edit","messages":"view"}','/admin/lender-desk','team',60),
  ('documentation_agent_tpl','Documentation agent','Reviews GST, MSME and registration papers and completes cases.','filecheck','{"documents":"view,edit","users360":"view","messages":"view,edit","desk":"view,edit"}','/admin/documents','team',70),
  ('support_tpl','Support','Answers live chats, callbacks and requests with the customer card in view.','headset','{"support":"view,edit","messages":"view,edit","users360":"view","orders":"view","tutorials":"view","desk":"view,edit"}','/admin/support/desk','team',80),
  ('content_editor_tpl','Content editor','Writes blogs, FAQs, courses and tutorials. No access to people or money.','book','{"seo":"view,edit","tutorials":"view,edit","academy":"view,edit","keywords":"view,edit","desk":"view,edit"}','/admin/seo','none',90),
  ('finance_tpl','Finance','Sees revenue, books, refunds and payouts; can export reports.','bank','{"finance":"view,edit,export","orders":"view","plans":"view","coupons":"view","funding":"view","audit":"view","desk":"view,edit"}','/admin/finance','office',100);

INSERT IGNORE INTO sky_hiring_settings (skey, svalue) VALUES
  ('moderate_posts','1'),
  ('limit_spark','1'),('limit_ignite','3'),('limit_ascend','8'),('limit_summit','20'),('limit_titan','40'),('limit_empire','100'),
  ('sky_screening_min_plan','ignite'),
  ('sla_screening_hours','48');

-- Sky's standing open application (a talent pool, not a vacancy). Real: it just collects CVs for future Sky roles.
INSERT IGNORE INTO sky_opportunities (slug, owner_kind, owner_id, company_name, title, kind, category, summary, description, requirements, skills, location_mode, city, country_code, pay_period, show_pay, openings, hire_mode, status, posted_at)
VALUES ('join-the-sky-talent-pool', 'sky', 0, 'Sky Brand', 'Join the Sky talent pool (open application)', 'job', 'talent-pool',
  'Tell us what you are good at. When a role that fits opens at Sky Brand, our HR team writes to you first.',
  'We are building a marketplace and a business engine that help ordinary people start and grow real businesses across India.\n\nThere is no single vacancy behind this posting. It is an open application: send us your CV and a few lines about the work you love, and our HR team will keep it on file and contact you when something fits.\n\nWe look at people in sales and partnerships, customer care, operations and logistics, content and design, engineering and data, finance and compliance.',
  'Clear writing and honest communication.\nCuriosity about small businesses and how they grow.\nComfort working in Hindi, English or another Indian language.',
  'communication, sales, operations, design, engineering', 'remote', NULL, 'IN', 'month', 0, 1, 'sky', 'open', NOW());
