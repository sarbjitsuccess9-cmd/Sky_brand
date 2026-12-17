import { ipFromHeaders } from "@/lib/clientIp";
import "server-only";
import { createHash } from "node:crypto";
import { cookies, headers } from "next/headers";
import { decodeJwt } from "jose";
import { exec, one, query } from "@/lib/db";

// The session cookie is a stateless JWT. These helpers record each device that opens the member panel so the
// member can see them and sign them out. A revoked (or older than "sign out everywhere") cookie is turned away.

const COOKIE = "sky_session";

async function current() {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  let iat = 0;
  try {
    iat = Number(decodeJwt(token).iat ?? 0);
  } catch {
    return null;
  }
  return { key: createHash("sha256").update(token).digest("hex"), iat };
}

export async function currentSessionKey() {
  return (await current())?.key ?? null;
}

/** Call from the /network layout. Returns false when this device was signed out. */
export async function guardMemberSession(memberId: number): Promise<boolean> {
  const c = await current();
  if (!c) return true;
  const row = await one<{ id: number; member_id: number; revoked_at: string | null; stale: number }>(
    "SELECT id, member_id, revoked_at, last_seen_at < NOW() - INTERVAL 5 MINUTE AS stale FROM mlm_member_sessions WHERE session_key = ? LIMIT 1",
    [c.key],
  );
  if (row) {
    if (row.member_id !== memberId || row.revoked_at) return false;
    if (row.stale) await exec("UPDATE mlm_member_sessions SET last_seen_at = NOW() WHERE id = ?", [row.id]);
    return true;
  }
  const p = await one<{ after: number | null }>("SELECT UNIX_TIMESTAMP(sessions_valid_after) AS after FROM mlm_member_profiles WHERE member_id = ?", [memberId]);
  if (p?.after && c.iat < p.after) return false;
  const h = await headers();
  const ip = (ipFromHeaders((n) => h.get(n)) === "unknown" ? null : ipFromHeaders((n) => h.get(n)));
  await exec("INSERT IGNORE INTO mlm_member_sessions (member_id, session_key, user_agent, ip) VALUES (?, ?, ?, ?)", [
    memberId,
    c.key,
    (h.get("user-agent") ?? "").slice(0, 250) || null,
    ip,
  ]);
  return true;
}

export type DeviceRow = { id: number; label: string; ip: string | null; createdAt: string; lastSeenAt: string; current: boolean };

function label(ua: string | null) {
  if (!ua) return "Unknown device";
  const br = /Edg\//.test(ua) ? "Edge" : /OPR\/|Opera/.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Browser";
  const os = /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad|iOS/.test(ua) ? "iOS" : /Mac OS X/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "device";
  return `${br} on ${os}`;
}

export async function listDevices(memberId: number): Promise<DeviceRow[]> {
  const key = await currentSessionKey();
  const rows = await query<{ id: number; session_key: string; user_agent: string | null; ip: string | null; created_at: string; last_seen_at: string }>(
    "SELECT id, session_key, user_agent, ip, created_at, last_seen_at FROM mlm_member_sessions WHERE member_id = ? AND revoked_at IS NULL ORDER BY last_seen_at DESC LIMIT 12",
    [memberId],
  );
  return rows.map((r) => ({ id: r.id, label: label(r.user_agent), ip: r.ip, createdAt: r.created_at, lastSeenAt: r.last_seen_at, current: r.session_key === key }));
}

export async function revokeDevice(memberId: number, id: number) {
  await exec("UPDATE mlm_member_sessions SET revoked_at = NOW() WHERE id = ? AND member_id = ? AND revoked_at IS NULL", [id, memberId]);
}

/** Signs every device out except this one (and any cookie issued before now that isn't recorded yet). */
export async function revokeOtherDevices(memberId: number) {
  const key = await currentSessionKey();
  await exec(
    `INSERT INTO mlm_member_profiles (member_id, sessions_valid_after) VALUES (?, NOW())
     ON DUPLICATE KEY UPDATE sessions_valid_after = NOW()`,
    [memberId],
  );
  await exec("UPDATE mlm_member_sessions SET revoked_at = NOW() WHERE member_id = ? AND revoked_at IS NULL AND session_key <> ?", [memberId, key ?? ""]);
}
