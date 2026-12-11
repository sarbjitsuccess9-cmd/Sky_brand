-- LD seed: lead pipeline, sources, scoring + assignment rules, enquiry categories + plan quotas, document-type catalogue with checklists, templates, switches, scheduler jobs.
-- INSERT IGNORE only — safe to re-run on a live database, never overwrites what staff changed. No demo data.

INSERT IGNORE INTO sky_lead_stages (stage_key, label, color, kind, sort_order) VALUES
('new','New','#1463ff','open',1),('contacted','Contacted','#7c5cff','open',2),('qualified','Qualified','#22d3ee','open',3),
('proposal','Proposal sent','#ffb020','open',4),('won','Won','#12b76a','won',5),('lost','Lost','#e5484d','lost',6);

INSERT IGNORE INTO sky_lead_sources (source_key, label, sla_minutes, default_role_key, monthly_cost, sort_order) VALUES
('contact_form','Contact form',120,'support',0,1),
('partner_form','Work with us form',240,'sales',0,2),
('become_seller','Become a seller',240,'marketplace_onboarding',0,3),
('callback','Call-back request',60,'support',0,4),
('chat','Live chat',60,'support',0,5),
('store_enquiry','Store enquiry',480,'sales',0,6),
('product_enquiry','Product enquiry',480,'sales',0,7),
('pro_enquiry','Professional enquiry',240,'documentation_ca',0,8),
('venture_enquiry','Future venture enquiry',240,'sales',0,9),
('ad_enquiry','Advertise with us',240,'sales',0,10),
('ad_click','Ad click',1440,'sales',0,11),
('webinar','Webinar registration',1440,'sales',0,12),
('plan_interest','Plan interest',240,'sales',0,13),
('enquiry','Enquiry engine',240,'documentation_ca',0,14),
('import','CSV import',1440,'sales',0,15),
('manual','Added by staff',240,'sales',0,16),
('other','Other',480,'sales',0,17);

INSERT IGNORE INTO sky_lead_scoring_rules (id, label, field, op, value, points, sort_order) VALUES
(1,'Gave a phone number','has_phone','yes','',10,1),
(2,'Gave an e-mail','has_email','yes','',5,2),
(3,'Named a company','has_company','yes','',8,3),
(4,'Wrote a real message (40+ characters)','message_length','gte','40',8,4),
(5,'Already a Sky member','member','yes','',10,5),
(6,'Wants to invest or franchise','interest','in','investor,franchise',20,6),
(7,'Wants to become a distributor or white-label partner','interest','in','distributor,white_label',15,7),
(8,'Wants to sell on Sky','interest','in','seller',12,8),
(9,'Asked for a call-back','source','eq','callback',15,9),
(10,'Interested in a plan','source','eq','plan_interest',18,10),
(11,'Came through an ad','source','eq','ad_enquiry',10,11),
(12,'Big deal (₹1 lakh or more)','value','gte','100000',20,12),
(13,'Metro city','city','in','mumbai,delhi,bengaluru,pune,hyderabad,chennai,kolkata,ahmedabad',5,13),
(14,'Support question only','interest','eq','support',-15,14);

INSERT IGNORE INTO sky_lead_assign_rules (id, label, priority, match_source, match_interest, min_score, role_key) VALUES
(1,'Support questions go to the support team',10,'contact_form,callback,chat','support',NULL,'support'),
(2,'New sellers go to marketplace onboarding',20,'become_seller',NULL,NULL,'marketplace_onboarding'),
(3,'Paperwork enquiries go to the documentation desk',30,'enquiry,pro_enquiry',NULL,NULL,'documentation_ca'),
(4,'Everything else goes to sales',100,NULL,NULL,NULL,'sales');

INSERT IGNORE INTO sky_enquiry_categories (cat_key, label, partner_types, pick_credits, sort_order) VALUES
('gst','GST registration & returns','ca,accountant,documenter',1,1),
('itr','Income tax return (ITR)','ca,accountant',1,2),
('bookkeeping','Bookkeeping & accounts','accountant,ca',1,3),
('trademark','Trademark & brand protection','lawyer,documenter',1,4),
('agreements','Agreements & contracts','lawyer',1,5),
('company_setup','Company / LLP setup','ca,company_secretary,documenter',2,6),
('licences','Shop, food & other licences','documenter',1,7),
('audit','Audit & compliance','auditor,ca',2,8),
('funding','Loans & funding help','ca,franchise_consultant',1,9),
('operations','Business operations help','assistant_manager,motivator',1,10),
('franchise','Franchise advice','franchise_consultant',1,11),
('other','Something else','',1,12);

