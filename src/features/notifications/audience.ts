import "server-only";
import { one, query } from "@/lib/db";
import { AUDIENCE_ROLES, type SegmentFilter } from "./types";
import { activeStaffSql } from "@/features/admin/staff/legacy";

// Who can a broadcast reach? One definition per member table (id, active rule, optional state / plan / last-sign-in columns).
type Def = { table: string; active: string; state?: string; plan?: string; last?: string };
const DEFS: Record<string, Def> = {
  customer: { table: "client_list", active: "status = 1 AND delete_flag = 0" },
  entrepreneur: { table: "eb_vendor_list", active: "is_active = 1", state: "business_state", plan: "sky_plan", last: "last_login_at" },
  vendor: { table: "vendor_list", active: "status = 1 AND delete_flag = 0" },
  retailer: { table: "b_vendor_list", active: "is_active = 1", state: "company_state", plan: "subscription_type", last: "last_login_at" },
  network: { table: "m_vendor_list", active: "is_active = 1 AND is_blocked = 0", state: "state", last: "last_login_at" },
  franchise: { table: "f_distributor_list", active: "is_active = 1", state: "outlet_state", plan: "subscription_plan", last: "last_login_at" },
  pro: { table: "sky_pros", active: "status IN ('pending','verified') AND deleted_at IS NULL", state: "state", plan: "plan_key", last: "last_login_at" },
  admin: { table: "users", active: `${activeStaffSql("")}`, last: "last_login" },
};

export const cleanSegment = (s: Partial<SegmentFilter> | null | undefined): SegmentFilter => ({
  roles: (s?.roles ?? []).filter((r) => DEFS[r]),
  plans: (s?.plans ?? []).map((x) => String(x).trim().toLowerCase()).filter(Boolean).slice(0, 20),
  states: (s?.states ?? []).map((x) => String(x).trim()).filter(Boolean).slice(0, 40),
  activeWithinDays: s?.activeWithinDays && s.activeWithinDays > 0 ? Math.min(Math.round(s.activeWithinDays), 3650) : undefined,
  inactiveDays: s?.inactiveDays && s.inactiveDays > 0 ? Math.min(Math.round(s.inactiveDays), 3650) : undefined,
});

/** SQL fragments for one role, or null when the filters cannot match that member type (e.g. a state filter for customers). */
function where(role: string, seg: SegmentFilter): { sql: string; params: unknown[] } | null {
  const d = DEFS[role];
  if (!d) return null;
  const parts = [d.active];
  const params: unknown[] = [];
  if (seg.plans?.length) {
    if (!d.plan) return null;
    parts.push(`LOWER(${d.plan}) IN (?)`);
    params.push(seg.plans);
  }
  if (seg.states?.length) {
    if (!d.state) return null;
    parts.push(`LOWER(TRIM(${d.state})) IN (?)`);
    params.push(seg.states.map((s) => s.toLowerCase()));
  }
  if (seg.activeWithinDays) {
    if (!d.last) return null;
    parts.push(`${d.last} >= NOW() - INTERVAL ? DAY`);
    params.push(seg.activeWithinDays);
  }
  if (seg.inactiveDays && d.last) {
    parts.push(`(${d.last} IS NULL OR ${d.last} < NOW() - INTERVAL ? DAY)`);
    params.push(seg.inactiveDays);
  }
  return { sql: parts.join(" AND "), params };
}

export async function countAudience(segIn: Partial<SegmentFilter>): Promise<{ total: number; byRole: Record<string, number> }> {
  const seg = cleanSegment(segIn);
  const byRole: Record<string, number> = {};
  let total = 0;
  for (const role of seg.roles) {
    const w = where(role, seg);
    if (!w) { byRole[role] = 0; continue; }
    const r = await one<{ n: number }>(`SELECT COUNT(*) AS n FROM ${DEFS[role]!.table} WHERE ${w.sql}`, w.params).catch(() => null);
    byRole[role] = Number(r?.n ?? 0);
    total += byRole[role]!;
  }
  return { total, byRole };
}

/** Next `limit` recipients after the cursor (role order = AUDIENCE_ROLES order, then id). */
export async function nextRecipients(segIn: Partial<SegmentFilter>, cursor: { role: string | null; id: number }, limit: number): Promise<{ role: string; id: number }[]> {
  const seg = cleanSegment(segIn);
  const order = AUDIENCE_ROLES.map((r) => r.role).filter((r) => seg.roles.includes(r));
  const start = cursor.role ? Math.max(order.indexOf(cursor.role), 0) : 0;
  const out: { role: string; id: number }[] = [];
  for (let i = start; i < order.length && out.length < limit; i++) {
    const role = order[i]!;
    const w = where(role, seg);
    if (!w) continue;
    const after = cursor.role === role ? cursor.id : 0;
    const rows = await query<{ id: number }>(`SELECT id FROM ${DEFS[role]!.table} WHERE ${w.sql} AND id > ? ORDER BY id LIMIT ?`, [...w.params, after, limit - out.length]);
    for (const r of rows) out.push({ role, id: Number(r.id) });
  }
  return out;
}

/** Values for the composer's pickers. */
export async function segmentOptions(): Promise<{ states: string[]; plans: string[] }> {
  const states = new Set<string>();
  for (const [role, col] of [["entrepreneur", "business_state"], ["retailer", "company_state"], ["network", "state"], ["franchise", "outlet_state"]] as const) {
    const rows = await query<{ s: string }>(`SELECT DISTINCT TRIM(${col}) AS s FROM ${DEFS[role]!.table} WHERE ${col} IS NOT NULL AND TRIM(${col}) <> '' LIMIT 100`).catch(() => []);
    for (const r of rows) states.add(r.s);
  }
  const plans = new Set<string>();
  for (const [role, col] of [["entrepreneur", "sky_plan"], ["retailer", "subscription_type"], ["franchise", "subscription_plan"]] as const) {
    const rows = await query<{ s: string }>(`SELECT DISTINCT LOWER(TRIM(${col})) AS s FROM ${DEFS[role]!.table} WHERE ${col} IS NOT NULL AND TRIM(${col}) <> '' LIMIT 50`).catch(() => []);
    for (const r of rows) plans.add(r.s);
  }
  return { states: [...states].sort((a, b) => a.localeCompare(b)), plans: [...plans].sort() };
}
