import "server-only";
import type { PublicRole } from "@/features/auth/userTypes";
import { findByEmail } from "@/features/accounts/registry";
import { membershipsFor } from "./queries";
import { PROGRAM_ROLES } from "./programs";

export type ActiveProgram = { role: PublicRole; accountId: number };

/**
 * The program this person is in right now, or null. Looks at sky_program_memberships first (email or phone), then at the
 * account tables themselves so accounts created before programs existed (e.g. in the PHP system) count too.
 */
export async function activeProgramFor(email: string | null | undefined, mobile?: string | null): Promise<ActiveProgram | null> {
  const rows = await membershipsFor(email, mobile);
  const active = rows.find((r) => r.status === "active");
  if (active) return { role: active.role, accountId: active.account_id };
  const e = String(email ?? "").trim().toLowerCase();
  if (!e) return null;
  const left = new Set(rows.filter((r) => r.status !== "active").map((r) => `${r.role}:${r.account_id}`));
  for (const role of PROGRAM_ROLES) {
    const acc = await findByEmail(role, e);
    if (acc && acc.active && !left.has(`${role}:${acc.id}`)) return { role, accountId: acc.id };
  }
  return null;
}
