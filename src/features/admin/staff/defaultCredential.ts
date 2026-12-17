import "server-only";
import { one } from "@/lib/db";

// The database seed (db/seeds/001_reference.sql) creates admin@skybrand.in with a published starter password. This module knows that
// row by its hash (never by trying passwords), so "is the starter password still in use?" is one cheap query.
export const SEED_ADMIN_EMAIL = "admin@skybrand.in";
export const SEED_ADMIN_HASH = "$2b$10$8sbFeiSwQJvbljTUl6sSzejEaXwg.hspjNzsdxO3OVv6uXc5Ej9k2";

/** Is this staff account still on the published starter password? */
export async function usesStarterPassword(uid: number): Promise<boolean> {
  try {
    return !!(await one("SELECT id FROM users WHERE id = ? AND password = ?", [uid, SEED_ADMIN_HASH]));
  } catch {
    return false;
  }
}

/** Another active Owner / full-access staff member exists besides `exceptUid`. */
export async function anotherSuperAdminExists(exceptUid: number): Promise<boolean> {
  try {
    return !!(await one(
      `SELECT p.user_id FROM sky_staff_profiles p LEFT JOIN sky_admin_roles r ON r.id = p.role_id
       JOIN users u ON u.id = p.user_id
       WHERE p.user_id <> ? AND p.status = 'active' AND (p.is_owner = 1 OR r.is_all = 1) AND u.password <> ? AND u.password <> '' LIMIT 1`,
      [exceptUid, SEED_ADMIN_HASH],
    ));
  } catch {
    return false;
  }
}

/** Production rule: the starter password is refused outright once another super-admin exists (or ADMIN_DISABLE_DEFAULT=1). */
export async function starterPasswordRefused(uid: number): Promise<boolean> {
  if (process.env.NODE_ENV !== "production") return false;
  if (process.env.ADMIN_DISABLE_DEFAULT === "1") return true;
  return anotherSuperAdminExists(uid);
}
