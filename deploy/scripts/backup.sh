#!/usr/bin/env bash
# Nightly backup: database dump + everything the app stored on disk (uploads and private files). Keeps 14 days.
#   deploy/scripts/backup.sh                       # run from anywhere
#   BACKUP_DIR=/mnt/backup KEEP_DAYS=30 deploy/scripts/backup.sh
# Cron (02:30 every night):  30 2 * * * /srv/sky/deploy/scripts/backup.sh >> /var/log/skybrand-backup.log 2>&1
set -euo pipefail
cd "$(dirname "$0")/.."                       # deploy/
BACKUP_DIR="${BACKUP_DIR:-/var/backups/skybrand}"
KEEP_DAYS="${KEEP_DAYS:-14}"
STORAGE_VOLUME="${STORAGE_VOLUME:-skybrand_storage}"
STAMP="$(date +%Y%m%d-%H%M%S)"
mkdir -p "$BACKUP_DIR"

echo "[$(date -Is)] database dump"
# --single-transaction = consistent snapshot without locking the shop. Credentials are read inside the container.
docker compose exec -T db sh -c 'exec mariadb-dump -uroot -p"$MARIADB_ROOT_PASSWORD" --single-transaction --quick --routines --triggers --events --default-character-set=utf8mb4 "$MARIADB_DATABASE"' \
  | gzip -9 > "$BACKUP_DIR/db-$STAMP.sql.gz.tmp"
gzip -t "$BACKUP_DIR/db-$STAMP.sql.gz.tmp"
mv "$BACKUP_DIR/db-$STAMP.sql.gz.tmp" "$BACKUP_DIR/db-$STAMP.sql.gz"

echo "[$(date -Is)] storage (uploads + private files)"
docker run --rm -v "$STORAGE_VOLUME":/data:ro -v "$BACKUP_DIR":/out alpine \
  tar czf "/out/storage-$STAMP.tar.gz" -C /data .

echo "[$(date -Is)] removing backups older than $KEEP_DAYS days"
find "$BACKUP_DIR" -maxdepth 1 \( -name 'db-*.sql.gz' -o -name 'storage-*.tar.gz' \) -mtime +"$KEEP_DAYS" -print -delete

# Optional off-site copy: BACKUP_RCLONE_REMOTE=r2:skybrand-backups  (needs rclone configured on the host)
if [ -n "${BACKUP_RCLONE_REMOTE:-}" ] && command -v rclone >/dev/null; then
  rclone copy "$BACKUP_DIR" "$BACKUP_RCLONE_REMOTE" --include "*-$STAMP.*" && echo "copied off-site"
fi
echo "[$(date -Is)] done: db-$STAMP.sql.gz  storage-$STAMP.tar.gz"
