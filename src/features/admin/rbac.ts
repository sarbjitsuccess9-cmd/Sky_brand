import "server-only";
import { cache } from "react";
import { query, one } from "@/lib/db";
import { getSession } from "@/lib/session";
import { ACTIONS, ADMIN_MODULES, ALL_PERMS, NO_PERMS, type Action, type PermSet } from "./modules";
import { evaluateGate, requestMeta, type Gate } from "@/features/staffv2/gate";
import { roleShell } from "./roles/service";

/**
 * Resolves what the signed-in staff member may do. Order of precedence:
 *   owner flag  →  everything
 *   role        →  `is_all` roles = everything (also modules added later); other roles = their rows in sky_admin_role_perms
 *   overrides   →  per person, per module, per action: 1 = grant, 0 = deny, NULL = inherit from the role
 * Anything but "view" is switched off when the module cannot be viewed.
 * A `users` row with user_type = 'admin' but NO staff profile (an old install, or migrations not run yet) keeps full access, as before RB.
 */
export type StaffAccess = {
  uid: number;
  name: string;
  email: string;
  roleId: number | null;
  roleName: string;
  isAll: boolean;
  isOwner: boolean;
  status: "active" | "suspended" | "invited";
  mustReset: boolean;
  /** true = no profile row (pre-RBAC admin) → treated as owner */
  legacy: boolean;
  perms: Record<string, PermSet>;
  /** STF: break-glass owner access is active (reason recorded, expires) */
  breakGlass?: boolean;
  /** STF: login-hours / network / 2-step state for THIS request (only set by getStaffAccess) */
  gate?: Gate;
  /** H (no-code roles): where this role starts (/admin goes here when the role has no dashboard), and the custom panel (module list) that narrows access, if any. */
  landing?: string | null;
  panel?: string[] | null;
};

export type RawPerm = { module: string; can_view: number | null; can_edit: number | null; can_delete: number | null; can_export: number | null };
const KEY: Record<Action, keyof RawPerm> = { view: "can_view", edit: "can_edit", delete: "can_delete", export: "can_export" };

/** Pure: merge role rows and per-person overrides into one PermSet per module key. */
export function mergePerms(opts: { isAll: boolean; isOwner: boolean; rolePerms: RawPerm[]; overrides: RawPerm[]; modules?: string[] }): Record<string, PermSet> {
  const out: Record<string, PermSet> = {};
  const role = new Map(opts.rolePerms.map((r) => [r.module, r]));
  const ov = new Map(opts.overrides.map((r) => [r.module, r]));
  for (const key of opts.modules ?? ADMIN_MODULES.map((m) => m.key)) {
    if (opts.isOwner) {
      out[key] = { ...ALL_PERMS };
      continue;
    }
    const r = role.get(key);
    const o = ov.get(key);
    const p: PermSet = { ...NO_PERMS };
    for (const a of ACTIONS) {
      let v = opts.isAll ? true : Boolean(r?.[KEY[a]]);
      const x = o?.[KEY[a]];
      if (x === 1) v = true;
      else if (x === 0) v = false;
      p[a] = v;
    }
    if (!p.view) p.edit = p.delete = p.export = false;
    out[key] = p;
  }
  return out;
}

const legacyAccess = (s: { uid: number; name: string; email: string }): StaffAccess => ({
  uid: s.uid, name: s.name, email: s.email, roleId: null, roleName: "Owner", isAll: true, isOwner: true, status: "active", mustReset: false, legacy: true,
  perms: mergePerms({ isAll: true, isOwner: true, rolePerms: [], overrides: [] }),
});

/** Load by user id (no session needed — used by the staff screens to preview someone else's effective access). */
export async function loadAccessFor(uid: number, s: { name: string; email: string }): Promise<StaffAccess> {
  try {
    const sel = () =>
      one<{ role_id: number | null; is_owner: number; status: "active" | "suspended" | "invited"; must_reset: number; role_name: string | null; is_all: number | null }>(
        `SELECT p.role_id, p.is_owner, p.status, p.must_reset, r.name AS role_name, r.is_all
         FROM sky_staff_profiles p LEFT JOIN sky_admin_roles r ON r.id = p.role_id WHERE p.user_id = ?`,
        [uid],
      );
    let p = await sel();
    if (!p) {
      // STF: an older account with no staff profile. Administrators keep owner-level access (as before RBAC); any other user_type
      // gets a least-privilege profile created now instead of silently inheriting full access.
      const { ensureStaffProfile } = await import("@/features/staffv2/profileSync");
      const made = await ensureStaffProfile(uid);
      if (made?.created) p = await sel();
      if (!p) return legacyAccess({ uid, ...s });
    }
    const [rolePerms, overrides, bg] = await Promise.all([
      p.role_id ? query<RawPerm>("SELECT module, can_view, can_edit, can_delete, can_export FROM sky_admin_role_perms WHERE role_id = ?", [p.role_id]) : Promise.resolve([]),
      query<RawPerm>("SELECT module, can_view, can_edit, can_delete, can_export FROM sky_staff_overrides WHERE user_id = ?", [uid]),
      one("SELECT id FROM sky_break_glass WHERE user_id = ? AND ended_at IS NULL AND expires_at > NOW()", [uid]).catch(() => null),
    ]);
    const isOwner = p.is_owner === 1;
    const breakGlass = !!bg && p.status === "active";
    const isAll = p.is_all === 1 || breakGlass;
    // H: a custom panel (Admin → Roles → Panels) narrows what this role can reach to the picked modules. Owners and break-glass are never narrowed.
    const shell = await roleShell(p.role_id).catch(() => ({ landing: null, panelModules: null as string[] | null }));
    const perms = mergePerms({ isAll, isOwner: isOwner || breakGlass, rolePerms, overrides });
    const panel = !isOwner && !breakGlass ? shell.panelModules : null;
    if (panel) for (const k of Object.keys(perms)) if (!panel.includes(k)) perms[k] = { ...NO_PERMS };
    return {
      uid, name: s.name, email: s.email, roleId: p.role_id, roleName: isOwner && !p.role_name ? "Owner" : (p.role_name ?? "No role"),
      isAll, isOwner, status: p.status, mustReset: p.must_reset === 1, legacy: false, breakGlass,
      perms, landing: shell.landing, panel,
    };
  } catch {
    // tables not migrated yet: behave exactly like before RBAC
    return legacyAccess({ uid, ...s });
  }
}

/** The current request's staff access (null when not signed in as staff). Cached per request. */
export const getStaffAccess = cache(async (): Promise<StaffAccess | null> => {
  const s = await getSession();
  if (!s || s.role !== "admin") return null;
  const a = await loadAccessFor(s.uid, s);
  // STF: login hours, holidays, leave, network rules and 2-step state are checked on every request, so a 30-day cookie cannot outlive a shift.
  if (!a.legacy && a.status === "active") a.gate = await evaluateGate(s.uid, (await requestMeta()).ip).catch(() => undefined);
  return a;
});

export function hasPerm(a: StaffAccess, module: string, action: Action): boolean {
  if (a.status !== "active") return false;
  const p = a.perms[module];
  if (p) return p[action];
  return a.isOwner || a.isAll; // a module key added after this role was made: only "all" roles reach it
}
