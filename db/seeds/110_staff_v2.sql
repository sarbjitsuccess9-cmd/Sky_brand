-- Staff & partner-staff platform v2 (STF) — LIVE-SAFE seed. Re-runnable (INSERT IGNORE). No demo people; nothing here locks anyone out:
-- login hours start empty (= no restriction) and the owners are placed at the top of the ladder.

-- ── New permission modules → existing roles ──────────────────────────────────────────────────────────────────────────────────────
-- Owner / Super admin are "all" roles and already cover new modules. "funding" mirrors whoever could already use "finance"
-- (the Lender desk moved from finance → funding so a Loan agent can work loans without seeing the company books).
INSERT IGNORE INTO sky_admin_role_perms (role_id, module, can_view, can_edit, can_delete, can_export)
SELECT role_id, 'funding', can_view, can_edit, can_delete, can_export FROM sky_admin_role_perms WHERE module = 'finance';

-- Every role gets a "My desk" (view). Analyst can look at the org and scoring screens; operations can see scoring.
INSERT IGNORE INTO sky_admin_role_perms (role_id, module, can_view, can_edit, can_delete, can_export)
SELECT id, 'desk', 1, 1, 0, 0 FROM sky_admin_roles WHERE is_all = 0;
INSERT IGNORE INTO sky_admin_role_perms (role_id, module, can_view, can_edit, can_delete, can_export)
SELECT r.id, m.module, 1, 0, 0, 1 FROM sky_admin_roles r JOIN (SELECT 'positions' AS module UNION ALL SELECT 'offices' UNION ALL SELECT 'scoring') m WHERE r.role_key = 'analyst';
INSERT IGNORE INTO sky_admin_role_perms (role_id, module, can_view, can_edit, can_delete, can_export)
SELECT id, 'scoring', 1, 0, 0, 0 FROM sky_admin_roles WHERE role_key IN ('operations', 'support_agent');

-- Roles for the new staff types (system roles: they can be copied and edited, not deleted).
INSERT IGNORE INTO sky_admin_roles (role_key, name, description, is_system, is_all) VALUES
 ('loan_agent',         'Loan agent',          'Works funding applications: lender desk, documents, status updates. Sees only what loans need.', 1, 0),
 ('documentation_agent','Documentation agent', 'Reviews and prepares filings and member documents (GST, MSME, trademark…).', 1, 0),
 ('accounts_agent',     'Accounts / GST agent','Looks at invoices, billing and GST summaries; no product or user changes.', 1, 0),
 ('verification_agent', 'Verification agent',  'Verifies entrepreneurs, sellers and their documents before they go live.', 1, 0);

INSERT IGNORE INTO sky_admin_role_perms (role_id, module, can_view, can_edit, can_delete, can_export)
SELECT r.id, p.module, p.v, p.e, 0, p.x FROM sky_admin_roles r JOIN (
 SELECT 'loan_agent' AS rk, 'funding' AS module, 1 AS v, 1 AS e, 0 AS x
 UNION ALL SELECT 'loan_agent', 'users360', 1, 0, 0
 UNION ALL SELECT 'loan_agent', 'support', 1, 1, 0
 UNION ALL SELECT 'loan_agent', 'desk', 1, 1, 0
 UNION ALL SELECT 'loan_agent', 'scoring', 1, 0, 0
 UNION ALL SELECT 'documentation_agent', 'documents', 1, 1, 0
 UNION ALL SELECT 'documentation_agent', 'users360', 1, 0, 0
 UNION ALL SELECT 'documentation_agent', 'desk', 1, 1, 0
 UNION ALL SELECT 'documentation_agent', 'scoring', 1, 0, 0
 UNION ALL SELECT 'accounts_agent', 'finance', 1, 0, 1
 UNION ALL SELECT 'accounts_agent', 'plans', 1, 0, 0
 UNION ALL SELECT 'accounts_agent', 'orders', 1, 0, 1
 UNION ALL SELECT 'accounts_agent', 'desk', 1, 1, 0
 UNION ALL SELECT 'accounts_agent', 'scoring', 1, 0, 0
 UNION ALL SELECT 'verification_agent', 'entrepreneurs', 1, 1, 0
 UNION ALL SELECT 'verification_agent', 'sellers', 1, 1, 0
 UNION ALL SELECT 'verification_agent', 'documents', 1, 1, 0
 UNION ALL SELECT 'verification_agent', 'users360', 1, 0, 0
 UNION ALL SELECT 'verification_agent', 'desk', 1, 1, 0
 UNION ALL SELECT 'verification_agent', 'scoring', 1, 0, 0
) p ON p.rk = r.role_key;

