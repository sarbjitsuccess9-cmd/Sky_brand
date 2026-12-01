#!/usr/bin/env bash
# DEV ONLY: drops the local database, re-imports the original dump, then applies all migrations + seeds.
#   bash scripts/db-reset.sh path/to/mvogms_db.sql
set -euo pipefail
DUMP="${1:-db/original/mvogms_db.sql}"
if [ -f .env.local ]; then set -a; . ./.env.local; set +a; fi
: "${DB_NAME:=skybrand}" "${DB_USER:=root}" "${DB_PASSWORD:=}" "${DB_HOST:=127.0.0.1}" "${DB_PORT:=3306}"
MYSQL=(mariadb -h"$DB_HOST" -P"$DB_PORT" -u"$DB_USER")
[ -n "$DB_PASSWORD" ] && MYSQL+=(-p"$DB_PASSWORD")
echo "Resetting $DB_NAME from $DUMP"
"${MYSQL[@]}" -e "DROP DATABASE IF EXISTS \`$DB_NAME\`; CREATE DATABASE \`$DB_NAME\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
{ echo "SET FOREIGN_KEY_CHECKS=0;"; cat "$DUMP"; echo "SET FOREIGN_KEY_CHECKS=1;"; } | "${MYSQL[@]}" "$DB_NAME"
SEED_DEMO=1 node --env-file-if-exists=.env.local scripts/db-migrate.mjs   # fresh dev DB: include demo data
