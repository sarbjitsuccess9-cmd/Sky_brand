-- PR seed (live-safe, INSERT IGNORE): professional types, plans, credit packs, settings, "works with" links, feature switch.

INSERT IGNORE INTO sky_pro_types (type_key, label, plural, tagline, description, registration_label, requires_licence, stages, checklists, sort_order) VALUES
('ca','Chartered Accountant','Chartered Accountants','GST, ITR, audit and books done right','Registered CAs who file returns, run audits and keep a small business compliant.','ICAI membership number',1,
 '[{"key":"intake","label":"Intake"},{"key":"documents","label":"Collecting documents"},{"key":"working","label":"In progress"},{"key":"filing","label":"Filing"},{"key":"done","label":"Done"}]',
 '{"*":["Introduce yourself in the chat","Confirm the scope and fee","Collect the client papers"],"gst":["PAN and Aadhaar of the proprietor","Address proof of the business","Bank statement or cancelled cheque","File the GST application","Share the ARN with the client"],"itr":["Form 16 / income details","Bank statements for the year","Investment proofs","Compute tax and share the draft","File the return and share the acknowledgement"],"audit":["Trial balance and ledgers","Bank reconciliation","Draft the audit notes","Share the signed report"]}',1),
('lawyer','Lawyer','Lawyers','Trademarks, agreements and legal notices','Advocates for brand protection, contracts and business disputes.','Bar Council enrolment number',1,
 '[{"key":"intake","label":"Intake"},{"key":"drafting","label":"Drafting"},{"key":"review","label":"Client review"},{"key":"filing","label":"Filing / signing"},{"key":"done","label":"Done"}]',
 '{"*":["Introduce yourself in the chat","Confirm the scope and fee","Collect the facts and papers"],"trademark":["Logo and brand name","Applicant details","Class and goods or services","Search for similar marks","File the application","Share the application number"],"agreements":["Parties and terms","Draft the agreement","Send for the client''s review","Final signed copy"]}',2),
('documenter','Documentation Expert','Documentation Experts','Registrations and licences without the running around','Specialists in GST, Udyam, FSSAI, shop licence and other filings.','Registration / agency number',0,
 '[{"key":"intake","label":"Intake"},{"key":"documents","label":"Collecting documents"},{"key":"filing","label":"Filing"},{"key":"followup","label":"Follow-up with the office"},{"key":"done","label":"Done"}]',
 '{"*":["Introduce yourself in the chat","List the papers needed","Collect and check the papers"],"licences":["Premises proof","Owner ID and photos","File the application","Track the application","Hand over the certificate"]}',3),
('accountant','Accountant','Accountants','Bookkeeping and monthly accounts','Bookkeepers who keep accounts tidy and ready for returns.','Registration / firm number (optional)',0,
 '[{"key":"intake","label":"Intake"},{"key":"setup","label":"Books set-up"},{"key":"monthly","label":"Monthly work"},{"key":"review","label":"Review"},{"key":"done","label":"Done"}]',
 '{"*":["Introduce yourself in the chat","Agree the monthly scope","Get access to bank and invoices"],"bookkeeping":["Open the chart of accounts","Enter last month''s bank statement","Reconcile and share the summary"]}',4),
('assistant_manager','Assistant Manager','Assistant Managers','An extra pair of hands to run your operations','People who take on day-to-day operations work for small businesses.','Registration number (optional)',0,
 '[{"key":"intake","label":"Intake"},{"key":"plan","label":"Plan"},{"key":"doing","label":"Doing"},{"key":"review","label":"Review"},{"key":"done","label":"Done"}]',
 '{"*":["Introduce yourself in the chat","Write down the tasks and deadlines","Share a weekly update"],"operations":["Map the current process","Pick the three biggest delays","Fix them one by one"]}',5),
