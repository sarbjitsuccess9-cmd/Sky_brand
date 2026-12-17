# Memory and scale-readiness (P3)

Measured on the 4-core / 16 GB dev box with a production build (`next start`, webpack), MariaDB local, other workstreams building at the
same time (so treat CPU numbers as +/- 10%). Server RSS = resident memory of the one Node process.

## How it was measured
* `sweep.mjs` (kept out of the repo): signs a session cookie for a customer, an entrepreneur and an admin and requests 64 routes
  (22 public, 7 customer, 15 Engine, 18 Admin). Records RSS before the first request and after the 64 routes.
* Then a load phase: the same routes 15 times (915 requests, 8 in flight) and records peak RSS, end RSS and CPU seconds of the process.
* No page returned a 5xx in any run. Real browser sign-ins (customer, entrepreneur, admin) with `RATE_LIMIT_STORE=db` landed on
  `/account`, `/engine`, `/admin`; 15 pages visited, no page errors.

## Results (one app copy)

| | Before (original config) | After (`npm start` defaults) | After (tight: `MAX_OLD_SPACE_MB=512 SEMI_SPACE_MB=8`) | Docker standalone image path |
|---|---|---|---|---|
| Idle, just started | 191-197 MB | **103-112 MB** | 111 MB | 75 MB |
| After 64 routes (one pass) | 328 MB | **244 MB** | 246 MB | 221 MB |
| Peak under load (915 req, 8 concurrent) | 776 MB | **312-355 MB** | 309 MB | 284 MB |
| End of load | 760 MB | 309-349 MB | 303 MB | 281 MB |
| CPU seconds for the load run | 25.9 | 30-33 | 31.6 | n/a |

* "Before" = same code, `preloadEntriesOnStart` on, Node default heap (V8 grows the heap lazily until the machine is full: it reached 750+ MB).
* The default profile (`scripts/start.mjs`: old space 768 MB, young generation 16 MB) is the balance used everywhere: -54% peak memory for about +15% CPU.
  A 512 MB / 8 MB profile saves nothing more in practice; a 1024 MB / 16 MB profile gives CPU back (28.6 s) at the same ~354 MB peak. Tune with env.
* Where the saving comes from (each measured on its own):
  * `experimental.preloadEntriesOnStart: false` in `next.config.ts`: idle 191 -> 112 MB, after-sweep 328 -> 267 MB. Routes load on their first visit (the first visit to a cold route is a few ms slower, once per process).
  * The V8 heap caps (`--max-old-space-size`, `--max-semi-space-size`) set by `scripts/start.mjs`: peak under load 776 -> ~320 MB.
  * `process.execve` in `start.mjs` replaces the launcher with the server (no 40 MB extra process; falls back to a child process elsewhere).
  * Standalone output (Docker): smaller Next runtime and no TypeScript config loader (`next.config.ts` is compiled at build time): another ~30 MB idle.
    Converting `next.config.ts` to `next.config.mjs` would give the same ~30 MB to plain `npm start` (not done: P2 owns that file).
  * Lazy `import()` of `pdf-lib` (PDF designer upload check) and `qrcode` (network share page): both are only loaded when that code path runs.
* Things looked at and left alone: server-side module code is already split per route by Next (heavy modules such as books, funding, staff retention/backups, automation AI, keywords/ads are only loaded by their own routes), pdf-lib/pdfjs stay client-only, `@google/genai` is a build-time dev tool, the AI adapters use `fetch`.
* Caches checked and capped: rate limiter map (20,000 keys, expired sweep every minute, oldest dropped over the cap), session revocation cache (5,000, 5 s), webinar `Intl` formatters (100), staff gate memo (400), expression cache (500). All other module caches hold one snapshot with a TTL (flags, settings, market chart, notification templates/prefs, SEO, ads).

## Scale-readiness changes
| Area | Change |
|---|---|
| Storage | `STORAGE_DIR` (default `./storage`, so nothing moves) is the single root for `storage/private/*` (pros, docmgmt, books, backups, staff KYC) and, unless `UPLOAD_DIR` is set, for `uploads/`. Helpers `storageRoot()` / `privateRoot()` in `src/lib/storage.ts`. |
| Rate limits | `src/lib/rateLimit.ts`: `RateStore` interface; memory store (default, now size-capped) and DB store (`RATE_LIMIT_STORE=db`, table `sky_rate_limits`, migration 116). `allowShared()` is used by every form/auth limit; hot-path counters (`allow()`: tracking, ad impressions, polling, v1 per-request limits) stay per process. Checked with two servers: 5+5 alternating wrong sign-ins -> 8 x 401 then 429 on both. |
| Scheduled jobs | `/api/automation/run` already used a per-job row lock (`sky_jobs.locked_until`). Added `withDbLock()` (`GET_LOCK`) around the notification sweep, the market refresh and the daily SEO job. Checked with two servers hitting `/api/market/refresh` at once: one ran, one answered "already running". |
| Sessions | JWT cookie, no server session table. Only per-process state is a 5 s cache of "force sign-out" rows. All copies need the same `SESSION_SECRET`. |
| Health | `GET /api/health` (DB ping; `?db=0` for process-only). |
| Deploy kit | `deploy/` (Dockerfile, compose, Caddyfile, env example, backup/restore/update scripts, README), `.github/workflows/deploy.yml`, `.dockerignore`. |

## Verification status
* `npx tsc --noEmit` clean; `npm run build` passes (webpack).
* `node scripts/start.mjs` verified (PORT honoured, heap flags applied over a pre-set `NODE_OPTIONS`, execve path and child-process path).
* Standalone output built (`NEXT_OUTPUT=standalone`) and `node server.js` served `/`, `/shop`, `/login`, `/api/health` and static chunks.
* `Caddyfile` validated with `caddy validate` (v2.10.0). `docker-compose.yml` parsed as YAML and the workflow as YAML.
* NOT run here (no Docker daemon in this sandbox): `docker build`, `docker compose up`, the backup/restore scripts end to end. Scripts pass `bash -n`.
