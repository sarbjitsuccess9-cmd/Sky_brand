import "server-only";
import { exec, one, query } from "@/lib/db";
import { withDbLock } from "@/lib/lock";
import { SIGNUP_TYPES, stateFromPin } from "@/features/users360/insights/queries";
import { getConfig, type MarketConfig } from "./config";
import { DAY, HOUR, KIND_METRICS, METRICS, parseNaive, toNaive, type Metric, type SeriesKind } from "./shared";

/**
 * Hourly aggregation of REAL platform activity into sky_market_ticks.
 *   level(t) = 100 × Σ w_m · soft((rolling_m(t) + k_m) / (base_m + k_m)) / Σ w_m   (rolling = last `window_hours`; soft(r) = r up to 1, then 1 + ln r)
 *   value(t) = EMA of level (smoothing α)                                          — what the charts draw
 * `base_m` is "what normal looks like" for that metric (average window over the base period), frozen per series the first time it is
 * computed, so history never shifts under the user's feet; "Rebuild history" in /admin/market re-bases everything.
 * Metrics with no activity at all in the base period are skipped (weights renormalise). Sparse data is smoothed by k_m (a pseudo-count)
 * and by the EMA, so a quiet hour never collapses the index to zero.
 */
export type RunResult = { ok: boolean; skipped?: string; mode: string; status: string; ticks: number; series: number; note: string };

const TYPE_LABEL: Record<string, string> = Object.fromEntries(SIGNUP_TYPES.map((t) => [t.key, t.label === "Network" ? "Network members" : t.label]));
const MAX_PER_KIND = 12;

type Store = { kind: SeriesKind; label: string; m: Record<Metric, Float64Array> };
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const hourKey = (ms: number) => Math.floor(ms / HOUR) * HOUR;

async function dbNowHour(): Promise<number> {
  const r = await one<{ h: string }>("SELECT DATE_FORMAT(NOW(), '%Y-%m-%d %H:00:00') AS h");
  return parseNaive(r!.h);
}

export async function lastRealTick(): Promise<number | null> {
  const r = await one<{ t: string | null }>("SELECT MAX(bucket_at) AS t FROM sky_market_ticks WHERE series = 'index' AND is_seed = 0").catch(() => null);
  return r?.t ? parseNaive(r.t) : null;
}

export async function refreshMarket(opts: { rebuild?: boolean; staffId?: number | null; force?: boolean } = {}): Promise<RunResult> {
  // one refresh at a time across every app copy (the sky_market_runs check below only guards against a crashed run)
  const locked = await withDbLock("market.refresh", () => refreshMarketOnce(opts));
  return locked.ran ? locked.value : { ok: true, skipped: "A refresh is already running.", mode: "-", status: "skipped", ticks: 0, series: 0, note: "already running" };
}

async function refreshMarketOnce(opts: { rebuild?: boolean; staffId?: number | null; force?: boolean }): Promise<RunResult> {
  const cfg = await getConfig();
  const tEnd = await dbNowHour();
  // soft lock: one run at a time (a crashed run unlocks itself after 10 minutes)
  const busy = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_market_runs WHERE status = 'running' AND started_at > NOW() - INTERVAL 10 MINUTE");
  if (Number(busy?.n ?? 0) > 0) return { ok: true, skipped: "A refresh is already running.", mode: "-", status: "skipped", ticks: 0, series: 0, note: "already running" };
  const last = await lastRealTick();
  const mode = opts.rebuild ? "rebuild" : last === null || tEnd - last > cfg.backfillDays * DAY ? "backfill" : "hourly";
  const run = await exec("INSERT INTO sky_market_runs (mode, staff_id) VALUES (?, ?)", [mode, opts.staffId ?? null]);
  try {
    const r = await compute(cfg, mode, tEnd, last);
    await exec("UPDATE sky_market_runs SET status = ?, finished_at = NOW(), ticks = ?, series_n = ?, note = ? WHERE id = ?", [r.status, r.ticks, r.series, r.note.slice(0, 250), run.insertId]);
    return { ...r, mode };
  } catch (e) {
    const note = e instanceof Error ? e.message : String(e);
    await exec("UPDATE sky_market_runs SET status = 'failed', finished_at = NOW(), note = ? WHERE id = ?", [note.slice(0, 250), run.insertId]).catch(() => {});
    return { ok: false, mode, status: "failed", ticks: 0, series: 0, note };
  }
}

