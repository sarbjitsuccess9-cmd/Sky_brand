-- Notification topics, channel switches and defaults (INSERT IGNORE — live-safe, never overwrites what staff changed).
-- Wording of each message lives in src/features/notifications/templates.ts (English defaults); rows in sky_notification_templates override it.

INSERT IGNORE INTO sky_notification_topics (topic, label, description, sort_order, locked, def_push, def_email, def_whatsapp, def_sms) VALUES
('account',    'Account & security',        'Sign-ins, password and verification — always on.',                         1, 1, 1, 1, 0, 0),
('orders',     'Orders & delivery',         'Order placed, packed, shipped, delivered, cancelled or returned.',          2, 0, 1, 1, 0, 0),
('payments',   'Payments & receipts',       'Payment received, failed or refunded.',                                    3, 0, 1, 1, 0, 0),
('messages',   'Business chat',             'New messages in your recorded conversations with buyers and sellers.',     4, 0, 1, 0, 0, 0),
('support',    'Support & help desk',       'Replies from the Sky team to your chats, callbacks and requests.',         5, 0, 1, 0, 0, 0),
('leads',      'Enquiries & leads',         'New enquiries, quotes and buyer requests.',                                 6, 0, 1, 0, 0, 0),
('plans',      'Plan & billing',            'Plan renewal reminders and billing updates.',                               7, 0, 1, 1, 0, 0),
('documents',  'Documents & verification',  'Registrations, KYC and compliance document updates.',                       8, 0, 1, 1, 0, 0),
('reviews',    'Reviews & ratings',         'New reviews and replies.',                                                  9, 0, 1, 0, 0, 0),
('stock',      'Stock alerts',              'Low stock and out-of-stock warnings.',                                     10, 0, 1, 0, 0, 0),
('learning',   'Courses & certificates',    'Certificates, new lessons and course updates.',                            11, 0, 1, 0, 0, 0),
('webinars',   'Webinars & events',         'Reminders for the events you registered for.',                             12, 0, 1, 0, 0, 0),
('funding',    'Funding & loans',           'Loan application status and lender messages.',                             13, 0, 1, 1, 0, 0),
('influencers','Creators & campaigns',      'Creator approvals, campaign invites and payouts.',                         14, 0, 1, 0, 0, 0),
('network',    'Network & earnings',        'Team joins, payouts and rank changes.',                                    15, 0, 1, 0, 0, 0),
('offers',     'Offers & news',             'Sales, new features and announcements from Sky Brand.',                    16, 0, 1, 0, 0, 0),
('general',    'Other updates',             'Anything that does not fit elsewhere.',                                    17, 0, 1, 0, 0, 0);

INSERT IGNORE INTO sky_notification_settings (skey, svalue) VALUES
('master_enabled',        '1'),
('channel_push',          '1'),
('channel_email',         '1'),
('channel_whatsapp',      '0'),
('channel_sms',           '0'),
('quiet_default_start',   ''),
('quiet_default_end',     ''),
('retention_days',        '180'),
('digest_hour_ist',       '8'),
('whatsapp_provider',     ''),
('sms_provider',          '');