INSERT IGNORE INTO sky_enquiry_plan_quota (plan_key, label, monthly_picks, priority, sort_order) VALUES
('free','Free',3,0,1),('basic','Basic',10,1,2),('growth','Growth',30,2,3),('elite','Elite',100,3,4);

INSERT IGNORE INTO sky_enquiry_settings (setting_key, setting_value, description) VALUES
('offer_to','5','How many eligible partners are offered each new enquiry'),
('offer_hours','48','How long an offer stays open to a partner (hours)'),
('enquiry_days','7','An enquiry nobody picks closes after this many days'),
('min_rating','0','Partners rated below this are not offered enquiries (0 = no limit)'),
('release_refund','1','Give the credit back when a partner releases an enquiry within the refund window (1 = yes)'),
('refund_hours','24','Hours after a pick in which releasing refunds the credit'),
('max_per_ip_hour','5','New public enquiries per visitor per hour');

INSERT IGNORE INTO sky_doc_types (code, name, category, description, fee, sla_days, renewal_months, recurrence, remind_days_before, registration_code, sort_order) VALUES
('GST','GST registration','registration','Get your GSTIN so you can sell across states and claim input tax credit.',1499,7,NULL,'none',30,'GST',1),
('GST_RETURN','GST return filing','tax','Monthly or quarterly GSTR-1 and GSTR-3B filing.',499,3,NULL,'monthly',7,NULL,2),
('UDYAM','Udyam (MSME) registration','registration','Free MSME badge for cheaper loans, subsidies and tenders.',299,3,NULL,'none',30,'UDYAM',3),
('TM','Trademark filing','ip','Protect your brand name and logo for 10 years.',4999,15,120,'none',180,'TM',4),
('TM_RENEW','Trademark renewal','ip','Renew a registered trademark before it lapses.',3999,10,120,'none',180,NULL,5),
('IEC','Import-export code (IEC)','registration','Needed to import or export goods.',1999,5,NULL,'none',30,'IEC',6),
('FSSAI','FSSAI food licence','licence','Mandatory for any food or drink business.',1999,10,12,'none',45,'FSSAI',7),
('SHOP','Shop & establishment licence','licence','For a physical shop, office or warehouse.',1499,7,12,'none',45,'SHOP',8),
('PVTLTD','Private limited company','company','Incorporate a private limited company with MCA.',9999,15,NULL,'none',30,'PVTLTD',9),
('LLP','LLP incorporation','company','Partners sharing a business with limited liability.',7999,12,NULL,'none',30,'LLP',10),
('DRUG','Drug licence','licence','For a pharmacy or medical store.',4999,30,60,'none',90,'DRUG',11),
('DPIIT','DPIIT startup recognition','registration','Startup tax benefits and faster IP filing.',2999,10,NULL,'none',30,'DPIIT',12),
('ITR','Income tax return (ITR)','tax','Annual income tax return for a business owner or firm.',1999,5,NULL,'yearly',30,NULL,13),
('TDS_RETURN','TDS return','tax','Quarterly TDS return filing.',799,5,NULL,'quarterly',10,NULL,14),
('ROC_ANNUAL','Company annual filing (ROC)','company','AOC-4 and MGT-7 filings for companies.',5999,15,NULL,'yearly',30,NULL,15),
('AGREEMENT','Agreement drafting','other','Vendor, partnership, franchise or employment agreement drafted by a lawyer.',2999,7,NULL,'none',14,NULL,16);

