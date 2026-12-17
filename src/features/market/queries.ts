import "server-only";
import { one, query } from "@/lib/db";
import { getConfig, type MarketConfig } from "./config";
import { advanceDisplay, platformNow, storedDisplay } from "./map";
import { DAY, HOUR, KIND_METRICS, METRICS, parseNaive, pctChange, type Metric, type Pt, type RawPt, type SeriesKind, type Tile, type TickerItem } from "./shared";

export type SeriesRow = { series: string; kind: SeriesKind; label: string; enabled: number; ticker: number; sort_order: number; source: string; has_base: number };
type TickRow = { series: string; t: string; value: number; activity: number; orders: number; gmv: number; signups: number; searches: number; visits: number; is_seed: number };

export async function listSeries(): Promise<SeriesRow[]> {
  return query<SeriesRow>("SELECT series, kind, label, enabled, ticker, sort_order, source, (base_json IS NOT NULL) AS has_base FROM sky_market_series ORDER BY FIELD(kind,'index','category','state','type'), sort_order, label").catch(() => []);
}

const toRaw = (r: TickRow): RawPt => ({ t: parseNaive(r.t), v: Number(r.value), a: Number(r.activity), orders: Number(r.orders), gmv: Number(r.gmv), signups: Number(r.signups), searches: Number(r.searches), visits: Number(r.visits), seed: r.is_seed === 1 });

/** Hourly ticks of one series, oldest first. */
export async function seriesTicks(series: string, sinceMs: number, untilMs?: number): Promise<RawPt[]> {
  const rows = await query<TickRow>(
    "SELECT series, bucket_at AS t, value, activity, orders, gmv, signups, searches, visits, is_seed FROM sky_market_ticks WHERE series = ? AND bucket_at >= ? AND bucket_at <= ? ORDER BY bucket_at",
    [series, new Date(sinceMs).toISOString().slice(0, 19).replace("T", " "), new Date(untilMs ?? Date.now() + 400 * DAY).toISOString().slice(0, 19).replace("T", " ")],
  ).catch(() => []);
  return rows.map(toRaw);
}

export type Snapshot = {
  /** Latest tick of the overall index (platform clock, ms) — null when nothing has ever been recorded. */
  at: number | null;
  index: { value: number; chg24: number; chg7: number; hi30: number; lo30: number } | null;
  points: Pt[];            // overall index, hourly, up to 90 days
  seedUntil: number | null; // last illustrative (starter-history) hour inside `points`, if any
  tiles: Tile[];
  ticker: TickerItem[];
  quiet: boolean;
  lastRun: { at: string; status: string; mode: string; note: string | null } | null;
  cfg: Pick<MarketConfig, "clientRefreshSec" | "refreshMinutes" | "weights" | "windowHours" | "smoothing">;
};

let cache: { at: number; data: Snapshot } | null = null;
export const clearMarketCache = () => { cache = null; };

const at = (a: Pt[], t: number) => { // last point at or before t
  let r: Pt | undefined;
  for (const p of a) { if (p.t <= t) r = p; else break; }
  return r;
};

