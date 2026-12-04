-- Funding & loans reference content (re-runnable; INSERT IGNORE never overwrites edits made in Admin → Lender desk).
-- Amounts and rates are INDICATIVE only — the final offer comes from the lender after review.
INSERT IGNORE INTO sky_loan_products (slug, title, blurb, min_amount, max_amount, min_tenure, max_tenure, indicative_rate, badge, sort_order) VALUES
  ('working-capital',   'Working capital loan', 'Cover day-to-day costs — salaries, rent, supplier payments — while customer payments catch up.', 50000, 2500000, 6, 24, 'from about 15% a year', 'Most popular', 10),
  ('inventory-finance', 'Inventory finance',    'Stock up before a festive season or a big order. Repay as the stock sells.',                         100000, 5000000, 3, 18, 'from about 16% a year', NULL, 20),
  ('msme-term-loan',    'MSME term loan',       'A longer loan for machinery, a bigger space or a new line of business. Fixed monthly instalments.',  300000, 10000000, 12, 60, 'from about 12% a year', 'Lowest rate', 30);

INSERT IGNORE INTO sky_lenders (name, contact_name, phone, email, notes) VALUES
  ('Sky Partner Lending Desk', 'Lender relations', NULL, 'lending@skybrand.in', 'Default lender partner. Replace or add partners in Admin → Lender desk → Lender partners.');