INSERT IGNORE INTO sky_doc_checklist (type_id, item_key, label, help, required, kind, sort_order)
SELECT t.id, v.item_key, v.label, v.help, v.required, v.kind, v.sort_order FROM sky_doc_types t JOIN (
SELECT 'GST' AS code, 'pan' AS item_key, 'PAN card of the owner' AS label, 'Clear photo or scan, both sides if applicable' AS help, 1 AS required, 'upload' AS kind, 1 AS sort_order
UNION ALL SELECT 'GST', 'aadhaar', 'Aadhaar card of the owner', 'Front and back', 1, 'upload', 2
UNION ALL SELECT 'GST', 'photo', 'Passport-size photo', 'Recent, plain background', 1, 'upload', 3
UNION ALL SELECT 'GST', 'address_proof', 'Business address proof', 'Electricity bill, rent agreement or property tax receipt (not older than 2 months)', 1, 'upload', 4
UNION ALL SELECT 'GST', 'rent', 'Rent agreement and landlord NOC', 'Only if the premises are rented', 0, 'upload', 5
UNION ALL SELECT 'GST', 'bank', 'Cancelled cheque or bank statement', 'Shows account number, IFSC and your name', 1, 'upload', 6
UNION ALL SELECT 'GST', 'contact', 'Mobile number and e-mail for the OTP', 'We will ask for the OTP only during the filing', 1, 'info', 7
UNION ALL SELECT 'GST_RETURN', 'sales', 'Sales register or invoices for the period', 'Excel or PDF', 1, 'upload', 1
UNION ALL SELECT 'GST_RETURN', 'purchases', 'Purchase bills for the period', 'For input tax credit', 1, 'upload', 2
UNION ALL SELECT 'GST_RETURN', 'prev', 'Last filed return acknowledgement', 'If any', 0, 'upload', 3
UNION ALL SELECT 'UDYAM', 'aadhaar', 'Aadhaar card of the owner', 'Front and back', 1, 'upload', 1
UNION ALL SELECT 'UDYAM', 'pan', 'PAN card of the owner', 'Clear photo or scan, both sides if applicable', 1, 'upload', 2
UNION ALL SELECT 'UDYAM', 'gstin', 'GSTIN (if you have one)', NULL, 0, 'upload', 3
UNION ALL SELECT 'UDYAM', 'bank', 'Cancelled cheque or bank statement', 'Shows account number, IFSC and your name', 1, 'upload', 4
UNION ALL SELECT 'UDYAM', 'activity', 'What your business does and its start date', NULL, 1, 'info', 5
UNION ALL SELECT 'TM', 'pan', 'PAN card of the owner', 'Clear photo or scan, both sides if applicable', 1, 'upload', 1
UNION ALL SELECT 'TM', 'logo', 'Logo or word mark (clear image)', 'PNG or JPG, at least 1000 px wide', 1, 'upload', 2
UNION ALL SELECT 'TM', 'poa', 'Signed power of attorney', 'We will give you the form to sign', 1, 'upload', 3
UNION ALL SELECT 'TM', 'usage', 'Proof of use since date (invoice or website)', 'Only if the brand is already in use', 0, 'upload', 4
UNION ALL SELECT 'TM', 'class', 'Business activity (to choose the trademark class)', NULL, 1, 'info', 5
UNION ALL SELECT 'TM_RENEW', 'cert', 'Trademark registration certificate', NULL, 1, 'upload', 1
UNION ALL SELECT 'TM_RENEW', 'poa', 'Signed power of attorney', NULL, 1, 'upload', 2
UNION ALL SELECT 'IEC', 'pan', 'PAN card of the owner', 'Clear photo or scan, both sides if applicable', 1, 'upload', 1
UNION ALL SELECT 'IEC', 'cheque', 'Cancelled cheque of the business account', NULL, 1, 'upload', 2
UNION ALL SELECT 'IEC', 'address_proof', 'Business address proof', 'Electricity bill, rent agreement or property tax receipt (not older than 2 months)', 1, 'upload', 3
UNION ALL SELECT 'IEC', 'photo', 'Passport-size photo', NULL, 1, 'upload', 4
UNION ALL SELECT 'FSSAI', 'photo', 'Passport-size photo', 'Recent, plain background', 1, 'upload', 1
UNION ALL SELECT 'FSSAI', 'aadhaar', 'Aadhaar card of the owner', 'Front and back', 1, 'upload', 2
UNION ALL SELECT 'FSSAI', 'address_proof', 'Business address proof', 'Electricity bill, rent agreement or property tax receipt (not older than 2 months)', 1, 'upload', 3
UNION ALL SELECT 'FSSAI', 'menu', 'List of food items you make or sell', NULL, 1, 'upload', 4
UNION ALL SELECT 'FSSAI', 'plan', 'Floor plan of the kitchen or shop', 'Needed for a state licence', 0, 'upload', 5
UNION ALL SELECT 'FSSAI', 'noc', 'NOC from the landlord', 'If rented', 0, 'upload', 6
UNION ALL SELECT 'SHOP', 'aadhaar', 'Aadhaar card of the owner', 'Front and back', 1, 'upload', 1
UNION ALL SELECT 'SHOP', 'pan', 'PAN card of the owner', 'Clear photo or scan, both sides if applicable', 1, 'upload', 2
UNION ALL SELECT 'SHOP', 'address_proof', 'Business address proof', 'Electricity bill, rent agreement or property tax receipt (not older than 2 months)', 1, 'upload', 3
UNION ALL SELECT 'SHOP', 'photo_shop', 'Photo of the shop front with signboard', NULL, 1, 'upload', 4
UNION ALL SELECT 'SHOP', 'staff', 'Number of staff', NULL, 1, 'info', 5
UNION ALL SELECT 'PVTLTD', 'dir_pan', 'PAN of each director', NULL, 1, 'upload', 1
UNION ALL SELECT 'PVTLTD', 'dir_aadhaar', 'Aadhaar of each director', NULL, 1, 'upload', 2
UNION ALL SELECT 'PVTLTD', 'dir_photo', 'Photo of each director', NULL, 1, 'upload', 3
UNION ALL SELECT 'PVTLTD', 'office', 'Registered office proof and landlord NOC', NULL, 1, 'upload', 4
UNION ALL SELECT 'PVTLTD', 'names', 'Three company names you like', NULL, 1, 'info', 5
UNION ALL SELECT 'PVTLTD', 'capital', 'Authorised and paid-up capital', NULL, 1, 'info', 6
UNION ALL SELECT 'LLP', 'part_pan', 'PAN of each partner', NULL, 1, 'upload', 1
UNION ALL SELECT 'LLP', 'part_aadhaar', 'Aadhaar of each partner', NULL, 1, 'upload', 2
UNION ALL SELECT 'LLP', 'office', 'Registered office proof and landlord NOC', NULL, 1, 'upload', 3
UNION ALL SELECT 'LLP', 'names', 'Three LLP names you like', NULL, 1, 'info', 4
UNION ALL SELECT 'LLP', 'contribution', 'Capital contribution of each partner', NULL, 1, 'info', 5
UNION ALL SELECT 'DRUG', 'pan', 'PAN card of the owner', 'Clear photo or scan, both sides if applicable', 1, 'upload', 1
UNION ALL SELECT 'DRUG', 'address_proof', 'Business address proof', 'Electricity bill, rent agreement or property tax receipt (not older than 2 months)', 1, 'upload', 2
UNION ALL SELECT 'DRUG', 'pharmacist', 'Registered pharmacist certificate', NULL, 1, 'upload', 3
UNION ALL SELECT 'DRUG', 'plan', 'Premises plan (minimum area required)', NULL, 1, 'upload', 4
UNION ALL SELECT 'DRUG', 'fridge', 'Proof of refrigerator and storage', NULL, 0, 'upload', 5
UNION ALL SELECT 'DPIIT', 'incorp', 'Certificate of incorporation or LLP deed', NULL, 1, 'upload', 1
UNION ALL SELECT 'DPIIT', 'pitch', 'Short description of the innovation', NULL, 1, 'info', 2
UNION ALL SELECT 'DPIIT', 'website', 'Website or pitch deck', NULL, 0, 'upload', 3
UNION ALL SELECT 'ITR', 'form16', 'Form 16 / income details', NULL, 1, 'upload', 1
UNION ALL SELECT 'ITR', 'ais', 'Form 26AS and AIS (download from the portal)', NULL, 1, 'upload', 2
UNION ALL SELECT 'ITR', 'bank', 'Bank statements for the year', NULL, 1, 'upload', 3
UNION ALL SELECT 'ITR', 'invest', 'Investment proofs (80C, insurance, etc.)', NULL, 0, 'upload', 4
UNION ALL SELECT 'ITR', 'books', 'Profit & loss and balance sheet (if a business)', NULL, 0, 'upload', 5
UNION ALL SELECT 'TDS_RETURN', 'challan', 'TDS challans for the quarter', NULL, 1, 'upload', 1
UNION ALL SELECT 'TDS_RETURN', 'deductees', 'Deductee list with PAN and amounts', NULL, 1, 'upload', 2
UNION ALL SELECT 'ROC_ANNUAL', 'fin', 'Signed financial statements', NULL, 1, 'upload', 1
UNION ALL SELECT 'ROC_ANNUAL', 'minutes', 'Board and AGM minutes', NULL, 1, 'upload', 2
UNION ALL SELECT 'ROC_ANNUAL', 'audit', 'Auditor''s report', NULL, 1, 'upload', 3
UNION ALL SELECT 'ROC_ANNUAL', 'share', 'Shareholding list', NULL, 1, 'upload', 4
UNION ALL SELECT 'AGREEMENT', 'parties', 'Names and addresses of both parties', NULL, 1, 'info', 1
UNION ALL SELECT 'AGREEMENT', 'terms', 'Key terms (price, duration, duties)', NULL, 1, 'info', 2
UNION ALL SELECT 'AGREEMENT', 'draft', 'Any draft or earlier agreement', NULL, 0, 'upload', 3
) v ON v.code = t.code COLLATE utf8mb4_unicode_ci;

