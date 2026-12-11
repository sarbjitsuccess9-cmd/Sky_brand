import "server-only";
import { exec, one } from "@/lib/db";
import { getSession } from "@/lib/session";
import { clientIp } from "@/lib/rateLimit";
import { requirePermission } from "@/features/admin/access";
import { audit } from "@/features/admin/audit";
import type { UserRole } from "./roles";

/**
 * Audit bridge for the 360 console. Every admin write on a person and every sensitive reveal goes through here.
 * It writes to `sky_user_admin_log` (owned by CS, migration 083) and is shown on the "Admin trail" tab of the person.
 * It ALSO calls RB's `audit()` (src/features/admin/audit.ts) so /admin/audit shows the same trail (module "users360").
 * It throws when the row cannot be written, so a reveal never happens without its audit line. Never pass the revealed value in `detail`.
 */
export type AuditInput = { action: string; role: UserRole | string; id: number; field?: string; reason?: string; detail?: unknown };

export async function csAudit(a: AuditInput): Promise<void> {
  const s = await getSession();
  if (!s || s.role !== "admin") throw new Error("Staff only");
  let ip = "";
  try {
    ip = await clientIp();
  } catch {
    ip = "";
  }
  await exec(
    "INSERT INTO sky_user_admin_log (staff_id, staff_name, action, target_role, target_id, field, reason, detail, ip) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [s.uid, (s.name || s.email || "Staff").slice(0, 120), a.action.slice(0, 40), String(a.role).slice(0, 20), a.id, a.field?.slice(0, 60) ?? null, a.reason?.slice(0, 300) ?? null, a.detail === undefined ? null : JSON.stringify(a.detail).slice(0, 4000), ip.slice(0, 45) || null],
  );
  await audit({ action: `users360.${a.action}`, module: "users360", targetType: String(a.role), targetId: a.id, detail: [a.field, a.reason].filter(Boolean).join(" — ") || undefined });
}

/** Opening a recorded business conversation is itself audited (once per staff member per thread per 10 minutes). */
export async function logChatView(role: UserRole, id: number, threadId: number) {
  const s = await requirePermission("users360", "view");
  const recent = await one(
    "SELECT id FROM sky_user_admin_log WHERE staff_id = ? AND action = 'view_chat' AND target_role = ? AND target_id = ? AND field = ? AND created_at > NOW() - INTERVAL 10 MINUTE LIMIT 1",
    [s.uid, role, id, `thread:${threadId}`]);
  if (!recent) await csAudit({ action: "view_chat", role, id, field: `thread:${threadId}`, reason: "Reviewed recorded conversation" });
}
