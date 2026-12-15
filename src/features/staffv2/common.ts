import "server-only";
import { revalidatePath } from "next/cache";
import { exec, one } from "@/lib/db";
import { field } from "@/lib/utils";
import type { ActionResult } from "@/features/admin/types";
import { forgetRevocation } from "@/lib/sessionRevoke";
import { requirePermission } from "@/features/admin/access";
import { getStaffAccess } from "@/features/admin/rbac";
import { loadOrg, type OrgGraph, type OrgNode } from "./hierarchy";
import type { Action } from "@/features/admin/modules";

export const ok = (message: string, path = "/admin"): ActionResult => {
  revalidatePath(path, "layout");
  return { ok: true, message, ts: Date.now() };
};
export const fail = (message: string): ActionResult => ({ ok: false, message, ts: Date.now() });
export const int = (fd: FormData, name: string) => {
  const n = Number.parseInt(field(fd, name), 10);
  return Number.isFinite(n) ? n : 0;
};
export const num = (fd: FormData, name: string) => {
  const n = Number(field(fd, name).replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
};
export const csvList = (s: string) => [...new Set(s.split(",").map((x) => x.trim()).filter(Boolean))];
export const dateOr = (s: string): string | null => (/^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null);
export const dtOr = (s: string): string | null => (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(s) ? s.replace("T", " ").slice(0, 16) + ":00" : null);

/** Signed-in staff + the org graph, after the module permission check. Everything in staffv2 starts here. */
export async function actor(module: string, action: Action): Promise<{ uid: number; name: string; org: OrgGraph; me: OrgNode | undefined; isOwner: boolean }> {
  const s = await requirePermission(module, action);
  const a = await getStaffAccess();
  const org = await loadOrg();
  return { uid: s.uid, name: s.name, org, me: org.nodes.get(s.uid), isOwner: !!a?.isOwner };
}

/** May `uid` act on `target` (a different person): Owners always; otherwise strictly above them in the ladder / chain. */
export function mayManage(g: { uid: number; org: OrgGraph; isOwner: boolean }, target: number): string | null {
  if (target === g.uid) return "You can't do this to yourself.";
  const t = g.org.nodes.get(target);
  if (!t) return "That person isn't on the staff list.";
  if (g.isOwner) return t.isOwner && !g.org.nodes.get(g.uid)?.isOwner ? "Only an Owner can change an Owner." : null;
  if (t.isOwner) return "Only an Owner can do this to an Owner.";
  return g.org.isAbove(g.uid, target) ? null : "Only someone in a higher position (or the person's superior) can do this.";
}

/** Void every sign-in of a staff member issued before now (same table the User 360 "force sign-out" uses). */
export async function revokeStaffSessions(uid: number, byStaff: number | null, reason: string) {
  await exec(
    `INSERT INTO sky_session_revocations (user_role, user_id, revoked_before, reason, staff_id) VALUES ('admin', ?, NOW(), ?, ?)
     ON DUPLICATE KEY UPDATE revoked_before = NOW(), reason = VALUES(reason), staff_id = VALUES(staff_id), created_at = NOW()`,
    [uid, reason.slice(0, 190), byStaff],
  );
  forgetRevocation("admin", uid);
}

export async function staffName(uid: number | null | undefined): Promise<string> {
  if (!uid) return "";
  const u = await one<{ n: string }>("SELECT TRIM(CONCAT(firstname,' ',COALESCE(lastname,''))) AS n FROM users WHERE id = ?", [uid]).catch(() => null);
  return u?.n || `Staff #${uid}`;
}
export const firstName = (full: string) => (full.split(/\s+/)[0] ?? full) || "Staff";
