// One place that knows how the LEGACY `users` table describes staff. Pure (no server-only, no db): the sign-in action, staff lists/search,
// notification audiences, assignment pickers and scripts/staff-doctor.mjs all use these helpers, so they cannot drift from the DB again.
//
// What old PHP rows look like (the table is shared with the PHP system and is never altered):
//   user_type  free text — 'admin', 'Admin', 'Staff', 'manager', ' admin' …  (the PHP side only ever wrote 'admin', but any spelling may exist)
//   status     tinyint 0/1
//   is_active  varchar  — '1', 'yes', 'Active', 'true', '' …
//   password   bcrypt ($2y$/$2b$), or an unsalted md5 / sha1 hex string, or (broken rows) empty
// A row is "active" when status = 1 OR is_active reads as a yes.  A row is a staff row unless its user_type clearly names another audience.

const YES = ["1", "yes", "y", "true", "active", "enabled", "on"];
const NOT_STAFF = ["customer", "client", "vendor", "seller", "distributor", "franchise", "network", "pro", "entrepreneur", "shopper"];
const ADMINISH = ["admin", "administrator", "superadmin", "super admin", "super_admin", "owner", "root", "sysadmin"];

const col = (alias: string, name: string) => (alias ? `${alias}.${name}` : name);
const list = (xs: string[]) => xs.map((x) => `'${x}'`).join(",");

/** `users` row that represents a staff member (any spelling of user_type except clearly-other audiences). */
export const staffRowSql = (alias = "u") => `(${col(alias, "user_type")} IS NULL OR LOWER(TRIM(${col(alias, "user_type")})) NOT IN (${list(NOT_STAFF)}))`;

/** Legacy "is this account switched on?" — numeric status OR a yes-ish text in is_active. */
export const staffActiveSql = (alias = "u") => `(${col(alias, "status")} = 1 OR LOWER(TRIM(COALESCE(${col(alias, "is_active")},''))) IN (${list(YES)}))`;

/** Staff row that is also switched on (replaces `user_type = 'admin' AND status = 1`). */
export const activeStaffSql = (alias = "u") => `${staffRowSql(alias)} AND ${staffActiveSql(alias)}`;

/** user_type that historically meant "full administrator" (such a row without a profile keeps owner-level access, as before RBAC). */
export const adminTypeSql = (alias = "u") => `LOWER(TRIM(${col(alias, "user_type")})) IN (${list(ADMINISH)})`;

export type LegacyRow = { id: number; user_type?: string | null; status?: number | string | null; is_active?: string | number | null; password?: string | null };
export type HashKind = "bcrypt" | "md5" | "sha1" | "empty" | "unknown";

export const isActiveLegacy = (r: Pick<LegacyRow, "status" | "is_active">) => Number(r.status) === 1 || YES.includes(String(r.is_active ?? "").trim().toLowerCase());
export const isAdminType = (t: string | null | undefined) => ADMINISH.includes(String(t ?? "").trim().toLowerCase());
export const isStaffType = (t: string | null | undefined) => !NOT_STAFF.includes(String(t ?? "").trim().toLowerCase());

export function hashKind(stored: string | null | undefined): HashKind {
  const s = String(stored ?? "").trim();
  if (!s) return "empty";
  if (/^\$2[abxy]\$/.test(s)) return "bcrypt";
  if (/^[a-f0-9]{32}$/i.test(s)) return "md5";
  if (/^[a-f0-9]{40}$/i.test(s)) return "sha1";
  return "unknown";
}

export type StaffRowInfo = { active: boolean; adminType: boolean; staffType: boolean; hash: HashKind; canVerify: boolean };
export function normaliseStaff(r: LegacyRow): StaffRowInfo {
  const hash = hashKind(r.password);
  return { active: isActiveLegacy(r), adminType: isAdminType(r.user_type), staffType: isStaffType(r.user_type), hash, canVerify: hash === "bcrypt" || hash === "md5" || hash === "sha1" };
}

/** Why a sign-in was refused → the sentence the person sees ("" = keep it vague so we do not confirm which part was wrong). */
export const LOGIN_REASONS: Record<string, { label: string; message: string; reveal: boolean }> = {
  ok: { label: "Signed in", message: "", reveal: false },
  unknown_user: { label: "Unknown user", message: "Those staff credentials are not valid.", reveal: false },
  bad_password: { label: "Wrong password", message: "Those staff credentials are not valid.", reveal: false },
  not_staff: { label: "Not a staff account", message: "Those staff credentials are not valid.", reveal: false },
  // Not revealed to the person typing: before the password is proven, "this e-mail exists but has no password" would confirm the account. Staff see the real reason in the sign-in log / staff-doctor.
  empty_password: { label: "No password stored", message: "This account has no password yet. Ask an Owner to send you an invite or reset link.", reveal: false },
  unsupported_hash: { label: "Unsupported password format", message: "This account's password is stored in a format we cannot check. Ask an Owner to reset it for you.", reveal: false },
  locked: { label: "Locked after too many attempts", message: "Too many attempts. Sign-in is paused for a while.", reveal: true },
  default_retired: { label: "Starter password retired", message: "The starter password has been retired. Ask an Owner for a set-password link, or run: node scripts/admin-set-password.mjs --link <your e-mail>.", reveal: true },
  network_denied: { label: "Network not allowed (allow-list)", message: "Those staff credentials are not valid.", reveal: false },
  password_set: { label: "Chose a password from a link", message: "", reveal: false },
  inactive: { label: "Account inactive", message: "This staff account is inactive. Please speak to an Owner.", reveal: true },
  suspended: { label: "Suspended", message: "This staff account is suspended. Please speak to an Owner.", reveal: true },
  invite_pending: { label: "Invite not accepted", message: "Open the invite link you were sent to choose your password first.", reveal: true },
  outside_hours: { label: "Outside login hours", message: "You are outside your login hours. Please sign in during your shift, or ask your manager for a one-off pass.", reveal: true },
  holiday: { label: "Holiday", message: "Today is marked as a holiday for your office. Ask your manager for a one-off pass if you need to work.", reveal: true },
  ip_blocked: { label: "Network not allowed", message: "You can't sign in from this network. Use your office connection, or ask an Owner.", reveal: true },
  on_leave: { label: "On approved leave", message: "You are on approved leave today. Ask your manager if you need access.", reveal: true },
  code_required: { label: "Code needed", message: "Enter the 6-digit code from your authenticator app.", reveal: true },
  bad_code: { label: "Wrong 2-step code", message: "That 2-step code is not right. Try the next one from your app.", reveal: true },
  idle: { label: "Signed out after inactivity", message: "You were signed out after a while without activity. Sign in again to carry on.", reveal: true },
  invite_accepted: { label: "Accepted invite", message: "", reveal: false },
  invite_not_found: { label: "Invite not found", message: "", reveal: false },
};
export const reasonLabel = (r: string | null | undefined) => LOGIN_REASONS[r ?? ""]?.label ?? (r ? r.replace(/_/g, " ") : "—");
