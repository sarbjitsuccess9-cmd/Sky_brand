import "server-only";
import mysql from "mysql2/promise";
import { env } from "./env";

// One connection pool for the whole app. Works like PDO in PHP:
//   const rows = await query<Product>("SELECT * FROM product_list WHERE id = ?", [id]);
// Always pass values through the `params` array (the `?` placeholders) — never build SQL with string concatenation.

declare global {
  var __skyPool: mysql.Pool | undefined;
}

function createPool() {
  return mysql.createPool({
    ...env.db,
    waitForConnections: true,
    connectionLimit: 10,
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

/** SELECT many rows. */
export async function query<T = Row>(sql: string, params: unknown[] = [], conn: Executor = pool()): Promise<T[]> {
  const [rows] = await conn.query(sql, params);
  return rows as T[];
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
  const [res] = await conn.query(sql, params);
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
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}
