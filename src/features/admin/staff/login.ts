import "server-only";
import { headers } from "next/headers";
import { exec, one } from "@/lib/db";
import { auditAs } from "../audit";

/** Staff sign-in bookkeeping, called from adminLoginAction (src/features/auth/actions.ts). Never throws. */
async function meta() {
  try {
    const h = await headers();
    return { ip: ((h.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || h.get("x-real-ip") || "").slice(0, 45) || null, ua: (h.get("user-agent") ?? "").slice(0, 255) || null };
  } catch {
    return { ip: null, ua: null };
  }
}

export async function recordStaffLogin(uid: number | null, login: string, success: boolean, reason: string) {
  try {
    const { ip, ua } = await meta();
    await exec("INSERT INTO sky_staff_logins (user_id, login, success, reason, ip, user_agent) VALUES (?,?,?,?,?,?)", [uid, login.slice(0, 190), success ? 1 : 0, reason, ip, ua]);
    if (success && uid) await exec("UPDATE sky_staff_profiles SET last_login_at = NOW(), last_login_ip = ? WHERE user_id = ?", [ip, uid]);
    if (!success && uid && reason !== "bad_password") {
      const u = await one<{ name: string }>("SELECT TRIM(CONCAT(firstname,' ',lastname)) AS name FROM users WHERE id = ?", [uid]);
      await auditAs({ id: uid, name: u?.name, email: login }, { action: "staff.login_blocked", module: "staff", targetType: "staff", targetId: uid, detail: `Sign-in refused: ${reason}` });
    }
  } catch {
    /* tables not migrated yet — signing in still works */
  }
}

/** After the password checked out: may this staff member come in? */
export async function staffLoginGate(uid: number): Promise<{ ok: true } | { ok: false; reason: string; message: string }> {
  try {
    const p = await one<{ status: string }>("SELECT status FROM sky_staff_profiles WHERE user_id = ?", [uid]);
    if (!p || p.status === "active") return { ok: true };
    if (p.status === "suspended") return { ok: false, reason: "suspended", message: "This staff account is suspended. Please speak to an Owner." };
    return { ok: false, reason: "invite_pending", message: "Open the invite link you were sent to choose your password first." };
  } catch {
    return { ok: true };
  }
}
