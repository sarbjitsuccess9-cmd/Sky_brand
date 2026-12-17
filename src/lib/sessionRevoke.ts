import "server-only";
import { one } from "./db";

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
