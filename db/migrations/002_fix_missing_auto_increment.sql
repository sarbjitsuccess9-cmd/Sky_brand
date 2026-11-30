-- These tables have a primary key but no AUTO_INCREMENT in the original dump, so inserts without an explicit id fail.
ALTER TABLE order_items MODIFY id INT(30) NOT NULL AUTO_INCREMENT;
ALTER TABLE order_tracking MODIFY id INT(30) NOT NULL AUTO_INCREMENT;
ALTER TABLE highl_produ MODIFY id INT(30) NOT NULL AUTO_INCREMENT;
