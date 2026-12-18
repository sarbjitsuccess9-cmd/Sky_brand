import "server-only";
import { exec, query } from "./db";

// Small in-process TTL cache for slow-changing reads (settings, flags, app config, categories, banners, plan rules ...).
//
//   const cats = await memo("catalog:categories", 30_000, () => query(...), ["category_list"]);   // read through the cache
//
// The tags are TABLE NAMES. src/lib/db.ts reports every INSERT/UPDATE/DELETE/REPLACE/TRUNCATE (after COMMIT inside a transaction)
// to `noteWrites()`, which drops every cached entry tagged with a table that was just written. So an admin's edit shows on the
// very next request without each writer having to remember to invalidate anything. `invalidate(tag)` exists for writes the app
// cannot see (a raw script) and for non-table tags.
//
// Rules of the road
//  * Only for data that is the same for every visitor. Never cache per-user rows here (use React `cache()` for per-request dedupe).
//  * Tag every entry with the tables it reads (and list the table in MEMO_TABLES below so other processes hear about writes).
//    Do NOT tag with a table that is written on every page view (e.g. product_list.total_views): rely on a short TTL there.
//  * Several server processes (PM2 cluster, two containers): a write to a MEMO_TABLES table also stamps the shared `sky_cache_bust`
//    table and every process polls it (at most once per BUST_POLL_MS, in the background), so the other processes drop the entry
//    within ~2 s. If that table is missing (migration 117 not applied) the TTL is the only bound, so keep TTLs short (<= 60 s).
//  * Writes that bypass this app (the legacy PHP system, a cron script) are only picked up when the TTL expires.
//  * Concurrent misses share ONE loader call (no stampede) and a failing loader is never cached.
//  * Set MEMO_OFF=1 to bypass the cache completely (debugging / A-B comparison).

type Entry = { v: unknown; exp: number; tags: string[] };
type Flight = { p: Promise<unknown>; tags: string[] };
type State = { map: Map<string, Entry>; inflight: Map<string, Flight>; seen: Map<string, number>; baselined: boolean; pollAt: number; polling: boolean; broken: number; hits: number; misses: number };

declare global {
  var __skyMemo: State | undefined;
}

/** Tables whose writes must reach OTHER server processes. Add a table here when you tag a memo() with it. */
export const MEMO_TABLES = [
  "settings", "sky_app_config", "sky_social_handles", "category_list", "banners", "homepage_features", "business_modules",
  "sky_highlights", "sky_rank_settings", "sky_feature_flags", "subscription_plans", "sky_plan_details", "sky_market_settings", "sky_hiring_settings", "sky_opportunities", "sky_occasions", "sky_occasion_dates", "sky_occasion_settings", "sky_rush_windows", "sky_content_settings", "sky_testimonials", "sky_ideas", "sky_service_catalog", "consultants", "sky_design_assets",
] as const;
export type MemoTable = (typeof MEMO_TABLES)[number];
const TAGGED = new Set<string>(MEMO_TABLES);

const MAX_ENTRIES = 500;
const BUST_POLL_MS = 2_000;
const OFF = process.env.MEMO_OFF === "1";

function st(): State {
  return (globalThis.__skyMemo ??= { map: new Map(), inflight: new Map(), seen: new Map(), baselined: false, pollAt: 0, polling: false, broken: 0, hits: 0, misses: 0 });
}

/** Pick up invalidations made by OTHER server processes (cheap: one tiny SELECT every BUST_POLL_MS at most, never awaited by readers). */
function pollBust(s: State) {
  const now = Date.now();
  if (s.polling || now - s.pollAt < BUST_POLL_MS || now < s.broken) return;
  s.pollAt = now;
  s.polling = true;
  void query<{ tag: string; ver: number }>("SELECT tag, ver FROM sky_cache_bust")
    .then((rows) => {
      const changed: string[] = [];
      for (const r of rows) {
        const ver = Number(r.ver);
        if (s.baselined && s.seen.get(r.tag) !== ver) changed.push(r.tag); // bumped (or created) since we last looked
        s.seen.set(r.tag, ver);
      }
      s.baselined = true;
      if (changed.length) drop(s, changed);
    })
    .catch(() => {
      s.broken = Date.now() + 60_000; // table missing / DB hiccup: rely on TTLs for a minute
    })
    .finally(() => (s.polling = false));
}

function drop(s: State, tags: string[]) {
  for (const [k, e] of s.map) if (e.tags.some((t) => tags.includes(t))) s.map.delete(k);
  // loads that started before the write must not repopulate the cache with pre-write data
  for (const [k, f] of s.inflight) if (f.tags.some((t) => tags.includes(t))) s.inflight.delete(k);
}

// Every caller gets its own copy (structuredClone) so one page mutating a list (sort/push/...) can never corrupt the shared entry.
// Values must therefore be plain data (rows, arrays, objects, numbers, strings, Dates): no functions or class instances.
const own = <T>(v: T): T => (v !== null && typeof v === "object" ? structuredClone(v) : v);

export async function memo<T>(key: string, ttlMs: number, load: () => Promise<T>, tags: MemoTable[] | string[] = []): Promise<T> {
  if (OFF) return load();
  const s = st();
  pollBust(s);
  const now = Date.now();
  const hit = s.map.get(key);
  if (hit && hit.exp > now) {
    s.hits++;
    return own(hit.v as T);
  }
  const running = s.inflight.get(key);
  if (running) return own(await (running.p as Promise<T>));
  s.misses++;
  const p = load()
    .then((v) => {
      // If someone invalidated one of our tags while we were loading, `inflight` was cleared: don't store a stale value.
      if (s.inflight.get(key)?.p === p) {
        if (s.map.size >= MAX_ENTRIES) s.map.delete(s.map.keys().next().value as string);
        s.map.set(key, { v, exp: Date.now() + ttlMs, tags });
      }
      return v;
    })
    .finally(() => {
      if (s.inflight.get(key)?.p === p) s.inflight.delete(key);
    });
  s.inflight.set(key, { p, tags });
  return own(await p);
}

let bumpQueue = new Set<string>();
let bumpTimer: NodeJS.Timeout | null = null;
function bump(tags: string[]) {
  if (OFF) return;
  for (const t of tags) bumpQueue.add(t);
  if (bumpTimer) return;
  bumpTimer = setTimeout(() => {
    // coalesce bursts of writes (an admin saving 10 settings = 1 stamp per tag)
    const list = [...bumpQueue];
    bumpQueue = new Set();
    bumpTimer = null;
    for (const t of list) void exec("INSERT INTO sky_cache_bust (tag, ver) VALUES (?, 1) ON DUPLICATE KEY UPDATE ver = ver + 1", [t]).catch(() => undefined); // table missing: TTL-only mode
  }, 100);
  bumpTimer.unref?.();
}

/** Drop every entry carrying one of these tags (this process now, other processes within ~2 s). */
export function invalidate(...tags: string[]): void {
  if (!tags.length) return;
  drop(st(), tags);
  bump(tags);
}

/** Called by src/lib/db.ts with the tables a write statement touched (after COMMIT for transactions). */
export function noteWrites(tables: string[]): void {
  const s = st();
  drop(s, tables);
  const shared = tables.filter((t) => TAGGED.has(t));
  if (shared.length) bump(shared);
}

export function invalidateAll(): void {
  const s = st();
  s.map.clear();
  s.inflight.clear();
}

export function memoStats() {
  const s = st();
  return { entries: s.map.size, hits: s.hits, misses: s.misses };
}
