-- Sky Brand warehouses + Sky's own automation services (re-runnable; new tables only).

INSERT IGNORE INTO sky_stores
  (slug, name, kind, address_line, area, city, state, pincode, lat, lng, services, hours, capacity_sqft, rate_per_sqft, image, sort_order)
VALUES
  ('kewal-park-delhi', 'Sky Brand Warehouse — Kewal Park', 'warehouse', 'Kewal Park, Azadpur', 'Kewal Park', 'New Delhi', 'Delhi', '110033',
   28.7160000, 77.1760000,
   '["Storage (racked & floor)","Pick, pack & dispatch","Inventory counts & reports","Inward quality check","Courier pickup daily","Returns processing"]',
   'Mon–Sat, 9:30 AM – 7:00 PM', 6000, 28.00, '/media/business/biz-import-export.jpg', 10);

-- Contact people: the owner hasn't shared names/numbers yet — replace these placeholders in the database.
INSERT IGNORE INTO sky_store_contacts (store_id, name, role, phone, email, is_primary, sort_order)
SELECT id, 'Warehouse Manager (to be updated)', 'Warehouse manager', NULL, 'warehouse.kewalpark@skybrand.in', 1, 10 FROM sky_stores WHERE slug = 'kewal-park-delhi';
INSERT IGNORE INTO sky_store_contacts (store_id, name, role, phone, email, is_primary, sort_order)
SELECT id, 'Inventory & Dispatch Lead (to be updated)', 'Inventory & dispatch', NULL, 'dispatch.kewalpark@skybrand.in', 0, 20 FROM sky_stores WHERE slug = 'kewal-park-delhi';

INSERT IGNORE INTO sky_automation_services (slug, provider_type, name, category, description, price, unit, payment_timing, turnaround, sort_order) VALUES
  ('sky-auto-reorder', 'sky', 'Auto-reorder from your suppliers', 'inventory', 'We watch your stock and place purchase orders with your connected suppliers the moment a product hits its reorder point.', 999, 'per month', 'after', 'Live in 2 days', 10),
  ('sky-inventory-sync', 'sky', 'Inventory sync across channels', 'inventory', 'One stock count for your storefront, the Sky marketplace and Amazon / Flipkart / Meesho — no overselling.', 1499, 'per month', 'after', 'Live in 3 days', 20),
  ('sky-order-routing', 'sky', 'Order routing to the nearest warehouse', 'logistics', 'Every order goes to the warehouse or supplier closest to the buyer, with courier booked automatically.', 1299, 'per month', 'after', 'Live in 3 days', 30),
  ('sky-courier-booking', 'sky', 'Courier booking & tracking updates', 'logistics', 'Labels, pickups and tracking links created for every order, with SMS/WhatsApp updates to your buyer.', 799, 'per month', 'after', 'Live in 1 day', 40),
  ('sky-whatsapp-updates', 'sky', 'WhatsApp order updates', 'customer', 'Order confirmed, shipped, delivered — your buyers hear from you on WhatsApp without you typing a word.', 699, 'per month', 'after', 'Live in 2 days', 50),
  ('sky-gst-invoicing', 'sky', 'GST invoicing on autopilot', 'finance', 'GST-ready invoices for every order and a monthly summary for your CA.', 599, 'per month', 'after', 'Live in 1 day', 60),
  ('sky-tally-sync', 'sky', 'Tally / accounting sync', 'finance', 'Sales, purchases and payments posted to Tally or Zoho Books every night.', 1999, 'one-time setup', 'before', '5 working days', 70),
  ('sky-listing-sync', 'sky', 'Marketplace listing sync', 'channels', 'List once on Sky and we publish and update the same catalogue on your marketplace accounts.', 1499, 'per month', 'after', 'Live in 5 days', 80),
  ('sky-crm-followups', 'sky', 'Lead & CRM follow-ups', 'sales', 'Every enquiry gets a reply in minutes and a follow-up schedule until it becomes an order.', 999, 'per month', 'after', 'Live in 2 days', 90),
  ('sky-review-requests', 'sky', 'Review requests after delivery', 'customer', 'Happy buyers are asked for a review two days after delivery — more stars, more sales.', 399, 'per month', 'after', 'Live in 1 day', 100),
  ('sky-production-planning', 'sky', 'Production planning for manufacturers', 'manufacturing', 'Raw-material requirement from your order book, batch planning and supplier POs in one weekly plan.', 4999, 'one-time setup', 'before', '7 working days', 110),
  ('sky-supply-chain-design', 'sky', 'Supply chain design session', 'consulting', 'A Sky specialist maps your suppliers, stock points and channels and builds your first pipeline with you.', 2499, 'per session', 'before', 'Within 48 hours', 120);
