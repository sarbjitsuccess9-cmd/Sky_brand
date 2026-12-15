import "server-only";
import { exec, query } from "@/lib/db";
import type { PublicRole } from "@/features/auth/userTypes";
import { createCustomer } from "./customers";
import { createEntrepreneur } from "./entrepreneurs";
import { createVendor, MLM_SHOP_TYPE_ID } from "./vendors";
import { createRetailer } from "./retailers";
import { createNetworkMember } from "./network";
import { createFranchise } from "./franchise";
import { createPro } from "./pros";

// One place that knows how each account table signs in. Used by login, Google, password reset.
// Table and column names below are constants (never user input), so building SQL from them is safe.

export type Account = { id: number; name: string; email: string; password: string; google_id: string | null; active: number; blocked_reason: string | null };

type TableConfig = {
  table: string;
  name: string; // SQL for the display name
  email: string; // SQL for the email shown in the session
  login: string[]; // columns the login field is matched against
  scope: string; // rows that exist at all (soft delete etc.)
  active: string; // SQL → 1 when the account may sign in
  blocked: string; // SQL → reason shown when it may not (or NULL)
  lastLogin?: { at: string; ip?: string };
};

const TABLES: Record<PublicRole, TableConfig> = {
  customer: {
    table: "client_list",
    name: "TRIM(CONCAT_WS(' ', firstname, lastname))",
    email: "email",
    login: ["email"],
    scope: "delete_flag = 0",
    active: "status = 1",
    blocked: "NULL",
  },
  entrepreneur: {
    table: "eb_vendor_list",
    name: "name",
    email: "email",
    login: ["email", "user_id"],
    scope: "1 = 1",
    active: "is_active = 1",
    blocked: "NULL",
    lastLogin: { at: "last_login_at", ip: "last_login_ip" },
  },
  vendor: {
    table: "vendor_list",
    name: "COALESCE(NULLIF(shop_owner, ''), shop_name)",
    email: "IF(email IN ('', '0'), username, email)",
    login: ["email", "username"],
    scope: `delete_flag = 0 AND shop_type_id <> ${MLM_SHOP_TYPE_ID}`,
    active: "status = 1",
    blocked: "NULL",
  },
  retailer: {
    table: "b_vendor_list",
    name: "name",
    email: "email",
    login: ["email", "mobile", "user_id"],
    scope: "1 = 1",
    active: "is_active = 1",
    blocked: "NULL",
    lastLogin: { at: "last_login_at", ip: "last_login_ip" },
  },
  network: {
    table: "m_vendor_list",
    name: "name",
    email: "COALESCE(email, '')",
    login: ["email", "mobile", "user_id"],
    scope: "1 = 1",
    active: "is_active = 1 AND is_blocked = 0",
    blocked: "IF(is_blocked = 1, block_reason, NULL)",
    lastLogin: { at: "last_login_at", ip: "last_login_ip" },
  },
  franchise: {
    table: "f_distributor_list",
    name: "name",
    email: "email",
    login: ["email", "mobile", "user_id"],
    scope: "1 = 1",
    active: "is_active = 1 AND approval_status NOT IN ('rejected', 'suspended')",
    blocked: "IF(approval_status = 'rejected', COALESCE(rejection_reason, 'Your application was not approved.'), IF(approval_status = 'suspended', 'Your franchise account is suspended.', NULL))",
    lastLogin: { at: "last_login_at", ip: "last_login_ip" },
  },
  pro: {
    table: "sky_pros",
    name: "name",
    email: "email",
    login: ["email", "mobile", "public_code"],
    scope: "deleted_at IS NULL",
    active: "status NOT IN ('rejected', 'suspended')",
    blocked: "IF(status = 'rejected', COALESCE(status_reason, 'Your application was not approved.'), IF(status = 'suspended', COALESCE(status_reason, 'Your partner account is paused.'), NULL))",
    lastLogin: { at: "last_login_at", ip: "last_login_ip" },
  },
};

function select(c: TableConfig, where: string) {
  return `SELECT id, ${c.name} AS name, ${c.email} AS email, password, google_id,
                 (${c.active}) AS active, ${c.blocked} AS blocked_reason
          FROM ${c.table} WHERE ${c.scope} AND (${where})`;
}

export function tableFor(role: PublicRole) {
  return TABLES[role].table;
}

/** Candidate rows for a login (email / username / mobile / member ID, depending on the table). */
export async function findForLogin(role: PublicRole, login: string): Promise<Account[]> {
  const c = TABLES[role];
  const value = login.trim();
  if (!value || value === "0") return [];
  return query<Account>(`${select(c, c.login.map((col) => `${col} = ?`).join(" OR "))} LIMIT 5`, c.login.map(() => value));
}

export async function findByEmail(role: PublicRole, email: string): Promise<Account | null> {
  const c = TABLES[role];
  const col = role === "vendor" ? "(email = ? OR username = ?)" : "email = ?";
  const params = role === "vendor" ? [email, email] : [email];
  return (await query<Account>(`${select(c, col)} LIMIT 1`, params))[0] ?? null;
}

export async function findByGoogle(role: PublicRole, googleId: string): Promise<Account | null> {
  const c = TABLES[role];
  return (await query<Account>(`${select(c, "google_id = ?")} LIMIT 1`, [googleId]))[0] ?? null;
}

export async function getAccount(role: PublicRole, id: number): Promise<Account | null> {
  const c = TABLES[role];
  return (await query<Account>(`${select(c, "id = ?")} LIMIT 1`, [id]))[0] ?? null;
}

export async function setPassword(role: PublicRole, id: number, hash: string) {
  await exec(`UPDATE ${TABLES[role].table} SET password = ? WHERE id = ?`, [hash, id]);
}

export async function linkGoogle(role: PublicRole, id: number, googleId: string) {
  await exec(`UPDATE ${TABLES[role].table} SET google_id = ? WHERE id = ? AND (google_id IS NULL OR google_id = '')`, [googleId, id]);
}

export async function touchLogin(role: PublicRole, id: number, ip: string | null) {
  const l = TABLES[role].lastLogin;
  if (!l) return;
  if (l.ip) await exec(`UPDATE ${TABLES[role].table} SET ${l.at} = NOW(), ${l.ip} = ? WHERE id = ?`, [ip, id]);
  else await exec(`UPDATE ${TABLES[role].table} SET ${l.at} = NOW() WHERE id = ?`, [id]);
}

export type GoogleProfile = { sub: string; email: string; name: string; givenName?: string; familyName?: string; picture?: string };

/** First Google sign-in for a role with no matching row: create a minimal account the user completes later. */
export async function createFromGoogle(role: PublicRole, g: GoogleProfile): Promise<number> {
  const base = { name: g.name, email: g.email, googleId: g.sub, password: null };
  switch (role) {
    case "customer":
      return createCustomer({ firstname: g.givenName || g.name, lastname: g.familyName || "", email: g.email, googleId: g.sub, avatar: g.picture });
    case "entrepreneur":
      return createEntrepreneur({ ...base, profileImage: g.picture ?? null });
    case "vendor":
      return createVendor({ ...base, avatar: g.picture });
    case "retailer":
      return createRetailer({ ...base, avatar: g.picture });
    case "network":
      return createNetworkMember({ ...base, avatar: g.picture });
    case "franchise":
      return createFranchise({ ...base, avatar: g.picture });
    case "pro":
      return createPro({ ...base, avatar: g.picture }); // starts as the first active type; they pick theirs in /pro/profile before verification
  }
}