('motivator','Business Motivator','Business Motivators','Coaching and accountability for first-time founders','Coaches who help founders stay on track.','Registration number (optional)',0,NULL,'{"*":["Introduce yourself in the chat","Agree the goal for the first month","Weekly check-in"]}',6),
('franchise_consultant','Franchise Consultant','Franchise Consultants','Choose, set up and grow a franchise','Advisers for franchise selection, territory and agreements.','Registration number (optional)',0,NULL,'{"*":["Introduce yourself in the chat","Understand budget and city","Shortlist options"]}',7),
('auditor','Auditor','Auditors','Statutory, tax and internal audits','Independent auditors for compliance and assurance.','ICAI membership number',1,NULL,'{"*":["Introduce yourself in the chat","Confirm the scope and fee","Collect the books"]}',8),
('company_secretary','Company Secretary','Company Secretaries','Company and LLP set-up and annual filings','CS professionals for incorporation and ROC compliance.','ICSI membership number',1,NULL,'{"*":["Introduce yourself in the chat","Confirm the scope and fee","Collect the director papers"]}',9),
('influencer_manager','Influencer Manager','Influencer Managers','Creator campaigns managed end to end','Managers who plan and run creator campaigns.','Registration number (optional)',0,NULL,'{"*":["Introduce yourself in the chat","Agree the campaign goal","Shortlist creators"]}',10);

INSERT IGNORE INTO sky_pro_plans (plan_key, label, tagline, price, duration_days, gst_percent, monthly_picks, priority, max_open, perks, sort_order) VALUES
('free','Free','Start with a few leads every month',0,30,0,3,0,5,'3 leads a month\nProfile card on Sky\nRecorded chat with every client',1),
('basic','Basic','For steady work',999,30,18,10,1,10,'10 leads a month\nOffered new leads before Free partners\nQuotes and deliverables',2),
('growth','Growth','More leads, earlier',2499,30,18,30,2,25,'30 leads a month\nOffered new leads before Basic\nTop spot in your city''s directory\nReview replies',3),
('elite','Elite','First pick of every lead',5999,30,18,100,3,60,'100 leads a month\nFirst offer on every new lead\nFeatured badge on your profile\nPriority support line',4);

INSERT IGNORE INTO sky_pro_credit_packs (pack_key, label, credits, price, gst_percent, sort_order) VALUES
('c5','5 extra leads',5,499,18,1),('c15','15 extra leads',15,1299,18,2),('c40','40 extra leads',40,2999,18,3);

INSERT IGNORE INTO sky_pro_settings (skey, svalue, description) VALUES
('commission_pct','10','Sky''s cut of a professional''s fee, in percent (a single pro can have their own)'),
('min_payout','500','Smallest payout a professional can ask for (₹)'),
('payout_hold_days','0','Days an earning waits before it can be paid out'),
('auto_verify','0','1 = new professionals are verified without a staff check (never recommended)'),
('referral_enquiry','0','1 = a "works with" suggestion opens an enquiry straight away; 0 = staff review it first'),
('review_window_days','60','How long after a case closes the client can review it');

INSERT IGNORE INTO sky_partner_links (from_type, to_type, note, weight) VALUES
('documenter','ca','After the registration, books and returns need a CA',8),
('documenter','lawyer','Trademark and agreements follow registration',6),
('ca','lawyer','Company set-up and agreements',7),
('ca','accountant','Monthly bookkeeping after a GST or ITR case',7),
('ca','auditor','Audit when turnover crosses the limit',5),
('ca','company_secretary','Company or LLP incorporation',6),
('lawyer','ca','Tax advice on a new contract or company',6),
('lawyer','documenter','Licences and registrations',5),
('accountant','ca','Returns, audit and notices',8),
('assistant_manager','accountant','Books for the operations you run',5),
('motivator','franchise_consultant','When the founder wants to franchise',4),
('franchise_consultant','lawyer','Franchise agreements',7),
('franchise_consultant','ca','Funding and financial planning',5);

INSERT IGNORE INTO sky_feature_flags (flag_key, label, description, enabled, scope, is_system) VALUES
('pro_network','Professional partners','Sign-up, panel and public directory for CAs, lawyers, documenters and other professionals.',1,'global',1);
