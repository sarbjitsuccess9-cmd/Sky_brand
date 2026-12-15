import "server-only";
import type { PoolConnection } from "mysql2/promise";
import { exec, query } from "@/lib/db";
import type { PublicRole } from "@/features/auth/userTypes";
import { KEEP_DAYS, normEmail, personKey, phoneKey } from "./programs";

// sky_program_memberships (migration 053). Imported by the account creators, so it must not import them back.

export type Membership = {
  id: number;
  person_key: string;
  email: string | null;
  phone_key: string | null;
  role: PublicRole;
  account_id: number;
  status: "active" | "left" | "purged";
  joined_at: string;
  left_at: string | null;
  purge_after: string | null;
  note: string | null;
};

/** Called by every account creator right after the row is inserted. Never blocks sign-up if the table is missing. */
export async function recordMembership(m: { role: PublicRole; accountId: number; email?: string | null; mobile?: string | null }, conn?: PoolConnection): Promise<void> {
  const key = personKey(m.email, m.mobile);
  if (!key) return;
  try {
    await exec(
      `INSERT INTO sky_program_memberships (person_key, email, phone_key, role, account_id, status)
       VALUES (?, ?, ?, ?, ?, 'active')
       ON DUPLICATE KEY UPDATE person_key = VALUES(person_key), email = VALUES(email), phone_key = VALUES(phone_key),
         status = 'active', left_at = NULL, purge_after = NULL`,
      [key, normEmail(m.email) || null, phoneKey(m.mobile) || null, m.role, m.accountId],
      conn,
    );
  } catch (err) {
    console.warn("recordMembership skipped:", (err as Error).message);
  }
}

/** Every membership (any status) of the person with this email and/or phone, newest first. */
export async function membershipsFor(email: string | null | undefined, mobile?: string | null): Promise<Membership[]> {
  const e = normEmail(email);
  const p = phoneKey(mobile);
  if (!e && !p) return [];
  try {
    return await query<Membership>(
      `SELECT * FROM sky_program_memberships WHERE (? <> '' AND person_key = ?) OR (? <> '' AND phone_key = ?) ORDER BY joined_at DESC, id DESC`,
      [e, e, p, p],
    );
  } catch {
    return [];
  }
}

/** Marks a membership as left; its data is kept for KEEP_DAYS. Creates the row first for accounts that pre-date programs. */
export async function markLeft(m: { role: PublicRole; accountId: number; email: string; mobile?: string | null }, conn?: PoolConnection): Promise<void> {
  await recordMembership(m, conn);
  await exec(
    `UPDATE sky_program_memberships SET status = 'left', left_at = NOW(), purge_after = NOW() + INTERVAL ${KEEP_DAYS} DAY WHERE role = ? AND account_id = ?`,
    [m.role, m.accountId],
    conn,
  );
}

export async function markActive(role: PublicRole, accountId: number, conn?: PoolConnection): Promise<void> {
  await exec("UPDATE sky_program_memberships SET status = 'active', left_at = NULL, purge_after = NULL WHERE role = ? AND account_id = ? AND status = 'left'", [role, accountId], conn);
}

// The app's own on/off flag per account table — legacy rows are never deleted, only switched off.
const ACTIVE_FLAG: Record<PublicRole, string> = {
  customer: "UPDATE client_list SET status = ? WHERE id = ?",
  entrepreneur: "UPDATE eb_vendor_list SET is_active = ? WHERE id = ?",
  vendor: "UPDATE vendor_list SET status = ? WHERE id = ?",
  retailer: "UPDATE b_vendor_list SET is_active = ? WHERE id = ?",
  network: "UPDATE m_vendor_list SET is_active = ? WHERE id = ?",
  franchise: "UPDATE f_distributor_list SET is_active = ? WHERE id = ?",
  pro: "UPDATE sky_pros SET status = IF(? = 1, status, 'suspended') WHERE id = ?", // not a program: never reached, kept so the record stays exhaustive
};
export async function setAccountActive(role: PublicRole, id: number, active: boolean, conn?: PoolConnection): Promise<void> {
  await exec(ACTIVE_FLAG[role], [active ? 1 : 0, id], conn);
}
