-- Engine → Pricing: landed cost per product so the founder sees real margin.
-- (product_list.prfit, a legacy VARCHAR, is also kept in sync with price − cost.)
ALTER TABLE product_list ADD COLUMN cost_price DECIMAL(12,2) NULL AFTER reg_price;
