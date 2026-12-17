#!/usr/bin/env bash
# Builds a SCRATCH copy of the database with a realistic amount of data so index / query work can be measured at scale.
#   bash scripts/perf/scale-db.sh [products-multiplier=64] [orders=100000]
# Creates database `skybrand_scale` (dropped first) from `skybrand`, then multiplies products and adds orders + order items,
# product images and reviews. Needs a DB account that can create databases (root over the local socket). Never touches `skybrand`.
# Point the app at it with DB_NAME=skybrand_scale. Drop it afterwards: mysql -uroot -e "DROP DATABASE skybrand_scale".
set -euo pipefail
MULT=${1:-64}
ORDERS=${2:-100000}
SRC=${SRC_DB:-skybrand}
DST=skybrand_scale
MYSQL="mysql -uroot"
$MYSQL -e "DROP DATABASE IF EXISTS $DST; CREATE DATABASE $DST CHARACTER SET utf8mb4"
mysqldump -uroot --single-transaction "$SRC" | $MYSQL "$DST"
$MYSQL -e "GRANT ALL ON $DST.* TO 'sky'@'localhost'; GRANT ALL ON $DST.* TO 'sky'@'127.0.0.1'" || true  # the app account from .env.local
cat > /tmp/skybrand_scale.sql <<SQL
SET FOREIGN_KEY_CHECKS = 0; SET UNIQUE_CHECKS = 0;
-- products: double the live catalogue until ~MULT times bigger (new ids; same sellers/categories)
SET @cols = (SELECT GROUP_CONCAT(CONCAT('\`', column_name, '\`') ORDER BY ordinal_position) FROM information_schema.columns WHERE table_schema = '$DST' AND table_name = 'product_list' AND column_name <> 'id');
SQL
python3 - <<PY >> /tmp/skybrand_scale.sql
import math
n = int(math.log2(max(2, $MULT)))
for _ in range(n):
    print("SET @q = CONCAT('INSERT INTO product_list (', @cols, ') SELECT ', @cols, ' FROM product_list WHERE status = 1 AND delete_flag = 0 ORDER BY id LIMIT 20000'); PREPARE s FROM @q; EXECUTE s; DEALLOCATE PREPARE s;")
PY
cat >> /tmp/skybrand_scale.sql <<SQL
-- galleries + reviews for every product that has none (VARCHAR product_id, as in the legacy schema)
INSERT INTO product_image (product_id, image_url, image_order) SELECT CAST(p.id AS CHAR), '/media/placeholder.jpg', 1 FROM product_list p WHERE NOT EXISTS (SELECT 1 FROM product_image i WHERE i.product_id = CAST(p.id AS CHAR));
INSERT INTO product_image (product_id, image_url, image_order) SELECT CAST(p.id AS CHAR), '/media/placeholder.jpg', 2 FROM product_list p WHERE p.id > 9121;
-- orders: copy the demo orders until there are $ORDERS, each with 1-4 items on random live products
DROP TEMPORARY TABLE IF EXISTS seq;
CREATE TEMPORARY TABLE seq (n INT PRIMARY KEY);
INSERT INTO seq SELECT a.n + b.n*1000 + 1 FROM (SELECT seq-1 AS n FROM (SELECT @r:=@r+1 AS seq FROM information_schema.columns c1, information_schema.columns c2, (SELECT @r:=0) r LIMIT 1000) x) a, (SELECT seq-1 AS n FROM (SELECT @r2:=@r2+1 AS seq FROM information_schema.columns c1, information_schema.columns c2, (SELECT @r2:=0) r LIMIT 1000) y) b LIMIT $ORDERS;
SET @maxo = (SELECT COALESCE(MAX(id), 0) FROM order_list);
SET @ocols = (SELECT GROUP_CONCAT(CONCAT('\`', column_name, '\`') ORDER BY ordinal_position) FROM information_schema.columns WHERE table_schema = '$DST' AND table_name = 'order_list' AND column_name NOT IN ('id', 'code'));
SET @tpl = (SELECT COUNT(*) FROM order_list);
SET @q = CONCAT('INSERT INTO order_list (code, ', @ocols, ') SELECT CONCAT(\'SC\', s.n), ', REPLACE(REPLACE(@ocols, '\`date_created\`', 'NOW() - INTERVAL (s.n MOD 400) DAY'), '\`client_id\`', 'IF(s.n MOD 40 = 0, o.client_id, 100000 + (s.n MOD 20000))'), ' FROM seq s JOIN (SELECT o.*, ROW_NUMBER() OVER (ORDER BY o.id) AS rn FROM order_list o) o ON o.rn = 1 + (s.n MOD @tpl)');
PREPARE s FROM @q; EXECUTE s; DEALLOCATE PREPARE s;
CREATE TEMPORARY TABLE pl (rn INT PRIMARY KEY AUTO_INCREMENT, id INT);
INSERT INTO pl (id) SELECT id FROM product_list WHERE status = 1 AND delete_flag = 0 ORDER BY id;
SET @np = (SELECT COUNT(*) FROM pl);
INSERT INTO order_items (order_id, product_id, product_name, product_price, subtotal, product_data, quantity, price, total, date_created)
  SELECT o.id, pl.id, 'Scale item', '499', '499', '', 1 + (o.id MOD 3), 499, 499 * (1 + (o.id MOD 3)), o.date_created
  FROM order_list o JOIN seq k ON k.n <= 1 + (o.id MOD 4) JOIN pl ON pl.rn = 1 + ((o.id * 7 + k.n * 13) MOD @np) WHERE o.id > @maxo;
INSERT INTO product_reviews (product_id, user_id, name, rating, title, review, status, verified_purchase, created_at)
  SELECT p.id, 1, 'Scale', 3 + (p.id MOD 3), 'ok', 'ok', 1, 1, NOW() - INTERVAL (p.id MOD 200) DAY FROM product_list p WHERE p.id MOD 2 = 0;
SET FOREIGN_KEY_CHECKS = 1; SET UNIQUE_CHECKS = 1;
ANALYZE TABLE product_list, order_list, order_items, product_image, product_reviews;
SELECT (SELECT COUNT(*) FROM product_list) AS products, (SELECT COUNT(*) FROM order_list) AS orders, (SELECT COUNT(*) FROM order_items) AS items, (SELECT COUNT(*) FROM product_image) AS images, (SELECT COUNT(*) FROM product_reviews) AS reviews;
SQL
$MYSQL "$DST" < /tmp/skybrand_scale.sql
