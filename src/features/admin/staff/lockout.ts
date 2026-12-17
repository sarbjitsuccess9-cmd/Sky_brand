import "server-only";
import { exec, one } from "@/lib/db";

// Progressive lock-out for staff sign-in (table sky_auth_lock, migration 120). Keys: "acct:<typed login>" and "ip:<address>".
// Below the threshold nothing happens. From the threshold on, every further failure doubles the wait: 1, 2, 4, 8 … minutes, capped at 24 h.
// (MySQL runs the SET list left to right, so locked_until is worked out from the OLD counters before they are bumped.)
// A good sign-in or a completed password reset clears the account key. Failures older than 6 h are forgotten.
// Unknown logins are counted too, so the lock cannot be used to find out which e-mails exist.
const THRESHOLD = { acct: 5, ip: 20 } as const;
const MAX_MIN = 24 * 60;

export type LockKind = keyof typeof THRESHOLD;
const keyOf = (kind: LockKind, v: string) => `${kind}:${v.toLowerCase().slice(0, 180)}`;

/** Minutes left on the lock for any of the keys, or 0. Fails open (0) when the table is not migrated yet. */
export async function lockedMinutes(pairs: [LockKind, string][]): Promise<number> {
  try {
    let worst = 0;
    for (const [kind, v] of pairs) {
      const r = await one<{ m: number }>("SELECT CEIL(TIMESTAMPDIFF(SECOND, NOW(), locked_until) / 60) AS m FROM sky_auth_lock WHERE k = ? AND locked_until > NOW()", [keyOf(kind, v)]);
      if (r && Number(r.m) > worst) worst = Number(r.m);
    }
    return worst;
  } catch {
    return 0;
  }
}

export async function recordFailure(kind: LockKind, v: string): Promise<void> {
  const k = keyOf(kind, v);
  const th = THRESHOLD[kind];
  try {
    await exec(
      `INSERT INTO sky_auth_lock (k, fails, last_fail_at) VALUES (?, 1, NOW())
       ON DUPLICATE KEY UPDATE
         locked_until = IF(IF(last_fail_at < NOW() - INTERVAL 6 HOUR, 1, fails + 1) >= ?,
           NOW() + INTERVAL LEAST(?, POW(2, LEAST(IF(last_fail_at < NOW() - INTERVAL 6 HOUR, 1, fails + 1) - ?, 11))) MINUTE, locked_until),
         fails = IF(last_fail_at < NOW() - INTERVAL 6 HOUR, 1, fails + 1),
         last_fail_at = NOW()`,
      [k, th, MAX_MIN, th],
    );
  } catch {
    /* table missing: sign-in still works, the rate limiter remains */
  }
}

export async function clearFailures(kind: LockKind, v: string): Promise<void> {
  try {
    await exec("DELETE FROM sky_auth_lock WHERE k = ?", [keyOf(kind, v)]);
  } catch {
    /* ignore */
  }
}

export const lockMessage = (m: number) => `Too many attempts. For your safety sign-in is paused — try again in ${m <= 1 ? "a minute" : `${m} minutes`}.`;
