import "server-only";
import { createHash } from "node:crypto";
import { exec, one } from "@/lib/db";
import { allow } from "@/lib/rateLimit";
import { getSession } from "@/lib/session";
import { getSetting } from "@/lib/settings";
import { BOT, entityOf, parseUA } from "./ua";

// Sessions & page views (migration 083). Privacy by design: no IP stored (salted hash only), no query strings, no form values,
// no staff, nothing when the browser sends Do-Not-Track / Global Privacy Control or the visitor set `sky_notrack`, and an
// admin switch (settings.track_enabled = 0) turns the whole thing off. Rows older than `track_retention_days` (default 180) are purged.

export type TrackIn =
  | { t: "pv"; path: string; ref?: string; utm?: { source?: string; medium?: string; campaign?: string } }
  | { t: "dur"; pv: number; ms: number };
export type TrackCtx = { sid: string | null; ip: string; ua: string; dnt: boolean; optOut: boolean; geo: { country?: string; region?: string; city?: string } };
export type TrackOut = { ok: boolean; tracked: boolean; sid?: string; pv?: number };

const SESSION_GAP_MIN = 30;
const SKIP = /^\/(admin|api|_next|uploads|media|i\/|og\/|legacy|offline|sitemap|robots|llms|\.well-known)/;
const SID = /^[a-f0-9]{24}$/;
let enabledAt = 0;
let enabledVal = true;

async function trackingOn() {
  if (Date.now() - enabledAt < 30_000) return enabledVal;
  enabledAt = Date.now();
  enabledVal = (await getSetting("track_enabled", "1").catch(() => "1")) !== "0";
  return enabledVal;
}
const salt = () => process.env.SESSION_SECRET || "dev-only-insecure-secret-change-me";
export const ipHash = (ip: string) => createHash("sha256").update(`${salt()}|${ip}`).digest("hex").slice(0, 16);
const clip = (v: unknown, n: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, n) : null);

function refHost(ref: string | undefined, own: string | null): string | null {
  if (!ref) return null;
  try {
    const h = new URL(ref).host.replace(/^www\./, "");
    return own && h === own ? null : h.slice(0, 120);
  } catch {
    return null;
  }
}

