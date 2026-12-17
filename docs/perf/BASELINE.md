# Performance baseline (before any change)

Measured on the commit the work started from (`62d5960`), **production build** (`npm run build` = webpack, then `next start`, `NODE_ENV=production`),
one Node process, MariaDB 10.11 on the same machine, demo data set (68 products, 204 orders). Nothing in the app was changed for these numbers.

## How it was measured (repeatable)

```bash
npm run build                                   # in the folder you want to measure
node --env-file=.env.local scripts/perf/run.mjs --dir . --port 3100 --label before --conc 50,200 --seconds 20 --out docs/perf/results-before.json
node scripts/perf/report.mjs --conc 50 docs/perf/results-before.json     # Markdown tables like the ones below
node --env-file=.env.local scripts/perf/profile-queries.mjs --base http://127.0.0.1:3100   # SQL statements per page (MariaDB slow log to a table; needs a root socket)
```

* `scripts/perf/run.mjs` starts `next start` itself, samples the server's RSS (whole process tree), runs `scripts/perf/bench.mjs` and stops the server.
* The load generator is a dependency-free closed-loop Node client (N workers, keep-alive, no redirects followed). It signs the demo users in by minting the same
  `sky_session` cookie the login form sets (JWT signed with `SESSION_SECRET`), then replays a weighted mix (`scripts/perf/scenarios.mjs`):
  home 20 · shop 14 · product 14 · category 6 · search 6 · blog 4 · future 3 · /you 3 (public ≈ 70 %), customer account, Engine (home / products / orders),
  Seller Hub (home / products), network home, admin dashboard / orders (signed in ≈ 30 %).
* "single user" = the median of 10 sequential requests per page with nothing else running; "under load" = the same page inside the mixed load.
* CPU per request = (server process CPU seconds, from `/proc`) / requests. It is the most trustworthy number here: req/s and latency depend on what else the
  machine is doing, CPU-per-request does not.
* Hardware: 4 vCPU, 16 GB, shared with the load generator, MariaDB, and (during this work) two other agents building/benchmarking in parallel
  (load average 3–10). Absolute req/s are therefore pessimistic and noisy (±20 %); compare before/after only inside the interleaved A/B in `RESULTS.md`.
  Raw runs: `docs/perf/ab-before-*.json`.

## Mixed load, 50 concurrent users (median of 3 runs of 20 s)

| metric | value |
|---|---|
| requests / second | 25.6 |
| latency p50 (ms) | 2149.2 |
| latency p95 (ms) | 3715.6 |
| latency p99 (ms) | 4281.3 |
| errors (5xx / connection) | 0 |
| server CPU per request (ms) | 40.19 |
| MariaDB CPU per request (ms) | 11.55 |
| server RSS idle (MB) | 199 |
| server RSS peak under load (MB) | 744 |

| page | HTML bytes | single-user p50 (ms) | p50 under load (ms) | p95 under load (ms) |
|---|---|---|---|---|
| home | 696555 | 101 | 2432.7 | 2952.4 |
| shop list | 297101 | 42.1 | 1407.2 | 1822.1 |
| shop category | 471394 | 58.7 | 2976.3 | 3591.6 |
| product page | 275038 | 57.6 | 2977.3 | 3562.8 |
| search | 148790 | 32.9 | 1397.9 | 1708.4 |
| blog | 137660 | 23.9 | 785.3 | 893.9 |
| future | 229389 | 28.8 | 814.5 | 999.5 |
| you (landing) | 394206 | 37.4 | 1517.5 | 1875.5 |
| account (customer) | 177496 | 34.3 | 1077.2 | 1254.3 |
| account wishlist | 89541 | 15.5 | 1094.8 | 1207.8 |
| engine home | 172698 | 36.3 | 3583.5 | 4280.4 |
| engine products | 99178 | 20 | 3480.4 | 4470.9 |
| engine orders | 212879 | 37.3 | 3498.5 | 4509.4 |
| seller hub | 152008 | 38 | 1717.3 | 2470.8 |
| seller products | 95616 | 26.1 | 1919.2 | 2320.4 |
| network home | 138577 | 30.2 | 1506.5 | 1714.4 |
| admin dashboard | 233839 | 51.9 | 1999.9 | 2574.2 |
| admin orders | 180091 | 26.8 | 1286.1 | 1460.2 |


## Mixed load, 200 concurrent users (1 run of 20 s)

| metric | value |
|---|---|
| requests / second | 27.5 |
| latency p50 (ms) | 8703 |
| latency p95 (ms) | 18020.2 |
| latency p99 (ms) | 20838.6 |
| errors (5xx / connection) | 0 |
| server CPU per request (ms) | 40.75 |
| MariaDB CPU per request (ms) | 12.48 |
| server RSS idle (MB) | 199 |
| server RSS peak under load (MB) | 840 |

| page | HTML bytes | single-user p50 (ms) | p50 under load (ms) | p95 under load (ms) |
|---|---|---|---|---|
| home | 696555 | 79.7 | 10597.5 | 16579.2 |
| shop list | 297101 | 36.5 | 6284.4 | 10416.1 |
| shop category | 471394 | 56.2 | 12894.3 | 18547.3 |
| product page | 275002 | 50.2 | 12391.4 | 18510.6 |
| search | 148790 | 24.2 | 6209.7 | 10925.5 |
| blog | 137660 | 15.8 | 3133.9 | 7845.8 |
| future | 229389 | 28.1 | 3204.1 | 6671.2 |
| you (landing) | 394206 | 35.8 | 6300.8 | 10685 |
| account (customer) | 177496 | 22.1 | 4747.9 | 9011.1 |
| account wishlist | 89541 | 15 | 4647.6 | 8211.4 |
| engine home | 172698 | 31.2 | 15853.5 | 21386.9 |
| engine products | 99178 | 23.5 | 15461.5 | 20503 |
| engine orders | 212879 | 33.6 | 14397.3 | 20665.1 |
| seller hub | 152008 | 31.8 | 8593.8 | 12890.6 |
| seller products | 95616 | 21.2 | 7700.3 | 12981.7 |
| network home | 138577 | 26.2 | 7889.3 | 9158 |
| admin dashboard | 234490 | 39.6 | 9475.3 | 11145.6 |
| admin orders | 180091 | 24.8 | 10921.4 | 10921.4 |


## What the baseline says

* **One Node process tops out at about 25–35 pages/s** (≈ 40 ms of CPU per page). 25–50 k *concurrent* users cannot be served by one process whatever the
  database does — the cost is React server rendering of very large pages (home = 697 KB of HTML, /shop category = 471 KB) and GC (≈ 10 % of CPU time).
  That belongs to page caching / payload size (workstream P2) and to running several processes (P3).
* The database share is real but smaller: MariaDB used ≈ 12 ms of CPU per page and the pages ran **7–40 SQL statements each** (home 34, shop category 37,
  admin dashboard 40, product page 32), including two *writes* on every ranked listing and the same lookups repeated (social links twice per page, seller
  profile three times, product row twice).
* Memory: ≈ 200 MB idle, 740–870 MB under load (the growth is mostly buffered React payloads and garbage; P3).