async function compute(cfg: MarketConfig, mode: string, tEnd: number, last: number | null): Promise<Omit<RunResult, "mode">> {
  const W = Math.round(cfg.windowHours);
  const rebuild = mode === "rebuild";
  const tStart = mode === "hourly" && last !== null ? last - HOUR : tEnd - cfg.backfillDays * DAY;
  const T0 = tStart - (W + 24) * HOUR;
  const baseFrom = tEnd - cfg.baseDays * DAY;
  const missingBase = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_market_series WHERE enabled = 1 AND source = 'auto' AND base_json IS NULL");
  const needFull = mode !== "hourly" || Number(missingBase?.n ?? 0) > 0 || new Date(tEnd).getUTCHours() === 0;
  const dataFrom = needFull ? Math.min(T0, baseFrom) : T0;
  const N = Math.round((tEnd - dataFrom) / HOUR) + 1;
  const idx = (t: number) => Math.round((t - dataFrom) / HOUR);
  const stores = new Map<string, Store>();
  const store = (series: string, kind: SeriesKind, label: string) => {
    let s = stores.get(series);
    if (!s) {
      s = { kind, label, m: Object.fromEntries(METRICS.map((m) => [m, new Float64Array(N)])) as Record<Metric, Float64Array> };
      stores.set(series, s);
    }
    return s;
  };
  const add = (series: string, kind: SeriesKind, label: string, metric: Metric, h: string, v: number) => {
    const i = idx(parseNaive(h));
    if (i >= 0 && i < N && Number.isFinite(v)) store(series, kind, label).m[metric][i]! += v;
  };
  const from = toNaive(dataFrom);
  const hr = (col: string) => `DATE_FORMAT(${col}, '%Y-%m-%d %H:00:00')`;
  const safe = <T,>(p: Promise<T[]>) => p.catch(() => [] as T[]);

  store("index", "index", "Sky Brand activity index");
  const [ord, cats, catRows, ordState, ordType, searches, visits, visitsRole] = await Promise.all([
    safe(query<{ h: string; n: number; g: number }>(`SELECT ${hr("date_created")} AS h, COUNT(*) AS n, COALESCE(SUM(CASE WHEN status NOT IN (5,6) THEN total_amount END), 0) AS g FROM order_list WHERE date_created >= ? GROUP BY h`, [from])),
    safe(query<{ id: number; name: string }>("SELECT id, LEFT(name, 160) AS name FROM category_list WHERE status = 1 AND delete_flag = 0 AND vendor_id = 0 AND eb_vendor_id IS NULL")),
    safe(query<{ h: string; cid: number; n: number; g: number }>(
      `SELECT ${hr("o.date_created")} AS h, p.category_id AS cid, COUNT(DISTINCT o.id) AS n, COALESCE(SUM(CASE WHEN o.status NOT IN (5,6) THEN oi.total END), 0) AS g
       FROM order_items oi JOIN order_list o ON o.id = oi.order_id JOIN product_list p ON p.id = oi.product_id WHERE o.date_created >= ? AND p.category_id IS NOT NULL GROUP BY h, cid`, [from])),
    safe(query<{ h: string; pin: string | null; n: number; g: number }>(
      `SELECT ${hr("date_created")} AS h, SUBSTRING(REGEXP_SUBSTR(delivery_address, '[0-9]{6}'), 1, 3) AS pin, COUNT(*) AS n, COALESCE(SUM(CASE WHEN status NOT IN (5,6) THEN total_amount END), 0) AS g
       FROM order_list WHERE date_created >= ? GROUP BY h, pin`, [from])),
    safe(query<{ h: string; t: string | null; n: number }>(`SELECT ${hr("date_created")} AS h, user_type AS t, COUNT(*) AS n FROM order_list WHERE date_created >= ? GROUP BY h, t`, [from])),
    safe(query<{ q: string; at: string }>("SELECT q, created_at AS at FROM sky_search_log WHERE created_at >= ? ORDER BY id DESC LIMIT 20000", [from])),
    safe(query<{ h: string; n: number }>(`SELECT ${hr("first_seen")} AS h, COUNT(*) AS n FROM sky_sessions WHERE first_seen >= ? GROUP BY h`, [from])),
    safe(query<{ h: string; r: string; n: number }>(`SELECT ${hr("first_seen")} AS h, user_role AS r, COUNT(*) AS n FROM sky_sessions WHERE first_seen >= ? AND user_role IS NOT NULL GROUP BY h, r`, [from])),
  ]);
  for (const r of ord) { add("index", "index", "", "orders", r.h, Number(r.n)); add("index", "index", "", "gmv", r.h, Number(r.g)); }
  const catName = new Map(cats.map((c) => [Number(c.id), c.name]));
  for (const r of catRows) {
    const name = catName.get(Number(r.cid));
    if (!name) continue;
    add(`cat:${r.cid}`, "category", name, "orders", r.h, Number(r.n));
    add(`cat:${r.cid}`, "category", name, "gmv", r.h, Number(r.g));
  }
  for (const r of ordState) {
    if (!r.pin) continue;
    const st = stateFromPin(r.pin);
    if (st.startsWith("Other")) continue;
    add(`state:${slug(st)}`, "state", st, "orders", r.h, Number(r.n));
    add(`state:${slug(st)}`, "state", st, "gmv", r.h, Number(r.g));
  }
  for (const r of ordType) if (r.t) add(`type:${r.t}`, "type", TYPE_LABEL[r.t] ?? r.t, "orders", r.h, Number(r.n));
  for (const t of SIGNUP_TYPES) {
    const rows = await safe(query<{ h: string; n: number }>(`SELECT ${hr(t.at)} AS h, COUNT(*) AS n FROM ${t.table} WHERE ${t.where} AND ${t.at} >= ? GROUP BY h`, [from]));
    for (const r of rows) { add("index", "index", "", "signups", r.h, Number(r.n)); add(`type:${t.key}`, "type", TYPE_LABEL[t.key] ?? t.label, "signups", r.h, Number(r.n)); }
  }
  for (const r of visits) add("index", "index", "", "visits", r.h, Number(r.n));
  for (const r of visitsRole) add(`type:${r.r}`, "type", TYPE_LABEL[r.r] ?? r.r, "visits", r.h, Number(r.n));
  const tokens = [...catName].map(([id, name]) => ({ id, words: name.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 4 && !["care", "living", "services", "business"].includes(w)) }));
  for (const s of searches) {
    const q = s.q.toLowerCase();
    add("index", "index", "", "searches", `${s.at.slice(0, 13)}:00:00`, 1);
    for (const c of tokens) if (c.words.some((w) => q.includes(w))) add(`cat:${c.id}`, "category", catName.get(c.id)!, "searches", `${s.at.slice(0, 13)}:00:00`, 1);
  }

  // Base period totals (events) for the quiet check.
  const iBase = Math.max(0, idx(baseFrom));
  const sumFrom = (a: Float64Array, from0: number) => { let t = 0; for (let i = from0; i < a.length; i++) t += a[i]!; return t; };
  const idxStore = stores.get("index")!;
  let quiet: boolean;
  if (needFull) {
    const events = sumFrom(idxStore.m.orders, iBase) + sumFrom(idxStore.m.signups, iBase) + sumFrom(idxStore.m.searches, iBase) + sumFrom(idxStore.m.visits, iBase);
    quiet = events < cfg.minActivity;
    await exec("INSERT INTO sky_market_settings (skey, svalue) VALUES ('quiet', ?) ON DUPLICATE KEY UPDATE svalue = VALUES(svalue)", [quiet ? "1" : "0"]);
  } else {
    quiet = (await one<{ svalue: string }>("SELECT svalue FROM sky_market_settings WHERE skey = 'quiet'"))?.svalue === "1";
  }
  if (quiet) return continueIllustrative(tEnd);

  // Which series to track.
  const registry = await query<{ series: string; kind: SeriesKind; label: string; base_json: string | null; source: string; enabled: number }>("SELECT series, kind, label, base_json, source, enabled FROM sky_market_series");
  const regMap = new Map(registry.map((r) => [r.series, r]));
  for (const r of registry) if (r.source === "auto" && r.enabled === 1 && r.kind !== "index") store(r.series, r.kind, r.label); // quiet hours still get a tick
  const volume = (s: Store) => sumFrom(s.m.orders, iBase) * 1e6 + sumFrom(s.m.gmv, iBase) + sumFrom(s.m.signups, iBase) * 1e3 + sumFrom(s.m.visits, iBase);
  const tracked: string[] = ["index"];
  for (const kind of ["category", "state", "type"] as SeriesKind[]) {
    const cands = [...stores].filter(([, s]) => s.kind === kind && volume(s) > 0).sort((a, b) => volume(b[1]) - volume(a[1]));
    const keep = new Set(cands.slice(0, kind === "type" ? 6 : MAX_PER_KIND).map(([k]) => k));
    if (!needFull) for (const r of registry) if (r.kind === kind && r.source === "auto" && r.enabled === 1 && stores.has(r.series)) keep.add(r.series);
    tracked.push(...keep);
  }

  // Previous smoothed level (hourly runs continue the chain exactly; backfills warm up instead).
  const prevRows = mode === "hourly" ? await query<{ series: string; value: number }>("SELECT series, value FROM sky_market_ticks WHERE bucket_at = ?", [toNaive(tStart - HOUR)]) : [];
  const prev = new Map(prevRows.map((r) => [r.series, Number(r.value)]));
  let firstIdx = Math.max(0, iBase);
  while (firstIdx < N - 1 && idxStore.m.orders[firstIdx]! + idxStore.m.signups[firstIdx]! + idxStore.m.searches[firstIdx]! + idxStore.m.visits[firstIdx]! === 0) firstIdx++;
  const H0 = Math.max(W, N - firstIdx); // a platform younger than the base period is measured against its own age
  const rows: unknown[][] = [];
  const upserts: unknown[][] = [];
  let order = 0;
  for (const key of tracked) {
    const s = stores.get(key);
    if (!s) continue;
    const metrics = KIND_METRICS[s.kind];
    const reg = regMap.get(key);
    let base: Partial<Record<Metric, number>> | null = null;
    if (!rebuild && reg?.base_json) { try { base = JSON.parse(reg.base_json) as Partial<Record<Metric, number>>; } catch { base = null; } }
    if (!base) {
      base = {};
      for (const m of metrics) base[m] = (sumFrom(s.m[m], Math.max(0, idx(baseFrom))) * W) / H0;
    }
    const act = metrics.filter((m) => (base![m] ?? 0) > 0 && cfg.weights[m] > 0);
    const useMetrics = act.length ? act : metrics.filter((m) => (base![m] ?? 0) > 0);
    const wsum = useMetrics.reduce((a, m) => a + (cfg.weights[m] > 0 ? cfg.weights[m] : 1), 0) || 1;
    const prefix = useMetrics.map((m) => { const p = new Float64Array(N + 1); for (let i = 0; i < N; i++) p[i + 1] = p[i]! + s.m[m][i]!; return p; });
    const level = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      let a = 0;
      useMetrics.forEach((m, mi) => {
        const sum = prefix[mi]![i + 1]! - prefix[mi]![Math.max(0, i - W + 1)]!;
        const b = base![m]!;
        const k = 0.25 * b + 0.5;
        const r = (sum + k) / (b + k);
        a += (cfg.weights[m] > 0 ? cfg.weights[m] : 1) * (r <= 1 ? r : 1 + Math.log(r)); // one huge order cannot blow the chart up
      });
      level[i] = useMetrics.length ? (100 * a) / wsum : 100;
    }
    const iStart = idx(tStart);
    const p0 = prev.get(key);
    let v = p0 ?? level[W - 1]!;
    for (let i = p0 !== undefined ? iStart : W - 1; i < N; i++) {
      v += cfg.smoothing * (level[i]! - v);
      if (i >= iStart) rows.push([key, toNaive(dataFrom + i * HOUR), round(v, 3), round(level[i]!, 3), Math.round(s.m.orders[i]!), round(s.m.gmv[i]!, 2), Math.round(s.m.signups[i]!), Math.round(s.m.searches[i]!), Math.round(s.m.visits[i]!)]);
    }
    upserts.push([key, s.kind, key === "index" ? "Sky Brand activity index" : s.label, JSON.stringify(base), 1, reg ? 0 : order < 3 ? 1 : 0, order++]);
  }
  for (let i = 0; i < upserts.length; i += 100) {
    const chunk = upserts.slice(i, i + 100);
    const sql = `INSERT INTO sky_market_series (series, kind, label, base_json, enabled, ticker, sort_order, source) VALUES ${chunk.map(() => "(?,?,?,?,?,?,?,'auto')").join(",")}
      ON DUPLICATE KEY UPDATE label = VALUES(label), source = 'auto', base_json = ${rebuild ? "VALUES(base_json)" : "COALESCE(base_json, VALUES(base_json))"}`;
    await exec(sql, chunk.flat());
  }
  for (let i = 0; i < rows.length; i += 1000) {
    const chunk = rows.slice(i, i + 1000);
    await exec(
      `INSERT INTO sky_market_ticks (series, bucket_at, value, activity, orders, gmv, signups, searches, visits, is_seed) VALUES ${chunk.map(() => "(?,?,?,?,?,?,?,?,?,0)").join(",")}
       ON DUPLICATE KEY UPDATE value = VALUES(value), activity = VALUES(activity), orders = VALUES(orders), gmv = VALUES(gmv), signups = VALUES(signups), searches = VALUES(searches), visits = VALUES(visits), is_seed = 0`,
      chunk.flat(),
    );
  }
  // Starter series that real activity never touched are retired from the heat-map (their illustrative ticks stay until purged).
  if (needFull) {
    await exec("UPDATE sky_market_series SET enabled = 0 WHERE source = 'seed' AND series <> 'index'");
    await exec(`UPDATE sky_market_series SET enabled = 0 WHERE source = 'auto' AND series NOT IN (${tracked.map(() => "?").join(",")})`, tracked);
  }
  return { ok: true, status: "ok", ticks: rows.length, series: upserts.length, note: `${mode}: ${tracked.length} series, ${rows.length} hourly ticks from ${toNaive(tStart)}` };
}

