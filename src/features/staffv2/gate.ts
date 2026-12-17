import "server-only";
import { headers } from "next/headers";
import { ipFromHeaders } from "@/lib/clientIp";
import { query, one } from "@/lib/db";
import { istParts, decideHours, ipMatches, fmtMin, type IstParts } from "./time";
import { settingNum, settingOn } from "./settings";
import { totpEnabled } from "./totp";

/**
 * "May this staff member be in the console right now, from here?" — used at sign-in AND on every admin request (so a 30-day cookie cannot outlive a shift).
 * Exempt: Owners, anyone with break-glass access, and everyone while the master switch (`hours_enforce`) is off.
 * Scope order for hours and IP rules: staff → type → position → role → default; the first scope that has rows decides.
 */
export type Gate =
  | { ok: true; restricted: boolean; endMin: number | null; minutesLeft: number | null; twofa: "ok" | "setup" | "overdue"; twofaDaysLeft: number | null }
  | { ok: false; reason: "outside_hours" | "holiday" | "on_leave" | "ip_blocked"; detail?: string };

type Ctx = { full: number; is_owner: number; role_id: number | null; position_id: number | null; type_id: number | null; office_id: number | null; req2fa: number | null; org_at: string | null; pos_rank: number | null };

async function loadCtx(uid: number): Promise<Ctx | null> {
  return one<Ctx>(
    `SELECT COALESCE(p.is_owner,0) AS is_owner, COALESCE(r.is_all,0) AS full, p.role_id, o.position_id, o.type_id, o.office_id, ps.requires_2fa AS req2fa, o.updated_at AS org_at, ps.rank_level AS pos_rank
     FROM sky_staff_profiles p LEFT JOIN sky_admin_roles r ON r.id = p.role_id LEFT JOIN sky_staff_org o ON o.user_id = p.user_id LEFT JOIN sky_positions ps ON ps.id = o.position_id WHERE p.user_id = ?`,
    [uid],
  ).catch(() => null);
}

/** The weekly hour windows that apply to a person (staff → type → position → role → default scope), or null when nothing restricts them. */
export async function weeklyRulesFor(uid: number): Promise<{ weekday: number; start: number; end: number }[] | null> {
  const ctx = await loadCtx(uid);
  if (!ctx) return null;
  const scopes: [string, number][] = [["staff", uid], ["type", ctx.type_id ?? -1], ["position", ctx.position_id ?? -1], ["role", ctx.role_id ?? -1], ["default", 0]];
  const rows = await query<{ scope: string; weekday: number; start_min: number; end_min: number }>(
    `SELECT scope, weekday, start_min, end_min FROM sky_staff_hours WHERE ${scopes.map(() => "(scope = ? AND scope_id = ?)").join(" OR ")}`, scopes.flat(),
  ).catch(() => []);
  for (const [s] of scopes) {
    const rs = rows.filter((r) => r.scope === s);
    if (rs.length) return rs.map((r) => ({ weekday: r.weekday, start: r.start_min, end: r.end_min }));
  }
  return null;
}

const memo = new Map<string, { at: number; g: Gate }>();
export const forgetGate = () => memo.clear();

export async function evaluateGate(uid: number, ipIn: string | null, now: IstParts = istParts()): Promise<Gate> {
  const key = `${uid}|${ipIn ?? ""}|${now.minutes}`;
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < 8000) return hit.g;
  const g = await compute(uid, ipIn ?? "127.0.0.1", now);
  memo.set(key, { at: Date.now(), g });
  if (memo.size > 400) memo.clear();
  return g;
}

