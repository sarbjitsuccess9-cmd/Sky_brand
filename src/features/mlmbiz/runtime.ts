import "server-only";
import { exec, query, transaction } from "@/lib/db";
import type { Q } from "./engine/persist";

/** Runs fn inside one DB transaction with the engine's tiny query interface. */
export function tx<T>(fn: (q: Q) => Promise<T>): Promise<T> {
  return transaction((conn) => fn({ q: <R,>(sql: string, p: unknown[] = []) => query<R>(sql, p, conn), x: (sql: string, p: unknown[] = []) => exec(sql, p, conn) }));
}