INSERT IGNORE INTO sky_doc_templates (slug, title, category, description, body, sort_order) VALUES
('power-of-attorney','Power of attorney (general)','legal','Authorises Sky Brand''s advisor to file on your behalf.','POWER OF ATTORNEY

I, {{client_name}}, owner of {{business}}, authorise the Sky Brand advisor named in case {{case_code}} to file, sign and follow up the application on my behalf with the concerned authority.

Date: {{date}}
Signature: ____________________',1),
('authorization-letter','Authorisation letter','legal','Short letter allowing the advisor to collect documents.','AUTHORISATION LETTER

To whom it may concern,

{{client_name}} ({{business}}) authorises the bearer to submit and collect documents for case {{case_code}}.

Date: {{date}}
Signature: ____________________',2),
('rent-noc','Landlord NOC for business address','licence','Landlord''s no-objection letter for registration.','NO OBJECTION CERTIFICATE

I, ______________ (landlord), have no objection to {{client_name}} using the premises at ______________ as the business address of {{business}}.

Date: {{date}}
Signature: ____________________',3),
('gst-sales-sheet','GST sales sheet (what to send your CA)','tax','What a monthly sales sheet should contain.','For each invoice: date, invoice number, customer name, customer GSTIN (if any), taxable value, GST rate, GST amount, state of supply.
Send it by the 5th of every month so the return is ready before the 11th. Case {{case_code}}.',4),
('trademark-brief','Trademark brief','ip','What we need to file your trademark.','Brand name: ____________
Logo attached: yes / no
Goods or services: ____________
In use since: ____________
Owner: {{client_name}} ({{business}})
Case: {{case_code}}',5);

INSERT IGNORE INTO sky_feature_flags (flag_key, label, description, enabled, scope, is_system) VALUES
('lead_auto_assign','Auto-assign new leads','New leads are given to a staff member by the assignment rules (round-robin by fewest open leads).',1,'global',1),
('lead_auto_score','Auto-score leads','Leads are scored by the scoring rules when they arrive and whenever they change.',1,'global',1),
('lead_sla_alerts','Lead SLA alerts','Tell the owner (and the sales desk) when a lead has waited past its response time.',1,'global',1),
('enquiry_engine','Public enquiries','Visitors can send a need through /enquire; partners see it anonymised and pick it.',1,'global',1),
('enquiry_auto_offer','Offer new enquiries automatically','New enquiries are offered to the best eligible partners straight away.',1,'global',1),
('doc_cases','Document cases','Filings become tracked cases with checklists and a client tracker.',1,'global',1),
('doc_client_uploads','Clients upload to cases','Clients can upload checklist papers from their Engine tracker.',1,'global',1);

INSERT IGNORE INTO sky_jobs (job_key, label, description, every_minutes, enabled, is_system) VALUES
('leads.sweep','Lead desk sweep','Pulls new contact forms, call-backs, guest chats and ad enquiries into Leads; flags late first responses; reminds owners of follow-ups.',15,1,1),
('docs.sweep','Document reminders','Sends due, expiry and renewal reminders on document cases; expires old enquiries and offers.',60,1,1);