async function compute(uid: number, ip: string, now: IstParts): Promise<Gate> {
  const ctx = await loadCtx(uid);
  if (!ctx) return { ok: true, restricted: false, endMin: null, minutesLeft: null, twofa: "ok", twofaDaysLeft: null }; // legacy admin without a profile
  // 2-step state (applies to owners too)
  let twofa: "ok" | "setup" | "overdue" = "ok";
  let twofaDaysLeft: number | null = null;
  // Full-access staff (Owners, Super admins) must always use two-step sign-in, no grace days: in production (or ADMIN_REQUIRE_2FA=1; off with =0).
  const fullAccess = (ctx.is_owner === 1 || ctx.full === 1) && ((process.env.ADMIN_REQUIRE_2FA ?? (process.env.NODE_ENV === "production" ? "1" : "0")) === "1");
  if (fullAccess && !(await totpEnabled(uid))) {
    twofa = "overdue";
    twofaDaysLeft = 0;
  } else if (ctx.req2fa === 1 && !(await totpEnabled(uid))) {
    const grace = await settingNum("twofa_grace_days");
    const since = ctx.org_at ? new Date(ctx.org_at.replace(" ", "T")).getTime() : Date.now();
    twofaDaysLeft = Math.max(0, Math.ceil(grace - (Date.now() - since) / 86400000));
    twofa = twofaDaysLeft > 0 ? "setup" : "overdue";
  }
  const open = { ok: true as const, restricted: false, endMin: null, minutesLeft: null, twofa, twofaDaysLeft };
  if (ctx.is_owner === 1 || !(await settingOn("hours_enforce"))) return open;
  const bg = await one("SELECT id FROM sky_break_glass WHERE user_id = ? AND ended_at IS NULL AND expires_at > NOW()", [uid]).catch(() => null);
  if (bg) return open;

  // IP rules
  const scopes: [string, number][] = [["staff", uid], ["type", ctx.type_id ?? -1], ["position", ctx.position_id ?? -1], ["role", ctx.role_id ?? -1], ["default", 0]];
  const cond = scopes.map(() => "(scope = ? AND scope_id = ?)").join(" OR ");
  const flat = scopes.flat();
  const ipRules = await query<{ scope: string; pattern: string }>(`SELECT scope, pattern FROM sky_staff_ip_rules WHERE ${cond}`, flat).catch(() => []);
  for (const [s] of scopes) {
    const rs = ipRules.filter((r) => r.scope === s);
    if (rs.length) {
      if (!rs.some((r) => ipMatches(ip, r.pattern))) return { ok: false, reason: "ip_blocked" };
      break;
    }
  }

  // hours
  const hours = await query<{ scope: string; weekday: number; start_min: number; end_min: number }>(`SELECT scope, weekday, start_min, end_min FROM sky_staff_hours WHERE ${cond}`, flat).catch(() => []);
  let weekly: { weekday: number; start: number; end: number }[] | null = null;
  for (const [s] of scopes) {
    const rs = hours.filter((r) => r.scope === s);
    if (rs.length) { weekly = rs.map((r) => ({ weekday: r.weekday, start: r.start_min, end: r.end_min })); break; }
  }
  const [roster, hol, leave, pass] = await Promise.all([
    query<{ s: number; e: number }>("SELECT start_min AS s, end_min AS e FROM sky_staff_shifts WHERE user_id = ? AND shift_date = ?", [uid, now.date]).catch(() => []),
    one<{ name: string }>("SELECT name FROM sky_holidays WHERE holiday_date = ? AND office_id IN (0, ?) LIMIT 1", [now.date, ctx.office_id ?? 0]).catch(() => null),
    one("SELECT id FROM sky_staff_leave WHERE user_id = ? AND status = 'approved' AND ? BETWEEN from_date AND to_date", [uid, now.date]).catch(() => null),
    one("SELECT id FROM sky_staff_hour_passes WHERE user_id = ? AND revoked_at IS NULL AND from_at <= NOW() AND until_at > NOW()", [uid]).catch(() => null),
  ]);
  const d = decideHours({ weekly, roster: roster.map((r) => ({ start: r.s, end: r.e })), holiday: hol?.name ?? null, onLeave: !!leave, pass: !!pass, exempt: false }, now);
  if (!d.ok) return { ok: false, reason: d.reason, detail: d.reason === "holiday" ? hol?.name : d.nextStart != null ? `Next shift starts at ${fmtMin(d.nextStart)}` : undefined };
  return { ok: true, restricted: d.restricted, endMin: d.endMin, minutesLeft: d.minutesLeft, twofa, twofaDaysLeft };
}

/** The caller's IP and browser as the proxy reports them (null outside a request). */
export async function requestMeta() {
  try {
    const h = await headers();
    const ip = ipFromHeaders((n) => h.get(n));
    return { ip: ip === "unknown" ? null : ip, ua: (h.get("user-agent") ?? "").slice(0, 255) || null };
  } catch {
    return { ip: null, ua: null };
  }
}
