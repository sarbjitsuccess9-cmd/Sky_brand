-- Chat bot texts + canned replies (re-runnable; edit rows in Admin → Support → Bot messages).
INSERT IGNORE INTO sky_chat_bot_messages (msg_key, body, chips, sort_order) VALUES
 ('greeting',      'Hi! 👋 You''ve reached Sky Brand support.', NULL, 10),
 ('ask_topic',     'What do you need help with? Tap one — or just type your question.',
   '[{"label":"Plans & billing","topic":"billing"},{"label":"Connect my store","topic":"platform:general"},{"label":"Leads & ads","topic":"leadgen"},{"label":"MLM network","topic":"mlm"},{"label":"Warehousing","topic":"warehouse"},{"label":"Something else","topic":"general"}]', 20),
 ('connecting',    'Connecting you to a team member…', NULL, 30),
 ('assigned',      '{{name}} from our team has joined the chat.', NULL, 40),
 ('assigned_busy', '{{name}} has joined — they''re helping a few people right now, so replies may take a minute.', NULL, 45),
 ('queue',         'You''re #{{n}} in the queue — about {{eta}}. Keep typing; we''ll see everything you write.', NULL, 50),
 ('outside_hours', 'We''re outside our chat hours ({{hours}}). Leave your message — we''ll pick it up first thing.', NULL, 60),
 ('nobody_online', 'Everyone on the team is away right now. We''ve saved your message and will call you back — you can keep this chat open too.', NULL, 70);
INSERT IGNORE INTO sky_chat_canned (title, body, sort_order) VALUES
 ('Hello',            'Hi! Thanks for reaching out to Sky Brand — how can I help you today?', 10),
 ('Checking',         'Give me a minute while I check this for you.', 20),
 ('Need your number', 'Could you share the phone number linked to your account so I can look it up?', 30),
 ('Call you',         'It will be quicker on a call — what time works for you today?', 40),
 ('Payment received', 'Thanks — your payment is received and your plan is being activated. You''ll see it in a few minutes.', 50),
 ('Anything else',    'Is there anything else I can help you with?', 60),
 ('Goodbye',          'Thanks for chatting with Sky Brand! If you need anything else, write here any time.', 70);
