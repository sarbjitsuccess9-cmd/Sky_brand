# Deploying Sky Brand

One small server runs everything: the app (Next.js), MariaDB, Caddy (automatic HTTPS) and a tiny cron container.
The same files work on a Hostinger KVM 2 (2 vCPU / 8 GB), a Hetzner CX/CPX, or any Ubuntu VPS, and moving between them is a backup + restore.

```
deploy/
  Dockerfile              multi-stage image (build -> small non-root runtime)
  docker-compose.yml      app + MariaDB + Caddy + cron
  Caddyfile               HTTPS, zstd/gzip, security headers, load balancing over every app copy
  .env.production.example every setting in one file
  scripts/                backup.sh  restore.sh  update.sh  first-db.sh
.github/workflows/deploy.yml   builds the image on every push to main, pushes it to GHCR, optionally deploys over SSH
```

## What fits on which server

| Server | App copies | Roughly handles |
|---|---|---|
| 2 vCPU / 8 GB (Hostinger KVM 2, Hetzner CPX21) | 2 copies of ~350 MB + MariaDB (1 GB buffer pool) | thousands of people browsing at the same time, a few hundred actively clicking per second. Most pages are cached/static. |
| 4 vCPU / 16 GB (Hetzner CPX31, KVM 4) | 3 to 4 copies | tens of thousands of visitors with Cloudflare caching in front |

Put Cloudflare in front (step 7) for 25k+ simultaneous visitors: it serves images, scripts and cached pages so the server only does the real work.
Add copies any time with `docker compose up -d --scale app=3`.

## 1. First deploy on a fresh Ubuntu 22.04 / 24.04 VPS

```bash
# 1. as root on the new server
apt update && apt -y upgrade
adduser --disabled-password --gecos "" deploy && usermod -aG sudo deploy         # then add your SSH key to /home/deploy/.ssh/authorized_keys
ufw allow OpenSSH && ufw allow 80,443/tcp && ufw allow 443/udp && ufw --force enable
fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile && echo '/swapfile none swap sw 0 0' >> /etc/fstab   # safety net for the image build

# 2. Docker (official script)
curl -fsSL https://get.docker.com | sh
usermod -aG docker deploy

# 3. as the deploy user: get the code
su - deploy
sudo mkdir -p /srv/sky && sudo chown deploy /srv/sky
git clone https://github.com/<you>/Sky_brand.git /srv/sky && cd /srv/sky/deploy

# 4. settings
cp .env.production.example .env.production
ln -s .env.production .env                       # one file for compose and the containers
sed -i "s/^SESSION_SECRET=.*/SESSION_SECRET=$(openssl rand -hex 32)/; s/^AUTOMATION_SECRET=.*/AUTOMATION_SECRET=$(openssl rand -hex 32)/; s/^SEO_CRON_SECRET=.*/SEO_CRON_SECRET=$(openssl rand -hex 32)/" .env.production
nano .env.production                              # DOMAIN, ACME_EMAIL, APP_URL, the two database passwords (both blocks), SMTP, Razorpay...

# 5. point your domain's A record to the server IP (DNS only / grey cloud for now), then start it
docker compose build app                          # or: docker compose pull app   (once GitHub Actions has pushed the image)
docker compose up -d db
./scripts/first-db.sh                             # EMPTY database only: loads db/original/mvogms_db.sql, then runs migrations
docker compose up -d                              # app + caddy + cron
docker compose ps
curl -s https://YOUR-DOMAIN/api/health            # {"ok":true,"db":true,...}
```

Already have a live database? Skip `first-db.sh`: restore your dump instead (`./scripts/restore.sh my-dump.sql.gz`, see "Moving hosts"), which also runs the migrations.

### Running the migrations
Every release may add numbered files in `db/migrations`. Apply them inside the container (safe to re-run, each file runs once):
```bash
docker compose run --rm app node scripts/db-migrate.mjs            # apply anything new
docker compose run --rm app node scripts/db-migrate.mjs --status   # list applied / pending
```
`./scripts/update.sh` does this for you on every deploy. Demo seeds never load unless `SEED_DEMO=1`.

Staff sign in at `/admin/login` with the accounts already in the database.

## 2. Updating (every release)

