import "server-only";
import { headers } from "next/headers";
import { ipFromHeaders } from "@/lib/clientIp";
import { exec, query } from "@/lib/db";
import { getSession } from "@/lib/session";
import { getStaffAccess } from "./rbac";

/**
 * AUDIT TRAIL — "who did what". Call after an admin write; it reads the signed-in staff member itself and never throws.
 *   await audit({ action: "plan.change", module: "entrepreneurs", targetType: "entrepreneur", targetId: id, detail: "spark → ignite", before: {plan:"spark"}, after: {plan:"ignite"} });
 * Short form: `await audit("order.status", "order:42", "Shipped")`.
 * Never put secrets (passwords, Aadhaar/PAN, bank numbers, keys) in before/after/detail — log that something changed, not the value.
 */
export type AuditInput = {
  action: string;
  module?: string;
  targetType?: string;
  targetId?: string | number | null;
  detail?: string;
  before?: unknown;
  after?: unknown;
};

const clip = (s: string | null | undefined, n: number) => (s ? (s.length > n ? `${s.slice(0, n - 1)}…` : s) : null);
const json = (v: unknown) => {
  if (v === undefined || v === null) return null;
  try {
    return clip(JSON.stringify(v), 60_000);
  } catch {
    return null;
  }
};

async function reqMeta() {
  try {
    const h = await headers();
    return { ip: clip(ipFromHeaders((n) => h.get(n)), 45), ua: clip(h.get("user-agent"), 255) };
  } catch {
    return { ip: null, ua: null };
  }
}

export function audit(input: AuditInput): Promise<void>;
export function audit(action: string, target?: string, detail?: string): Promise<void>;
export async function audit(a: AuditInput | string, target?: string, detail?: string): Promise<void> {
  try {
    const i: AuditInput = typeof a === "string" ? { action: a, detail } : a;
    let targetType = i.targetType;
    let targetId = i.targetId;
    if (typeof a === "string" && target) {
      const [t, ...rest] = target.split(":");
      if (rest.length) {
        targetType = t;
        targetId = rest.join(":");
      } else targetType = target;
    }
    const s = await getSession();
    const acc = s?.role === "admin" ? await getStaffAccess() : null;
    const { ip, ua } = await reqMeta();
    await exec(
      `INSERT INTO sky_audit_log (staff_id, staff_name, staff_email, role_name, action, module, target_type, target_id, detail, before_json, after_json, ip, user_agent)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        s?.role === "admin" ? s.uid : null, clip(s?.name, 160), clip(s?.email, 190), clip(acc?.roleName, 80),
        clip(i.action, 80), clip(i.module, 40), clip(targetType, 40), targetId == null ? null : clip(String(targetId), 64),
        clip(i.detail, 500), json(i.before), json(i.after), ip, ua,
      ],
    );
  } catch (e) {
    console.warn("[audit] could not write entry:", e instanceof Error ? e.message : e);
  }
}

/** For events that happen before/without a session (failed sign-in, invite accepted). */
export async function auditAs(actor: { id: number | null; name?: string; email?: string; role?: string }, i: AuditInput): Promise<void> {
  try {
    const { ip, ua } = await reqMeta();
    await exec(
      `INSERT INTO sky_audit_log (staff_id, staff_name, staff_email, role_name, action, module, target_type, target_id, detail, before_json, after_json, ip, user_agent)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        actor.id, clip(actor.name, 160), clip(actor.email, 190), clip(actor.role, 80), clip(i.action, 80), clip(i.module, 40), clip(i.targetType, 40),
        i.targetId == null ? null : clip(String(i.targetId), 64), clip(i.detail, 500), json(i.before), json(i.after), ip, ua,
      ],
    );
  } catch (e) {
    console.warn("[audit] could not write entry:", e instanceof Error ? e.message : e);
  }
}

/* ── reads (viewer) ───────────────────────────────────────────────────────────── */
export type AuditRow = {
  id: number; staff_id: number | null; staff_name: string | null; staff_email: string | null; role_name: string | null; action: string; module: string | null;
  target_type: string | null; target_id: string | null; detail: string | null; before_json: string | null; after_json: string | null; ip: string | null; user_agent: string | null; created_at: string;
};
export type AuditFilters = { staff?: number; module?: string; action?: string; q?: string; from?: string; to?: string; target?: string };

function where(f: AuditFilters) {
  const w: string[] = [];
  const p: unknown[] = [];
  if (f.staff) { w.push("staff_id = ?"); p.push(f.staff); }
  if (f.module) { w.push("module = ?"); p.push(f.module); }
  if (f.action) { w.push("action LIKE ?"); p.push(`${f.action}%`); }
  if (f.target) {
    const [t, id] = f.target.split(":");
    w.push("target_type = ?"); p.push(t);
    if (id) { w.push("target_id = ?"); p.push(id); }
  }
  if (f.from && /^\d{4}-\d{2}-\d{2}$/.test(f.from)) { w.push("created_at >= ?"); p.push(f.from); }
  if (f.to && /^\d{4}-\d{2}-\d{2}$/.test(f.to)) { w.push("created_at < ? + INTERVAL 1 DAY"); p.push(f.to); }
  if (f.q) {
    w.push("(detail LIKE ? OR action LIKE ? OR staff_name LIKE ? OR target_id LIKE ?)");
    const like = `%${f.q}%`;
    p.push(like, like, like, like);
  }
  return { sql: w.length ? `WHERE ${w.join(" AND ")}` : "", params: p };
}

export async function listAudit(f: AuditFilters, page: number, pageSize: number): Promise<{ rows: AuditRow[]; total: number }> {
  const { sql, params } = where(f);
  const [rows, c] = await Promise.all([
    query<AuditRow>(`SELECT * FROM sky_audit_log ${sql} ORDER BY id DESC LIMIT ? OFFSET ?`, [...params, pageSize, (page - 1) * pageSize]),
    query<{ n: number }>(`SELECT COUNT(*) AS n FROM sky_audit_log ${sql}`, params),
  ]);
  return { rows, total: Number(c[0]?.n ?? 0) };
}

export async function exportAudit(f: AuditFilters, limit = 5000): Promise<AuditRow[]> {
  const { sql, params } = where(f);
  return query<AuditRow>(`SELECT * FROM sky_audit_log ${sql} ORDER BY id DESC LIMIT ?`, [...params, limit]);
}

export async function auditActions(): Promise<string[]> {
  return (await query<{ a: string }>("SELECT DISTINCT SUBSTRING_INDEX(action, '.', 1) AS a FROM sky_audit_log ORDER BY a")).map((r) => r.a);
}
