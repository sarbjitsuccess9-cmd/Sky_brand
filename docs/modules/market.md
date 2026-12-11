# Sky market chart (MK)

A platform **activity index** — how busy Sky Brand is — shown as a compact card in the users' panels and as the full page `/market`. Always labelled
"Sky Brand activity index — not a financial product, not investment advice. It cannot be bought, sold or traded." No claims of returns anywhere.

## Routes
| Route | What |
|---|---|
| `/market` | Public/member page: ticker strip, area/candlestick chart (1D/7D/30D/All), sector heat-map (categories / states / member types, 24 h or 7 d), movers, "how the index is made". 404 when `market_chart` is off; signed-out visitors are sent to sign-in when only `market_chart_public` is off. Staff always see it while the global switch is on. |
| `/admin/market` | Tabs: Chart & drill-down (any series; click a candle/point → hourly table + per-sector contribution for that day; heat-map tiles open the sector), On/off switches, Index & refresh, Ticker & sectors, Export. Module `market` (view / edit / delete / export). |
| `/admin/market/export?series=index\|all\|<series>&days=30` | CSV of hourly ticks (export permission, audited). |
| `POST /api/market/refresh[?rebuild=1]` | Cron endpoint, header `x-automation-secret: $AUTOMATION_SECRET` (open in dev without a secret). Pages also refresh lazily (`after()`) when no run happened within the refresh interval. |

## Switches (feature flags in `sky_feature_flags`, seeded by 099)
`market_chart` (global — "turn that view off for everyone"), `market_chart_customer`, `_engine`, `_seller`, `_network`, `_public`. Read with `marketOn(panel)` (`features/market/access.ts`) = global AND panel (a missing panel row counts as on). Changed from `/admin/market` (permission `market:edit`, audited as `market.switch`).

## Tables (migration 084, seed 099)
`sky_market_series` (key `index | cat:<id> | state:<slug> | type:<role>`, label, frozen `base_json`, enabled, ticker, sort, source seed/auto), `sky_market_ticks` (hourly: `value` smoothed level, `activity` raw level, orders, gmv, signups, searches, visits of that hour, `is_seed`), `sky_market_settings` (weights, window, smoothing …), `sky_market_runs` (history + soft lock).

## How the index is computed (`aggregate.ts`)
Hourly, from **real** tables: `order_list` (+ `order_items`/`product_list` → category; delivery-address PIN → state via `stateFromPin`; `user_type` → member type), sign-ups of the six account tables, `sky_search_log`, `sky_sessions`.
`level = 100 × Σ w·soft((rolling_window_sum + k)/(base + k)) / Σ w`, `soft(r) = r` up to 1 then `1 + ln r` (one huge order cannot blow the chart up), `k = 0.25·base + 0.5` (pseudo-count for sparse data); `value` = EMA of `level` (smoothing α). `base` = average window over the base period, **frozen** per series on first compute so history never shifts; a platform younger than the base period is measured against its own age. Metrics with no activity in the base period are skipped. Sectors use the metrics that exist for their kind (`KIND_METRICS` in `shared.ts`). The top 12 categories/states by real activity are tracked; the rest are retired from the map.
Candles (client side): open = previous candle's close, high/low = extremes of the hourly values inside; 4 h on 7D, 1 day on 30D, 1 week beyond ~75 days.

**Never empty:** seed 099 writes 30 days of *illustrative* hourly history (`is_seed=1`, shaded "Illustrative starter history" in the chart). The first real run back-fills `backfill_days` of real history over it. If real activity in the base period is below `min_activity` ("quiet platform") a run only continues the illustrative curve. "Rebuild history" re-bases and recomputes; "Remove illustrative data" (delete permission) purges starter ticks once real history exists.
Times are the database clock (platform clock), shown without time-zone conversion.

## Code
`src/features/market/`: `shared.ts` (client-safe types, candles, treemap, colours), `config.ts`, `aggregate.ts`, `queries.ts` (snapshot cached 30 s), `access.ts`, `actions.ts` (`setMarketSwitch`, `saveIndexSettings`, `saveTicker`, `refreshNow`, `purgeIllustrative` — each `requirePermission("market", …)` + `audit()`), `components/` (`MarketChart`, `Heatmap`, `Ticker`, `Movers`, `Spark`, `MarketCard`, `AutoRefresh`, `MarketSwitch`). SVG/HTML only, no chart library. The ticker marquee stops under `prefers-reduced-motion`; every chart has a "View as a table"; green/red is always paired with ▲/▼ and a signed number.

## Wiring (panels)
`<MarketCard panel="customer|engine|seller|network" tone="light|dark|seller" />` — renders nothing when switched off. Placed in `src/app/(site)/account/page.tsx`, `src/app/engine/page.tsx`, `src/app/seller/page.tsx` (`tone="seller"`), `src/app/network/page.tsx` (`tone="dark"`). Admin nav item in `features/admin/modules.ts` (+ `chart` icon in `AdminNav.tsx`).