export async function marketSnapshot(): Promise<Snapshot> {
  if (cache && Date.now() - cache.at < 30_000) return cache.data;
  const cfg = await getConfig();
  const series = (await listSeries()).filter((s) => s.enabled === 1);
  const idxRows = await query<TickRow>("SELECT series, bucket_at AS t, value, activity, orders, gmv, signups, searches, visits, is_seed FROM sky_market_ticks WHERE series = 'index' AND bucket_at >= NOW() - INTERVAL 91 DAY ORDER BY bucket_at").catch(() => []);
  const raw = idxRows.map(toRaw);
  // What users see is the persisted "user line" (real index through the admin map and the slew caps); raw ticks only feed the sector maths and the fallback.
  await advanceDisplay().catch(() => {});
  const disp = await storedDisplay((await platformNow().catch(() => Date.now())) - 91 * DAY);
  const shown = disp.length ? disp : raw;
  const points = shown.map(({ t, v }) => ({ t, v }));
  const latest = raw[raw.length - 1];
  const lastShown = shown[shown.length - 1];
  const seedRows = shown.filter((r) => r.seed);
  const sectors = series.filter((s) => s.kind !== "index");
  const trows = sectors.length
    ? await query<TickRow>("SELECT series, bucket_at AS t, value, activity, orders, gmv, signups, searches, visits, is_seed FROM sky_market_ticks WHERE bucket_at >= NOW() - INTERVAL 8 DAY AND series <> 'index' ORDER BY bucket_at").catch(() => [])
    : [];
  const bySeries = new Map<string, RawPt[]>();
  for (const r of trows) (bySeries.get(r.series) ?? bySeries.set(r.series, []).get(r.series)!).push(toRaw(r));
  const sum7 = (a: RawPt[], m: Metric, from: number) => a.reduce((x, p) => (p.t > from ? x + p[m] : x), 0);
  const idxSum7 = Object.fromEntries(METRICS.map((m) => [m, latest ? sum7(raw, m, latest.t - 7 * DAY) : 0])) as Record<Metric, number>;
  const tiles: Tile[] = [];
  if (latest) {
    for (const s of sectors) {
      const a = bySeries.get(s.series);
      const last = a?.[a.length - 1];
      if (!a || !last || latest.t - last.t > 6 * HOUR) continue; // stale series never show up
      const p24 = at(a, last.t - DAY);
      const p7 = at(a, last.t - 7 * DAY) ?? a[0]!;
      let size = 0;
      for (const m of KIND_METRICS[s.kind]) if (idxSum7[m] > 0) size += (cfg.weights[m] / 100) * (sum7(a, m, last.t - 7 * DAY) / idxSum7[m]);
      tiles.push({ series: s.series, kind: s.kind, label: s.label, value: last.v, chg24: p24 ? pctChange(last.v, p24.v) : 0, chg7: pctChange(last.v, p7.v), size, orders7: sum7(a, "orders", last.t - 7 * DAY), gmv7: sum7(a, "gmv", last.t - 7 * DAY) });
    }
    if (!tiles.some((t) => t.size > 0)) for (const t of tiles) t.size = 1;
    else { const floor = Math.max(...tiles.map((t) => t.size)) * 0.04; for (const t of tiles) t.size = Math.max(t.size, floor); }
  }
  const tickerRows = series.filter((s) => s.ticker === 1).slice(0, 40);
  const ticker: TickerItem[] = [];
  for (const s of tickerRows) {
    if (s.kind === "index" && lastShown) { const p = at(points, lastShown.t - DAY); ticker.push({ series: "index", label: "SKY INDEX", value: lastShown.v, chg24: p ? pctChange(lastShown.v, p.v) : 0 }); }
    else { const t = tiles.find((x) => x.series === s.series); if (t) ticker.push({ series: t.series, label: t.label, value: t.value, chg24: t.chg24 }); }
  }
  const last30 = lastShown ? points.filter((p) => p.t > lastShown.t - 30 * DAY) : [];
  const p24 = lastShown ? at(points, lastShown.t - DAY) : undefined;
  const p7 = lastShown ? at(points, lastShown.t - 7 * DAY) ?? points[0] : undefined;
  const quiet = (await one<{ svalue: string }>("SELECT svalue FROM sky_market_settings WHERE skey = 'quiet'").catch(() => null))?.svalue === "1";
  const lastRun = await one<{ at: string; status: string; mode: string; note: string | null }>("SELECT started_at AS at, status, mode, note FROM sky_market_runs ORDER BY id DESC LIMIT 1").catch(() => null);
  const data: Snapshot = {
    at: lastShown?.t ?? null,
    index: lastShown && p24 && p7 ? { value: lastShown.v, chg24: pctChange(lastShown.v, p24.v), chg7: pctChange(lastShown.v, p7.v), hi30: Math.max(...last30.map((p) => p.v)), lo30: Math.min(...last30.map((p) => p.v)) } : null,
    points, seedUntil: seedRows.length ? seedRows[seedRows.length - 1]!.t : null, tiles, ticker: ticker.slice(0, cfg.tickerMax), quiet, lastRun,
    cfg: { clientRefreshSec: cfg.clientRefreshSec, refreshMinutes: cfg.refreshMinutes, weights: cfg.weights, windowHours: cfg.windowHours, smoothing: cfg.smoothing },
  };
  cache = { at: Date.now(), data };
  return data;
}

