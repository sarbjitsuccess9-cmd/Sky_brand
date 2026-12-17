import "server-only";
import { exec, one } from "./db";

// Force-logout support (workstream CS). Staff can revoke every sign-in of an account from the 360 page: a row in
// sky_session_revocations says "tokens issued before this moment are void". getSession() asks here after verifying the JWT.
// Looked up at most once per account every few seconds (in-process cache), and a missing table never blocks sign-in.
const cache = new Map<string, { at: number; before: number | null }>();
const TTL = 5000;

export function forgetRevocation(role: string, uid: number) {
  cache.delete(`${role}:${uid}`);
}

/** `issuedAt` is the JWT `iat` in seconds. */
export async function sessionRevoked(role: string, uid: number, issuedAt: number | undefined): Promise<boolean> {
  const key = `${role}:${uid}`;
  const now = Date.now();
  let hit = cache.get(key);
  if (!hit || now - hit.at > TTL) {
    let before: number | null = null;
    try {
      const r = await one<{ b: number | null }>("SELECT UNIX_TIMESTAMP(revoked_before) AS b FROM sky_session_revocations WHERE user_role = ? AND user_id = ?", [role, uid]);
      before = r?.b ? Number(r.b) : null;
    } catch {
      before = null;
    }
    hit = { at: now, before };
    cache.set(key, hit);
    if (cache.size > 5000) {
      for (const [k, v] of cache) if (now - v.at > TTL) cache.delete(k);
      if (cache.size > 5000) cache.clear(); // hard cap: never grow without bound
    }
  }
  return hit.before !== null && (issuedAt ?? 0) <= hit.before;
}

/**
 * Void every sign-in of an account (any role) issued before now — used after a password change/reset and by "log out everywhere".
 * `keepNewest` backdates the cut by one second so the caller can immediately issue a fresh session for the person who just changed their password.
 */
export async function revokeSessionsFor(role: string, uid: number, o: { by?: number | null; reason?: string; keepNewest?: boolean } = {}) {
  await exec(
    `INSERT INTO sky_session_revocations (user_role, user_id, revoked_before, reason, staff_id)
     VALUES (?, ?, NOW() - INTERVAL ? SECOND, ?, ?)
     ON DUPLICATE KEY UPDATE revoked_before = VALUES(revoked_before), reason = VALUES(reason), staff_id = VALUES(staff_id), created_at = NOW()`,
    [role, uid, o.keepNewest ? 1 : 0, (o.reason ?? "Sessions revoked").slice(0, 190), o.by ?? null],
  );
  forgetRevocation(role, uid);
}
