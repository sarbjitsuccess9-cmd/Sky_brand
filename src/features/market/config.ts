import "server-only";
import { exec, query } from "@/lib/db";
import { DISPLAY_DEFAULTS, LIMITS, type DisplayCfg } from "./display";
import { METRICS, type Metric } from "./shared";

/** The index definition and display settings, edited at /admin/market (table sky_market_settings). */
export type MarketConfig = {
  weights: Record<Metric, number>;
  windowHours: number;      // rolling window each hourly level looks back over
  smoothing: number;        // EMA factor per hour (0.05 = very smooth … 1 = no smoothing)
  baseDays: number;         // history that defines what "100" means (frozen per series when first computed)
  backfillDays: number;     // how much real history the first run / a rebuild computes
  refreshMinutes: number;   // server aggregation interval
  clientRefreshSec: number; // how often an open /market page re-reads (0 = never)
  minActivity: number;      // below this many real events in the base period the platform is "quiet" and the illustrative curve continues
  tickerMax: number;
};

export const DEFAULTS: MarketConfig = {
  weights: { orders: 30, gmv: 30, signups: 20, searches: 10, visits: 10 },
  windowHours: 72, smoothing: 0.3, baseDays: 60, backfillDays: 60, refreshMinutes: 60, clientRefreshSec: 300, minActivity: 8, tickerMax: 8,
};

const num = (v: string | undefined, d: number, lo: number, hi: number) => {
  const n = Number(v);
  return Number.isFinite(n) && v !== undefined && v !== "" ? Math.min(hi, Math.max(lo, n)) : d;
};

export async function getConfig(): Promise<MarketConfig> {
  const rows = await query<{ skey: string; svalue: string | null }>("SELECT skey, svalue FROM sky_market_settings").catch(() => []);
  const m = new Map(rows.map((r) => [r.skey, r.svalue ?? ""]));
  const weights = { ...DEFAULTS.weights };
  try {
    const w = JSON.parse(m.get("weights") || "{}") as Record<string, number>;
    for (const k of METRICS) if (Number.isFinite(Number(w[k]))) weights[k] = Math.min(100, Math.max(0, Number(w[k])));
  } catch { /* keep defaults */ }
  return {
    weights,
    windowHours: num(m.get("window_hours"), DEFAULTS.windowHours, 6, 336),
    smoothing: num(m.get("smoothing"), DEFAULTS.smoothing, 0.05, 1),
    baseDays: num(m.get("base_days"), DEFAULTS.baseDays, 7, 180),
    backfillDays: num(m.get("backfill_days"), DEFAULTS.backfillDays, 7, 120),
    refreshMinutes: num(m.get("refresh_minutes"), DEFAULTS.refreshMinutes, 5, 1440),
    clientRefreshSec: num(m.get("client_refresh_sec"), DEFAULTS.clientRefreshSec, 0, 3600),
    minActivity: num(m.get("min_activity"), DEFAULTS.minActivity, 0, 10_000),
    tickerMax: Math.round(num(m.get("ticker_max"), DEFAULTS.tickerMax, 0, 20)),
  };
}

export async function saveConfig(c: MarketConfig, by: number | null) {
  const pairs: [string, string][] = [
    ["weights", JSON.stringify(c.weights)], ["window_hours", String(c.windowHours)], ["smoothing", String(c.smoothing)], ["base_days", String(c.baseDays)],
    ["backfill_days", String(c.backfillDays)], ["refresh_minutes", String(c.refreshMinutes)], ["client_refresh_sec", String(c.clientRefreshSec)],
    ["min_activity", String(c.minActivity)], ["ticker_max", String(c.tickerMax)],
  ];
  for (const [k, v] of pairs) await exec("INSERT INTO sky_market_settings (skey, svalue, updated_by) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE svalue = VALUES(svalue), updated_by = VALUES(updated_by)", [k, v, by]);
}

/** How the line USERS see is drawn from the real index and the admin map (sky_market_settings, keys map_*). */
export async function getDisplayConfig(): Promise<DisplayCfg> {
  const rows = await query<{ skey: string; svalue: string | null }>("SELECT skey, svalue FROM sky_market_settings WHERE skey LIKE 'map\\_%'").catch(() => []);
  const m = new Map(rows.map((r) => [r.skey, r.svalue ?? ""]));
  const d = DISPLAY_DEFAULTS;
  return {
    mapEnabled: m.has("map_enabled") ? m.get("map_enabled") !== "0" : d.mapEnabled,
    maxStepPct: num(m.get("map_max_step_pct"), d.maxStepPct, LIMITS.stepPct[0], LIMITS.stepPct[1]),
    maxDayPct: num(m.get("map_max_day_pct"), d.maxDayPct, LIMITS.dayPct[0], LIMITS.dayPct[1]),
    noisePct: num(m.get("map_noise_pct"), d.noisePct, LIMITS.noisePct[0], LIMITS.noisePct[1]),
  };
}

export async function saveDisplayConfig(c: DisplayCfg, by: number | null) {
  const pairs: [string, string][] = [["map_enabled", c.mapEnabled ? "1" : "0"], ["map_max_step_pct", String(c.maxStepPct)], ["map_max_day_pct", String(c.maxDayPct)], ["map_noise_pct", String(c.noisePct)]];
  for (const [k, v] of pairs) await exec("INSERT INTO sky_market_settings (skey, svalue, updated_by) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE svalue = VALUES(svalue), updated_by = VALUES(updated_by)", [k, v, by]);
}