/* ── admin ─────────────────────────────────────────────────────────────────────────────────── */
export async function marketStats() {
  const r = await one<{ total: number; real_n: number; seed: number; series: number; first: string | null }>(
    "SELECT COUNT(*) AS total, SUM(is_seed = 0) AS real_n, SUM(is_seed = 1) AS seed, COUNT(DISTINCT series) AS series, MIN(bucket_at) AS first FROM sky_market_ticks",
  ).catch(() => null);
  return { total: Number(r?.total ?? 0), real: Number(r?.real_n ?? 0), seed: Number(r?.seed ?? 0), series: Number(r?.series ?? 0), first: r?.first ?? null };
}
export const recentRuns = (n = 8) => query<{ id: number; started_at: string; finished_at: string | null; status: string; mode: string; ticks: number; series_n: number; note: string | null }>("SELECT id, started_at, finished_at, status, mode, ticks, series_n, note FROM sky_market_runs ORDER BY id DESC LIMIT ?", [n]).catch(() => []);

/** What happened on one platform-clock day for a series: the hourly rows plus a per-sector breakdown. */
export async function dayDrill(series: string, day: string) {
  const from = `${day} 00:00:00`;
  const to = `${day} 23:59:59`;
  const hours = await query<TickRow>("SELECT series, bucket_at AS t, value, activity, orders, gmv, signups, searches, visits, is_seed FROM sky_market_ticks WHERE series = ? AND bucket_at BETWEEN ? AND ? ORDER BY bucket_at", [series, from, to]).catch(() => []);
  const sect = await query<{ series: string; label: string; kind: SeriesKind; orders: number; gmv: number; signups: number; searches: number; visits: number; first_v: number; last_v: number }>(
    `SELECT t.series, s.label, s.kind, SUM(t.orders) AS orders, SUM(t.gmv) AS gmv, SUM(t.signups) AS signups, SUM(t.searches) AS searches, SUM(t.visits) AS visits,
       (SELECT value FROM sky_market_ticks x WHERE x.series = t.series AND x.bucket_at BETWEEN ? AND ? ORDER BY x.bucket_at ASC LIMIT 1) AS first_v,
       (SELECT value FROM sky_market_ticks x WHERE x.series = t.series AND x.bucket_at BETWEEN ? AND ? ORDER BY x.bucket_at DESC LIMIT 1) AS last_v
     FROM sky_market_ticks t JOIN sky_market_series s ON s.series = t.series WHERE t.bucket_at BETWEEN ? AND ? AND t.series <> 'index' AND t.is_seed = 0 GROUP BY t.series, s.label, s.kind ORDER BY SUM(t.gmv) DESC, SUM(t.orders) DESC`,
    [from, to, from, to, from, to]).catch(() => []);
  return { hours: hours.map(toRaw), sectors: sect };
}

export async function exportTicks(series: string, days: number) {
  return query<TickRow & { label: string; kind: string }>(
    "SELECT t.series, s.label, s.kind, t.bucket_at AS t, t.value, t.activity, t.orders, t.gmv, t.signups, t.searches, t.visits, t.is_seed FROM sky_market_ticks t JOIN sky_market_series s ON s.series = t.series WHERE (? = 'all' OR t.series = ?) AND t.bucket_at >= NOW() - INTERVAL ? DAY ORDER BY t.series, t.bucket_at LIMIT 200000",
    [series, series, days],
  );
}
