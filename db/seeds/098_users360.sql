-- Tracking switches + a few more canned replies for the support desk. Live-safe: only inserts what is missing.
INSERT INTO settings (`key`, `value`) SELECT 'track_enabled', '1' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM settings WHERE `key` = 'track_enabled');
INSERT INTO settings (`key`, `value`) SELECT 'track_retention_days', '180' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM settings WHERE `key` = 'track_retention_days');

INSERT INTO sky_chat_canned (title, body, sort_order, is_active)
SELECT t.title, t.body, t.sort_order, 1 FROM (
  SELECT 'Order status' AS title, 'I have your order open. Let me check where it is and I will update you in a minute.' AS body, 110 AS sort_order
  UNION ALL SELECT 'Refund started', 'I have started the refund for you. It reaches your original payment method in 5 to 7 working days.', 120
  UNION ALL SELECT 'Plan change', 'Your plan is updated. Please sign out and in once so everything shows on your Business Engine.', 130
  UNION ALL SELECT 'Password help', 'I have sent a password reset link to your registered e-mail. It works for one hour.', 140
  UNION ALL SELECT 'Anything else?', 'Is there anything else I can help you with today?', 150
) t WHERE NOT EXISTS (SELECT 1 FROM sky_chat_canned c WHERE c.title = t.title COLLATE utf8mb4_unicode_ci);
