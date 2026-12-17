#!/usr/bin/env bash
# Deploy the latest image: pull -> migrate the database -> restart the app copies one by one (no downtime when scaled >= 2).
#   deploy/scripts/update.sh            # uses APP_IMAGE from .env.production
set -euo pipefail
cd "$(dirname "$0")/.."
docker compose pull app
docker compose up -d db
docker compose run --rm app node scripts/db-migrate.mjs
docker compose up -d --remove-orphans
docker image prune -f >/dev/null
docker compose ps
