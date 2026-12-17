#!/usr/bin/env bash
# FIRST deploy of an EMPTY database only: loads the original PHP-system dump (db/original/mvogms_db.sql, from the repo) and then
# applies all migrations. Skip this when you restore a real backup with restore.sh.
#   deploy/scripts/first-db.sh [path/to/mvogms_db.sql]
set -euo pipefail
cd "$(dirname "$0")/.."
DUMP="${1:-../db/original/mvogms_db.sql}"
[ -f "$DUMP" ] || { echo "Dump not found: $DUMP"; exit 1; }
docker compose up -d db
docker compose exec -T db sh -c 'until healthcheck.sh --connect --innodb_initialized; do sleep 2; done'
N=$(docker compose exec -T db sh -c 'exec mariadb -uroot -p"$MARIADB_ROOT_PASSWORD" -N -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = \"$MARIADB_DATABASE\""' | tr -d '\r')
if [ "${N:-0}" != "0" ]; then echo "Database already has $N tables - not importing. (Use restore.sh to replace it.)"; else
  echo "importing $DUMP"
  { echo "SET FOREIGN_KEY_CHECKS=0;"; cat "$DUMP"; echo "SET FOREIGN_KEY_CHECKS=1;"; } \
    | docker compose exec -T db sh -c 'exec mariadb -uroot -p"$MARIADB_ROOT_PASSWORD" --default-character-set=utf8mb4 "$MARIADB_DATABASE"'
fi
docker compose run --rm app node scripts/db-migrate.mjs
