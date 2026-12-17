import "server-only";
import { query, transaction } from "@/lib/db";
import { env } from "@/lib/env";

// Cross-instance mutex for scheduled work (MariaDB/MySQL GET_LOCK). When two app copies run the same cron endpoint at the
// same moment, only one gets the lock; the other returns { ran: false } straight away. The lock belongs to a database
// connection, so it is released automatically if this process dies mid-run.
export type LockResult<T> = { ran: true; value: T } | { ran: false };

export async function withDbLock<T>(name: string, fn: () => Promise<T>): Promise<LockResult<T>> {
  const lockName = `sky:${env.db.database}:${name}`.slice(0, 64);
  return transaction(async (conn) => {
    let got = 0;
    try {
      got = Number((await query<{ got: number | null }>("SELECT GET_LOCK(?, 0) AS got", [lockName], conn))[0]?.got ?? 0);
    } catch {
      got = 1; // locking unavailable: behave exactly like a single instance
    }
    if (got !== 1) return { ran: false } as LockResult<T>;
    try {
      return { ran: true, value: await fn() } as LockResult<T>;
    } finally {
      await query("SELECT RELEASE_LOCK(?)", [lockName], conn).catch(() => undefined);
    }
  });
}