const round = (n: number, d: number) => Math.round(n * 10 ** d) / 10 ** d;

/** A brand-new platform with almost no activity: keep the illustrative curve moving (marked as illustrative everywhere it is shown). */
async function continueIllustrative(tEnd: number): Promise<Omit<RunResult, "mode">> {
  const series = await query<{ series: string }>("SELECT series FROM sky_market_series WHERE enabled = 1 AND source = 'seed'");
  const rows: unknown[][] = [];
  for (const s of series) {
    const l = await one<{ t: string; v: number }>("SELECT bucket_at AS t, value AS v FROM sky_market_ticks WHERE series = ? ORDER BY bucket_at DESC LIMIT 1", [s.series]);
    if (!l) continue;
    let v = Number(l.v);
    const ph = [...s.series].reduce((a, c) => a + c.charCodeAt(0), 0) % 13;
    for (let t = parseNaive(l.t) + HOUR; t <= tEnd; t += HOUR) {
      const hn = t / HOUR;
      v += (100 - v) * 0.03 + 0.9 * (Math.sin(hn * 0.41 + ph) + 0.5 * Math.sin(hn * 0.11 + ph * 2));
      rows.push([s.series, toNaive(t), round(v, 3), round(v, 3)]);
    }
  }
  for (let i = 0; i < rows.length; i += 1000) {
    const chunk = rows.slice(i, i + 1000);
    await exec(`INSERT IGNORE INTO sky_market_ticks (series, bucket_at, value, activity, is_seed) VALUES ${chunk.map(() => "(?,?,?,?,1)").join(",")}`, chunk.flat());
  }
  return { ok: true, status: "quiet", ticks: rows.length, series: series.length, note: "Not enough real activity yet — showing the illustrative curve." };
}

/** Called by pages (inside after()) — refresh when no run happened within the refresh interval. */
let staleCheckedAt = 0;
export async function refreshIfStale(): Promise<void> {
  // Every market card render calls this: look at the DB at most once a minute per server process (refreshMinutes is >= 1 anyway).
  if (Date.now() - staleCheckedAt < 60_000) return;
  staleCheckedAt = Date.now();
  try {
    const cfg = await getConfig();
    const recent = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_market_runs WHERE started_at > NOW() - INTERVAL ? MINUTE", [Math.round(cfg.refreshMinutes)]);
    if (Number(recent?.n ?? 0) === 0) await refreshMarket();
  } catch { /* never break a page */ }
}