-- ── Position ladder (1 = most senior). Each reports to the one above. ─────────────────────────────────────────────────────────────
INSERT IGNORE INTO sky_positions (pos_key, name, rank_level, description, requires_2fa, can_approve, can_take_over, can_break_glass, desk_sections, is_system, sort_order) VALUES
 ('owner',       'Owner',       1, 'Owns the company. Final say on everything.',                          1, 1, 1, 1, 'org,approvals,atrisk,score,notices,followups', 1, 10),
 ('director',    'Director',    2, 'Runs a function across offices; answers for every branch below.',   1, 1, 1, 1, 'org,approvals,atrisk,team,score,notices',      1, 20),
 ('branch_head', 'Branch head', 3, 'Runs one office and its managers.',                                  1, 1, 1, 0, 'team,approvals,atrisk,queue,score,notices',    1, 30),
 ('manager',     'Manager',     4, 'Manages team leads and the work of a department.',                   0, 1, 1, 0, 'team,approvals,atrisk,queue,score,notices',    1, 40),
 ('team_lead',   'Team lead',   5, 'Leads a small team of agents; first stop for escalations.',          0, 1, 1, 0, 'team,queue,loans,followups,score,notices',     1, 50),
 ('agent',       'Agent',       6, 'Handles customers and cases every day.',                             0, 0, 0, 0, 'queue,loans,followups,score,notices',          1, 60),
 ('trainee',     'Trainee',     7, 'Learning the job with a mentor; supervised.',                        0, 0, 0, 0, 'training,queue,score,notices',                 1, 70);
UPDATE sky_positions c JOIN sky_positions p ON (c.pos_key, p.pos_key) IN (('director','owner'),('branch_head','director'),('manager','branch_head'),('team_lead','manager'),('agent','team_lead'),('trainee','agent'))
   SET c.parent_id = p.id WHERE c.parent_id IS NULL;
UPDATE sky_positions SET default_role_id = (SELECT id FROM sky_admin_roles WHERE role_key = 'owner')        WHERE pos_key = 'owner'       AND default_role_id IS NULL;
UPDATE sky_positions SET default_role_id = (SELECT id FROM sky_admin_roles WHERE role_key = 'super_admin')  WHERE pos_key IN ('director','branch_head') AND default_role_id IS NULL;
UPDATE sky_positions SET default_role_id = (SELECT id FROM sky_admin_roles WHERE role_key = 'operations')   WHERE pos_key IN ('manager','team_lead') AND default_role_id IS NULL;
UPDATE sky_positions SET default_role_id = (SELECT id FROM sky_admin_roles WHERE role_key = 'support_agent') WHERE pos_key IN ('agent','trainee') AND default_role_id IS NULL;

-- ── Staff types (each linked to a contact-registry role, so customers reach them through the existing privacy-safe path) ──────────
INSERT IGNORE INTO sky_staff_types (type_key, name, description, contact_role_key, queues, skills, commission_pct, is_system) VALUES
 ('loan_agent',    'Loan provider agent',  'Works funding applications end to end: call the applicant, check eligibility, request documents, update status.', 'loan_desk',         'loans',             'loans,eligibility,documents', 0.50, 1),
 ('doc_agent',     'Documentation agent',  'Prepares and reviews filings and member documents.',                                                              'documentation_ca',  'documents',         'gst,msme,trademark,filings',  0.00, 1),
 ('care_agent',    'Customer-care agent',  'Answers live chats, call-backs and help requests.',                                                               'support',           'chats,requests',    'chat,orders,plans',           0.00, 1),
 ('sales_agent',   'Sales / lead agent',   'Follows up leads and enquiries and books meetings.',                                                              'sales',             'leads',             'sales,plans,onboarding',      0.00, 1),
 ('accounts_agent','Accounts / GST agent', 'Billing questions, invoices, GST summaries and returns support.',                                                 'tax_gst',           'requests,gst',      'gst,billing,invoices',        0.00, 1),
 ('verify_agent',  'Verification agent',   'Verifies businesses, sellers and documents before they go live.',                                                 'marketplace_onboarding', 'verification,documents', 'kyc,documents',     0.00, 1);