export async function recordTrack(b: TrackIn, ctx: TrackCtx, ownHost: string | null): Promise<TrackOut & { newSid?: string }> {
  const off: TrackOut = { ok: true, tracked: false };
  if (ctx.dnt || ctx.optOut || !ctx.ua || BOT.test(ctx.ua) || !(await trackingOn())) return off;
  if (!allow(`cs-trk:${ctx.ip}`, 90, 60_000)) return off;

  if (b.t === "dur") {
    if (!ctx.sid || !SID.test(ctx.sid)) return off;
    const ms = Math.max(0, Math.min(30 * 60_000, Math.round(Number(b.ms) || 0)));
    if (!ms || !Number.isInteger(b.pv)) return off;
    const r = await exec(
      "UPDATE sky_page_views v JOIN sky_sessions s ON s.id = v.session_id SET v.duration_ms = ? WHERE v.id = ? AND s.sid = ? AND v.duration_ms = 0",
      [ms, b.pv, ctx.sid]);
    if (r.affectedRows) await exec("UPDATE sky_sessions SET total_ms = total_ms + ?, last_seen = NOW() WHERE sid = ?", [ms, ctx.sid]);
    return { ok: true, tracked: r.affectedRows > 0, sid: ctx.sid };
  }

  const path = typeof b.path === "string" && b.path.startsWith("/") ? b.path.split(/[?#]/)[0]!.slice(0, 255) : null;
  if (!path || SKIP.test(path)) return off;
  const me = await getSession();
  if (me?.role === "admin") return off; // staff browsing is not customer activity
  const role = me?.role ?? null;
  const uid = me?.uid ?? null;

  let row: { id: number; user_role: string | null; user_id: number | null } | null = null;
  if (ctx.sid && SID.test(ctx.sid)) {
    row = await one("SELECT id, user_role, user_id FROM sky_sessions WHERE sid = ? AND last_seen > NOW() - INTERVAL ? MINUTE", [ctx.sid, SESSION_GAP_MIN]);
    if (row && row.user_id && uid && (row.user_role !== role || Number(row.user_id) !== uid)) row = null; // someone else signed in on this browser
  }
  let sid = ctx.sid && row ? ctx.sid : null;
  let sessionId = row?.id ?? 0;
  if (!row) {
    const { randomBytes } = await import("node:crypto");
    sid = randomBytes(12).toString("hex");
    const ua = parseUA(ctx.ua);
    const utm = b.utm ?? {};
    const ins = await exec(
      `INSERT INTO sky_sessions (sid, user_role, user_id, device, browser, os, ip_hash, country, region, city, referrer, landing, utm_source, utm_medium, utm_campaign)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [sid, role, uid, ua.device, ua.browser, ua.os, ipHash(ctx.ip), clip(ctx.geo.country, 2)?.toUpperCase() ?? null, clip(ctx.geo.region, 80), clip(ctx.geo.city, 80), refHost(b.ref, ownHost), path, clip(utm.source, 80), clip(utm.medium, 80), clip(utm.campaign, 80)]);
    sessionId = ins.insertId;
  } else if (!row.user_id && uid && role) {
    await exec("UPDATE sky_sessions SET user_role = ?, user_id = ? WHERE id = ?", [role, uid, sessionId]);
    await exec("UPDATE sky_page_views SET user_role = ?, user_id = ? WHERE session_id = ? AND user_id IS NULL", [role, uid, sessionId]);
  }

  // The same page twice within 2 s (double mount, quick refresh) counts once.
  const last = await one<{ id: number; path: string }>("SELECT id, path FROM sky_page_views WHERE session_id = ? AND viewed_at > NOW() - INTERVAL 2 SECOND ORDER BY id DESC LIMIT 1", [sessionId]);
  if (last && last.path === path) return { ok: true, tracked: true, sid: sid!, pv: last.id, newSid: row ? undefined : sid! };
  const ent = entityOf(path);
  const ins = await exec("INSERT INTO sky_page_views (session_id, user_role, user_id, path, entity_type, entity_id) VALUES (?, ?, ?, ?, ?, ?)", [sessionId, role, uid, path, ent?.type ?? null, ent?.id ?? null]);
  await exec("UPDATE sky_sessions SET page_count = page_count + 1, last_seen = NOW() WHERE id = ?", [sessionId]);
  maybePurge();
  return { ok: true, tracked: true, sid: sid!, pv: ins.insertId, newSid: row ? undefined : sid! };
}

/* ── Retention ──────────────────────────────────────────────────────────────────────────────── */
let lastPurge = 0;
function maybePurge() {
  if (Date.now() - lastPurge < 6 * 3600_000) return;
  lastPurge = Date.now();
  void purgeTracking().catch(() => undefined);
}

/** Deletes sessions / page views older than the retention window (default 180 days). Safe to run any time; also run by scripts/cs-retention.mjs. */
export async function purgeTracking(days?: number): Promise<{ views: number; sessions: number; days: number }> {
  const keep = Math.max(30, Math.min(730, days ?? (Number(await getSetting("track_retention_days", "180")) || 180)));
  const v = await exec("DELETE FROM sky_page_views WHERE viewed_at < NOW() - INTERVAL ? DAY", [keep]);
  const s = await exec("DELETE FROM sky_sessions WHERE last_seen < NOW() - INTERVAL ? DAY", [keep]);
  await exec("DELETE FROM sky_view_hits WHERE created_at < NOW() - INTERVAL ? DAY AND kind <> 'view'", [Math.max(keep, 90)]).catch(() => undefined);
  return { views: v.affectedRows, sessions: s.affectedRows, days: keep };
}
