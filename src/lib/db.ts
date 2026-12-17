import "server-only";
import { writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import mysql from "mysql2/promise";
import { env } from "./env";
import { noteWrites } from "./memo";

// One connection pool for the whole app. Works like PDO in PHP:
//   const rows = await query<Product>("SELECT * FROM product_list WHERE id = ?", [id]);
// Always pass values through the `params` array (the `?` placeholders) — never build SQL with string concatenation.

declare global {
  var __skyPool: mysql.Pool | undefined;
}

// Pool size: DB_POOL (default 20). One Node process rarely needs more than ~20 concurrent statements; keep
// (processes x DB_POOL) below MariaDB `max_connections` (151 by default). Idle connections are closed after 60 s
// (keep 5 warm) so a quiet site holds almost nothing open, and TCP keep-alive stops the host firewall from silently
// dropping idle sockets (the cause of "read ECONNRESET" after a quiet period).
const POOL_SIZE = Math.max(2, Math.min(200, Number(process.env.DB_POOL) || 20));

function createPool() {
  return mysql.createPool({
    ...env.db,
    waitForConnections: true,
    connectionLimit: POOL_SIZE,
    maxIdle: Math.min(POOL_SIZE, 5),
    idleTimeout: 60_000,
    queueLimit: 0,
    enableKeepAlive: true,
    keepAliveInitialDelay: 10_000,
    charset: "utf8mb4",
    dateStrings: true, // DATETIME comes back as "2026-11-30 10:00:00" strings (easy to pass to the browser)
    decimalNumbers: true, // DECIMAL comes back as numbers
    supportBigNumbers: true,
  });
}

function pool(): mysql.Pool {
  if (!globalThis.__skyPool) globalThis.__skyPool = createPool();
  return globalThis.__skyPool;
}

export type Row = Record<string, unknown>;
type Executor = Pick<mysql.Pool, "query">;

// ---- Optional query timing (PERF_LOG=1; off by default, zero cost otherwise) -------------------------------------
// Collects count / total / max ms per normalised statement, prints statements slower than PERF_SLOW_MS (default 50)
// to stderr, and writes the table to PERF_LOG_FILE (default .perf/db-stats.json) twice a second. See docs/perf/.
const PERF = process.env.PERF_LOG === "1";
type PerfStat = { sql: string; n: number; ms: number; max: number };
type PerfState = { stats: Map<string, PerfStat>; dirty: boolean; timer?: NodeJS.Timeout };
declare global {
  var __skyPerf: PerfState | undefined;
}
function perfState(): PerfState {
  if (!globalThis.__skyPerf) {
    const st: PerfState = { stats: new Map<string, PerfStat>(), dirty: false };
    const file = path.resolve(process.env.PERF_LOG_FILE || ".perf/db-stats.json");
    st.timer = setInterval(() => {
      if (!st.dirty) return;
      st.dirty = false;
      try {
        mkdirSync(path.dirname(file), { recursive: true });
        writeFileSync(file, JSON.stringify([...st.stats.values()].sort((a, b) => b.ms - a.ms)));
      } catch {}
    }, 500);
    st.timer.unref();
    globalThis.__skyPerf = st;
  }
  return globalThis.__skyPerf;
}
function perfRecord(sql: string, ms: number) {
  const key = sql.replace(/\s+/g, " ").trim().slice(0, 240);
  const st = perfState();
  const hit = st.stats.get(key);
  if (hit) {
    hit.n++;
    hit.ms += ms;
    if (ms > hit.max) hit.max = ms;
  } else st.stats.set(key, { sql: key, n: 1, ms, max: ms });
  st.dirty = true;
  if (ms >= (Number(process.env.PERF_SLOW_MS) || 50)) console.warn(`[perf-db] ${ms.toFixed(0)}ms ${key}`);
}

// ---- Cache invalidation hook: tell src/lib/memo.ts which tables a write touched --------------------------------------
const WRITE = /^\s*(?:insert|update|delete|replace|truncate|alter|drop|rename)\b/i;
const TABLE_REF = /\b(?:into|update|from|join|truncate(?:\s+table)?|table)\s+`?([a-z_][a-z0-9_]*)`?/gi;
const pendingWrites = new WeakMap<object, Set<string>>();
function writeTables(sql: string): string[] | null {
  if (!WRITE.test(sql)) return null;
  const out = new Set<string>();
  for (const m of sql.matchAll(TABLE_REF)) out.add(m[1]!.toLowerCase());
  return [...out];
}
function reportWrite(sql: string, conn: unknown) {
  const t = writeTables(sql);
  if (!t) return;
  if (conn === globalThis.__skyPool) noteWrites(t);
  else {
    let set = pendingWrites.get(conn as object);
    if (!set) pendingWrites.set(conn as object, (set = new Set()));
    for (const x of t) set.add(x); // a transaction: reported after COMMIT (see transaction())
  }
}

/** SELECT many rows. */
export async function query<T = Row>(sql: string, params: unknown[] = [], conn: Executor = pool()): Promise<T[]> {
  if (!PERF) {
    const [rows] = await conn.query(sql, params);
    reportWrite(sql, conn);
    return rows as T[];
  }
  const t0 = performance.now();
  try {
    const [rows] = await conn.query(sql, params);
    reportWrite(sql, conn);
    return rows as T[];
  } finally {
    perfRecord(sql, performance.now() - t0);
  }
}

/** SELECT one row (or null). */
export async function one<T = Row>(sql: string, params: unknown[] = [], conn: Executor = pool()): Promise<T | null> {
  const rows = await query<T>(sql, params, conn);
  return rows[0] ?? null;
}

/** INSERT / UPDATE / DELETE. Returns insertId + affectedRows. */
export async function exec(
  sql: string,
  params: unknown[] = [],
  conn: Executor = pool(),
): Promise<{ insertId: number; affectedRows: number }> {
  const t0 = PERF ? performance.now() : 0;
  const [res] = await conn.query(sql, params);
  if (PERF) perfRecord(sql, performance.now() - t0);
  reportWrite(sql, conn);
  const r = res as mysql.ResultSetHeader;
  return { insertId: r.insertId, affectedRows: r.affectedRows };
}

/** Run several statements atomically. Pass `conn` to query/one/exec inside the callback. */
export async function transaction<T>(fn: (conn: mysql.PoolConnection) => Promise<T>): Promise<T> {
  const conn = await pool().getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    const wrote = pendingWrites.get(conn);
    if (wrote) noteWrites([...wrote]);
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    pendingWrites.delete(conn);
    conn.release();
  }
}