UPDATE sky_staff_types SET default_role_id = (SELECT id FROM sky_admin_roles WHERE role_key = 'loan_agent')          WHERE type_key = 'loan_agent'     AND default_role_id IS NULL;
UPDATE sky_staff_types SET default_role_id = (SELECT id FROM sky_admin_roles WHERE role_key = 'documentation_agent') WHERE type_key = 'doc_agent'      AND default_role_id IS NULL;
UPDATE sky_staff_types SET default_role_id = (SELECT id FROM sky_admin_roles WHERE role_key = 'support_agent')       WHERE type_key = 'care_agent'    AND default_role_id IS NULL;
UPDATE sky_staff_types SET default_role_id = (SELECT id FROM sky_admin_roles WHERE role_key = 'sales_leads')         WHERE type_key = 'sales_agent'   AND default_role_id IS NULL;
UPDATE sky_staff_types SET default_role_id = (SELECT id FROM sky_admin_roles WHERE role_key = 'accounts_agent')      WHERE type_key = 'accounts_agent' AND default_role_id IS NULL;
UPDATE sky_staff_types SET default_role_id = (SELECT id FROM sky_admin_roles WHERE role_key = 'verification_agent')  WHERE type_key = 'verify_agent'   AND default_role_id IS NULL;

-- ── Company + head office (placeholders — edit in Admin → Offices) ────────────────────────────────────────────────────────────────
INSERT INTO sky_companies (legal_name, trade_name) SELECT 'Sky Brand', 'Sky Brand' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM sky_companies);
INSERT IGNORE INTO sky_offices (company_id, code, name, is_hq) SELECT (SELECT MIN(id) FROM sky_companies), 'HQ', 'Head office', 1 FROM DUAL WHERE EXISTS (SELECT 1 FROM sky_companies);

-- Existing owners start at the top of the ladder in the head office.
INSERT IGNORE INTO sky_staff_org (user_id, position_id, office_id)
SELECT p.user_id, (SELECT id FROM sky_positions WHERE pos_key = 'owner'), (SELECT id FROM sky_offices WHERE code = 'HQ')
FROM sky_staff_profiles p WHERE p.is_owner = 1;

-- A few public holidays so the calendar is not empty (every office). Edit or delete in Admin → Login hours.
INSERT IGNORE INTO sky_holidays (holiday_date, name, office_id) VALUES
 ('2026-12-25', 'Christmas Day', 0), ('2027-01-26', 'Republic Day', 0), ('2027-08-15', 'Independence Day', 0), ('2027-10-02', 'Gandhi Jayanti', 0);

