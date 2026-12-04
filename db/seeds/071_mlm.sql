-- MLM settings (re-runnable). Edit in Admin → Settings.
INSERT IGNORE INTO settings (`key`, `value`) VALUES
  ('mlm_min_withdrawal', '500'),          -- smallest payout request, ₹
  ('mlm_require_kyc', '1'),               -- 1 = payouts need is_kyc_verified on m_vendor_list
  ('mlm_support_phone', '+91 11 4000 0000'),
  ('mlm_support_hours', 'Mon–Sat, 9 AM – 8 PM');
