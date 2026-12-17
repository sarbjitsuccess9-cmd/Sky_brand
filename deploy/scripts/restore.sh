#!/usr/bin/env bash
# Restore a backup made by backup.sh (also how you move to a new server).
#   deploy/scripts/restore.sh /var/backups/skybrand/db-20261217-023000.sql.gz [/var/backups/skybrand/storage-20261217-023000.tar.gz]
# DESTRUCTIVE: replaces the database (and the stored files when a storage archive is given). Asks before it does anything.
set -euo pipefail
cd "$(dirname "$0")/.."
DB_FILE="${1:?usage: restore.sh <db-*.sql.gz> [storage-*.tar.gz]}"
STORAGE_FILE="${2:-}"
STORAGE_VOLUME="${STORAGE_VOLUME:-skybrand_storage}"
[ -f "$DB_FILE" ] || { echo "No such file: $DB_FILE"; exit 1; }
[ -z "$STORAGE_FILE" ] || [ -f "$STORAGE_FILE" ] || { echo "No such file: $STORAGE_FILE"; exit 1; }

echo "This REPLACES the live database${STORAGE_FILE:+ and stored files} with:"
echo "  $DB_FILE"; [ -z "$STORAGE_FILE" ] || echo "  $STORAGE_FILE"
if [ "${ASSUME_YES:-}" != "1" ]; then read -r -p "Type YES to continue: " ok; [ "$ok" = "YES" ] || { echo "Cancelled."; exit 1; }; fi

echo "stopping the app copies (database stays up)"
docker compose stop app cron >/dev/null 2>&1 || true
docker compose up -d db
docker compose exec -T db sh -c 'until healthcheck.sh --connect --innodb_initialized; do sleep 2; done'

echo "restoring the database"
docker compose exec -T db sh -c 'exec mariadb -uroot -p"$MARIADB_ROOT_PASSWORD" -e "DROP DATABASE IF EXISTS \`$MARIADB_DATABASE\`; CREATE DATABASE \`$MARIADB_DATABASE\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"'
{ echo "SET FOREIGN_KEY_CHECKS=0;"; gzip -dc "$DB_FILE"; echo "SET FOREIGN_KEY_CHECKS=1;"; } \
  | docker compose exec -T db sh -c 'exec mariadb -uroot -p"$MARIADB_ROOT_PASSWORD" --default-character-set=utf8mb4 "$MARIADB_DATABASE"'

if [ -n "$STORAGE_FILE" ]; then
  echo "restoring stored files"
  docker volume create "$STORAGE_VOLUME" >/dev/null
  docker run --rm -v "$STORAGE_VOLUME":/data -v "$(cd "$(dirname "$STORAGE_FILE")" && pwd)":/in:ro alpine \
    sh -c "rm -rf /data/* /data/.[!.]* 2>/dev/null; tar xzf /in/$(basename "$STORAGE_FILE") -C /data && chown -R 1000:1000 /data"
fi

echo "bringing the site back (applies any newer migrations first)"
docker compose run --rm app node scripts/db-migrate.mjs
docker compose up -d
echo "done."