-- ── Settings ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
INSERT IGNORE INTO sky_staffv2_settings (k, v) VALUES
 ('hours_enforce', '1'),            -- master switch for login hours / IP rules (owners are always exempt)
 ('hours_warn_min', '10'),          -- warn this many minutes before a shift ends, then sign out
 ('sla_chat_first_min', '5'),       -- first reply to a customer chat
 ('sla_chat_resolve_min', '240'),   -- chat closed within
 ('team_weight', '30'),             -- % of a manager's standing that comes from their team's average
 ('at_risk_score', '60'),           -- below this a person (or a manager's team) is "at risk"
 ('auto_escalate', '1'),            -- the SLA sweep raises a chat that missed its first-reply time to the person's superior
 ('backup_keep_days', '90'),        -- how long pre-purge backup files are kept
 ('dual_control', '0'),             -- 1 = backup downloads and staff exports need a second person's approval
 ('break_glass_minutes', '60'),
 ('twofa_grace_days', '7'),         -- how long a senior position may sign in before 2-step is set up
 ('attendance_grace_min', '15');

-- ── Score formula (editable in Admin → Scoring) ──────────────────────────────────────────────────────────────────────────────────
INSERT IGNORE INTO sky_score_weights (metric_key, label, description, weight, target_value, sort_order) VALUES
 ('response_time', 'Response time',        'Average minutes from a chat being assigned to the first reply. Lower is better.',               20, 5,  10),
 ('resolution',    'Resolution rate',      'Share of the chats, requests and loans handed to the person that were closed or decided.',       20, 85, 20),
 ('csat',          'Customer rating',      'Average of customer ratings (1–5 stars), shown as a percentage.',                                25, 90, 30),
 ('reopen',        'Reopen rate',          'Share of closed chats that had to be reopened. Lower is better.',                                10, 5,  40),
 ('sla',           'On-time (SLA)',        'Share of requests finished before their deadline and chats first-answered within the SLA.',      10, 90, 50),
 ('notes',         'Notes quality',        'Share of closed chats with a useful case note or closing note for the next agent.',               5, 70, 60),
 ('attendance',    'Login-hour adherence', 'Share of sign-ins that were inside the person''s own hours (no hours set = full marks).',          5, 95, 70),
 ('qa',            'QA audits',            'Average of quality reviews and internal reviews from superiors (1–5 stars).',                     5, 80, 80);

INSERT IGNORE INTO sky_badges (badge_key, label, description, rule_type, rule_value, tone) VALUES
 ('top3',      'Top 3 this month',  'One of the three best standings in the month.',          'top_n',       3,  'ok'),
 ('steady',    'Steady hand',       'Standing of 80 or more for the month.',                  'min_score',   80, 'brand'),
 ('five_star', 'Customers love me', 'Customer rating of 90% or more with at least 5 reviews.', 'min_csat',    90, 'warn'),
 ('reviewed',  'Well reviewed',     'At least 10 customer reviews in the month.',            'min_reviews', 10, 'muted');

-- ── Retention classes (what may be deleted after N days; legal / financial / audit data is excluded in code and listed on the page) ──
INSERT IGNORE INTO sky_retention_classes (class_key, days, enabled, backup_first) VALUES
 ('chat_media', 30, 1, 1), ('drafts', 30, 1, 1), ('sessions', 30, 1, 1), ('delivery_logs', 30, 1, 1), ('tracking', 30, 1, 1), ('temp_resolved', 30, 1, 1);

-- ── Scheduler jobs (handlers in src/features/staffv2/jobs.ts, registered into the automation runner) ─────────────────────────────
INSERT IGNORE INTO sky_jobs (job_key, label, description, every_minutes, enabled, next_run_at) VALUES
 ('staff.scheduled',  'Send scheduled chat messages',  'Sends "send later" chat messages when they fall due and reminds staff of follow-ups.',               1,    1, NULL),
 ('staff.sla_sweep',  'Staff SLA sweep',               'Raises chats that missed their first-reply time to the person''s superior and warns when a shift is about to end.', 5, 1, NULL),
 ('staff.score_refresh','Refresh staff scores',        'Recomputes this month''s scores, team standings, at-risk flags and badges.',                          60,   1, NULL),
 ('audit.seal',       'Seal the audit log',            'Chains the newest audit rows into a hash seal so tampering is detectable.',                          60,   1, NULL),
 ('retention.run',    'Retention: back up, then purge','Backs up and deletes data past its retention days (per class), and removes expired backup files.',     1440, 1, NULL);

-- ── Onboarding checklist, training, first notice ────────────────────────────────────────────────────────────────────────────────
INSERT IGNORE INTO sky_onboarding_items (item_key, label, needs_doc, required, sort_order) VALUES
 ('id_proof',      'Government photo ID (copy on file)',        1, 1, 10),
 ('address_proof', 'Address proof',                              1, 1, 20),
 ('pan',           'PAN card',                                   1, 1, 30),
 ('bank',          'Bank account details for payroll',           1, 0, 40),
 ('agreement',     'Signed employment / confidentiality letter', 1, 1, 50),
 ('policy',        'Read the privacy & recorded-chat policy',    0, 1, 60),
 ('training',      'Finished the starter training modules',      0, 1, 70),
 ('laptop',        'Device and access handed over',              0, 0, 80);

INSERT IGNORE INTO sky_training_modules (mod_key, title, body, quiz_json, pass_mark, required_for) VALUES
 ('privacy_basics', 'Privacy & recorded chat',
  'Customers and businesses never see each other''s phone numbers or e-mail. Everything is said in the recorded chat, which is kept for the customer''s protection and yours. Never ask for or share a number outside the chat. Never share Aadhaar or PAN in a message. If a customer insists on a call, use the urgent-call button so it is logged.',
  '[{"q":"A customer asks you to call them on WhatsApp. What do you do?","options":["Give them your number","Keep the conversation in the recorded chat and use the urgent-call flow if it really is urgent","Ignore them"],"answer":1},{"q":"Where may Aadhaar or PAN numbers be shared?","options":["In the chat","By e-mail","Only through the secure form, never in a message"],"answer":2},{"q":"Why is the chat recorded?","options":["To protect the customer and the staff","To sell the data","No reason"],"answer":0}]', 70, ''),
 ('chat_handling', 'Handling a customer chat',
  'Greet by first name, answer in plain words, write a case note before you close so the next agent knows what happened, and escalate to your team lead when you are stuck rather than guessing. Reply to a waiting chat within the first-reply time.',
  '[{"q":"What should you do before closing a chat?","options":["Nothing","Write a short case note for the next agent","Delete the chat"],"answer":1},{"q":"You are stuck on a billing question. You should…","options":["Guess","Escalate to your team lead with context","Close the chat"],"answer":1}]', 70, ''),
 ('loan_desk_basics', 'Loan desk basics',
  'An application moves from submitted to a call, an eligibility check, a document request and a decision. Never promise approval. Tell the applicant what comes next at every step, and record the decision note.',
  '[{"q":"Can you promise a loan will be approved?","options":["Yes if the amount is small","No - only the lender decides","Yes if they ask nicely"],"answer":1},{"q":"After an eligibility check passes the usual next step is…","options":["Disburse","Request documents","Close the application"],"answer":1}]', 70, 'agent,team_lead,trainee');