* **With GitHub Actions** (`.github/workflows/deploy.yml`): push to `main`. It builds the image, pushes `ghcr.io/<owner>/<repo>:latest`, and, if you added the `DEPLOY_*` secrets, SSHes in and runs `update.sh` for you.
* **By hand**: `cd /srv/sky && git pull && deploy/scripts/update.sh`

Private package? On the server once: `echo $GHCR_TOKEN | docker login ghcr.io -u <github-user> --password-stdin` (token with `read:packages`).
With two or more app copies running, `docker compose up -d` replaces them one at a time, so visitors see no downtime.

## 3. Several copies on one server (or several servers)

Everything that was "per process" is already safe to multiply:

| Thing | How it works with many copies |
|---|---|
| Sign-in sessions | Signed cookies (JWT). Nothing is stored in the process. **Every copy must have the same `SESSION_SECRET`.** |
| Rate limits (login, forms, OTP...) | `RATE_LIMIT_STORE=db` (default in compose) keeps counters in the database table `sky_rate_limits` so all copies share one limit. High-frequency counters (page tracking, ad impressions, polling) stay per copy on purpose. |
| Scheduled jobs | `/api/automation/run` takes a per-job row lock; the notification sweep, market refresh and daily SEO job take a MariaDB `GET_LOCK`. Two copies (or two crons) can never run the same job at once. |
| Uploads and private files | One folder, `STORAGE_DIR` (`/data/storage`), mounted as a Docker volume. On several *servers* point it at shared storage (NFS / a mounted bucket) or keep to one server for the app. |
| Small in-memory caches | Short-lived (5 s to 5 min) and size-capped; a stale entry is harmless. |

```bash
docker compose up -d --scale app=3     # Caddy re-reads DNS every 5 seconds and balances over all three
```
Keep `app copies x 10 database connections` below `DB_MAX_CONNECTIONS` (300 by default).

## 4. Backups

```bash
chmod +x scripts/*.sh
BACKUP_DIR=/var/backups/skybrand ./scripts/backup.sh       # db-<time>.sql.gz + storage-<time>.tar.gz, keeps 14 days
sudo crontab -u deploy -e
#   30 2 * * * /srv/sky/deploy/scripts/backup.sh >> /var/log/skybrand-backup.log 2>&1
```
Copy the backup folder off the server too (`BACKUP_RCLONE_REMOTE=r2:skybrand-backups` uses rclone if installed; a Hostinger/Hetzner snapshot is a good extra). Restore: `./scripts/restore.sh db-....sql.gz storage-....tar.gz`.
A restore you have never tested is not a backup: try it once on a spare server.

## 5. Moving to another host (Hostinger <-> Hetzner <-> anything)

1. New server: do step 1 up to "settings". Copy the **same `.env.production`** (same `SESSION_SECRET`, so people stay signed in).
2. Old server: `./scripts/backup.sh`, then copy the two newest files to the new server (`scp /var/backups/skybrand/*-<stamp>* deploy@NEW:/tmp/`).
3. New server: `./scripts/restore.sh /tmp/db-<stamp>.sql.gz /tmp/storage-<stamp>.tar.gz` then `docker compose up -d`.
4. Test with your hosts file or `curl --resolve YOUR-DOMAIN:443:NEW-IP https://YOUR-DOMAIN/api/health`.
5. Lower DNS TTL a day before; at the switch, put the old site in read-only if you can (or accept a few minutes of overlap), run one more backup/restore for the delta, then change the A record (or the Cloudflare record) to the new IP.
6. Keep the old server for a week, then delete it.

## 6. Cron jobs

With the compose file the `cron` container already does these, from inside the network (nothing to install):

| Every | Calls | Why |
|---|---|---|
| minute | `POST /api/automation/run` | scheduler: reminders, notification sweep, SLA checks, retention, plan expiry |
| hour | `POST /api/market/refresh` | Sky market chart |
| day 06:15 | `POST /api/seo/run` (only if `SEO_CRON_SECRET` is set) | sitemap / llms / SEO health |

