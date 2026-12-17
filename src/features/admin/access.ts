import "server-only";
import { redirect } from "next/navigation";
import { env } from "@/lib/env";
import { requireRole, type Session } from "@/lib/session";
import { getStaffAccess, hasPerm } from "./rbac";
import type { Action } from "./modules";

/**
 * ADMIN PERMISSION CONTRACT — every admin page and admin server action calls this.
 *   page:   `await requirePermission("leads", "view")`      action: `await requirePermission("leads", "edit")`
 * Module keys are the strings in ADMIN_MODULES (the staff-role editor lists exactly these). A new admin feature adds its key there
 * (src/features/admin/modules.ts, re-exported here). The implementation lives in ./rbac.ts: Owner / "all" roles can do everything, other
 * roles get per-module view/edit/delete/export, per-person overrides refine that, suspended staff are refused.
 */
export type { Action, ModuleDef } from "./modules";
export { ADMIN_MODULES } from "./modules";

/** Does the signed-in staff member hold this permission? (false when not signed in as staff) */
export async function can(module: string, action: Action = "view"): Promise<boolean> {
  const a = await getStaffAccess();
  return a ? hasPerm(a, module, action) : false;
}

/** Guard for a page or server action: returns the session or redirects (to sign-in, or to a "no access" screen). */
export async function requirePermission(module: string, action: Action = "view"): Promise<Session> {
  const s = await requireRole("admin", "/admin");
  const a = await getStaffAccess();
  if (!a) return s;
  if (a.status !== "active") redirect(`${env.adminLoginPath}?blocked=${a.status}`);
  if (a.gate && !a.gate.ok) redirect(`/admin/signed-out?why=${a.gate.reason}`); // outside login hours / holiday / leave / network (STF)
  if (a.mustReset) redirect("/admin/account?reset=1");
  if (a.gate?.ok && a.gate.twofa === "overdue") redirect("/admin/account?twofa=1"); // 2-step is required and not set up yet: nothing else works until it is
  if (!hasPerm(a, module, action)) redirect(`/admin/forbidden?module=${encodeURIComponent(module)}&need=${action}`);
  return s;
}
