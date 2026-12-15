import "server-only";
import { exec, one } from "@/lib/db";
import { auditAs } from "@/features/admin/audit";
import { isAdminType } from "@/features/admin/staff/legacy";

/**
 * Legacy `users` rows have no sky_staff_profiles row. Create one the first time we meet them:
 *   user_type that means "administrator" → Owner-level profile (that is what such rows could always do);
 *   anything else ('Staff', 'manager' …)  → least privilege: the Read-only analyst role, flagged for review.
 * Idempotent and never throws (a missing table just means RBAC is not migrated yet).
 */
export async function ensureStaffProfile(uid: number): Promise<{ created: boolean; owner: boolean } | null> {
  try {
    if (await one("SELECT user_id FROM sky_staff_profiles WHERE user_id = ?", [uid])) return { created: false, owner: false };
    const u = await one<{ user_type: string | null; firstname: string; lastname: string; email: string }>("SELECT user_type, firstname, lastname, email FROM users WHERE id = ?", [uid]);
    if (!u) return null;
    const owner = isAdminType(u.user_type);
    const role = await one<{ id: number }>("SELECT id FROM sky_admin_roles WHERE role_key = ?", [owner ? "owner" : "analyst"]);
    await exec(
      "INSERT IGNORE INTO sky_staff_profiles (user_id, role_id, is_owner, status, notes, created_by) VALUES (?,?,?, 'active', ?, NULL)",
      [uid, role?.id ?? null, owner ? 1 : 0, owner ? null : `Created automatically from an older account (user type "${String(u.user_type ?? "").slice(0, 40)}"). Review the role.`],
    );
    await auditAs({ id: uid, name: `${u.firstname} ${u.lastname}`.trim(), email: u.email }, {
      action: "staff.profile_autocreated", module: "staff", targetType: "staff", targetId: uid,
      detail: owner ? "Legacy administrator account got a staff profile (Owner)" : `Legacy account (type "${u.user_type}") got a staff profile with the Read-only analyst role`,
    });
    return { created: true, owner };
  } catch {
    return null;
  }
}