Prefer the host's own crontab (or running the app without compose)? Use:
```cron
* * * * *  curl -fsS -m 120 -X POST -H "x-automation-secret: $AUTOMATION_SECRET" https://YOUR-DOMAIN/api/automation/run >/dev/null
7 * * * *  curl -fsS -m 300 -X POST -H "x-automation-secret: $AUTOMATION_SECRET" https://YOUR-DOMAIN/api/market/refresh >/dev/null
15 6 * * * curl -fsS -m 300 -X POST -H "Authorization: Bearer $SEO_CRON_SECRET" https://YOUR-DOMAIN/api/seo/run >/dev/null
30 2 * * * /srv/sky/deploy/scripts/backup.sh >> /var/log/skybrand-backup.log 2>&1
# optional, daily: recurring invoices
10 3 * * * cd /srv/sky/deploy && docker compose exec -T app node scripts/invoicing-recurring.mjs
```
(Define `AUTOMATION_SECRET` / `SEO_CRON_SECRET` at the top of the crontab, or paste the values in.) Run them on **one** machine only; if two run anyway, the locks make it harmless.

## 7. Cloudflare (recommended, free plan is enough)

1. Add the site to Cloudflare and move the domain's nameservers there.
2. **DNS**: `A  @  -> server IP` and `CNAME www -> @`, proxy status **Proxied (orange cloud)**.
   First time only: leave it **DNS only (grey cloud)** until `https://YOUR-DOMAIN` loads with a valid certificate, then switch to orange. (Caddy needs to reach Let's Encrypt on port 80/443.)
3. **SSL/TLS -> Overview**: mode **Full (strict)**. Turn on **Always Use HTTPS** and **Automatic HTTPS Rewrites**. Minimum TLS 1.2.
4. **Caching -> Cache Rules** (create in this order):
   * *Cache static build files*: URI Path starts with `/_next/static/` -> Eligible for cache, Edge TTL 1 year, Browser TTL respect origin.
   * *Cache media and fonts*: URI Path starts with `/media/` or `/fonts/` or `/brand/` -> Eligible for cache, Edge TTL 7 days.
   * *Never cache app pages that depend on who is signed in*: URI Path starts with `/admin` or `/engine` or `/account` or `/seller` or `/pro` or `/network` or `/api` or `/checkout` or `/cart` -> **Bypass cache**.
   * (Optional, if public pages send `Cache-Control: s-maxage`) *Public pages*: Cookie does not contain `sky_session` and the path is not in the list above -> Eligible for cache, **Respect origin** TTL.
5. **Speed -> Optimization**: Brotli on, HTTP/3 on, Early Hints on. Leave Rocket Loader and Auto Minify **off** (they can break React).
6. **Security**: Bot Fight Mode on; add a rate-limiting rule for `/login` and `/admin/login` if you like (the app already limits sign-in attempts). WAF managed rules on.
7. Optional: restrict the server firewall to Cloudflare's IP ranges on 80/443 so nobody can bypass Cloudflare (`https://www.cloudflare.com/ips/`). The Caddyfile already trusts `CF-Connecting-IP` only from those ranges.
8. Webhooks (Razorpay, etc.) pass through Cloudflare normally; `/api` is never cached.

## 8. Health and monitoring

* `GET /api/health` -> `{"ok":true,"db":true,"dbMs":3,"uptime":1234,"rssMb":240}` (503 when the database is down). `?db=0` skips the database.
* Point UptimeRobot / Better Stack at it; Docker also uses it for the container health check.
* Logs: `docker compose logs -f app`, `docker compose logs -f caddy`. Slow SQL: `docker compose exec db tail -f /var/lib/mysql/*-slow.log`.
* Memory per copy: `docker stats`. Expect 250-400 MB per app copy; the container is capped at `APP_MEM_LIMIT` (1 GB) and restarts itself if it ever exceeds it.

## 9. Checklist of things only you can do

- [ ] DNS A record, Cloudflare account, SSL Full (strict)
- [ ] Fill `.env.production` (domain, secrets, SMTP, Razorpay, Google)
- [ ] GitHub secrets for the SSH deploy (optional) and `docker login ghcr.io` on the server for a private package
- [ ] Off-site copy of `/var/backups/skybrand` and one test restore
- [ ] Razorpay webhook URL -> `https://YOUR-DOMAIN/api/payments/webhook`; Google OAuth redirect `https://YOUR-DOMAIN/api/auth/google/callback`
