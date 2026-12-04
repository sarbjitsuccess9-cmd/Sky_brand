import "server-only";
import { exec, one } from "@/lib/db";
import { planAtLeast } from "@/features/home/planRank";
import { FREE_MONTHS, LEADGEN_MIN_PLAN } from "./config";
import type { Member } from "./member";

// Who may use the lead generator, and why:
//   free     → inside the free first month after registration
//   plan     → entrepreneur on Summit or above
//   credits  → bought impression packs (pay as you go)
//   locked   → none of the above: upgrade, or buy a pack
export type Access = {
  state: "free" | "plan" | "credits" | "locked";
  unlocked: boolean;
  freeUntil: Date | null;
  daysLeft: number;
  credits: number; // impressions left
  creditsUsed: number;
};

export async function getAccess(m: Member): Promise<Access> {
  let acct = await one<{ free_until: string | null; credits: number; credits_used: number }>(
    "SELECT free_until, credits, credits_used FROM leadgen_accounts WHERE user_role = ? AND user_id = ?",
    [m.role, m.id],
  );
  if (!acct) {
    const base = m.registeredAt ?? new Date();
    const until = new Date(base);
    until.setMonth(until.getMonth() + FREE_MONTHS);
    await exec("INSERT IGNORE INTO leadgen_accounts (user_role, user_id, free_until) VALUES (?, ?, ?)", [m.role, m.id, until.toISOString().slice(0, 10)]);
    acct = { free_until: until.toISOString().slice(0, 10), credits: 0, credits_used: 0 };
  }
  const freeUntil = acct.free_until ? new Date(`${String(acct.free_until).slice(0, 10)}T23:59:59`) : null;
  const daysLeft = freeUntil ? Math.max(0, Math.ceil((freeUntil.getTime() - Date.now()) / 86_400_000)) : 0;
  const credits = Math.max(0, Number(acct.credits) - Number(acct.credits_used));
  const inFree = !!freeUntil && freeUntil.getTime() >= Date.now();
  const onPlan = m.role === "entrepreneur" && planAtLeast(m.plan, LEADGEN_MIN_PLAN);
  const state: Access["state"] = inFree ? "free" : onPlan ? "plan" : credits > 0 ? "credits" : "locked";
  return { state, unlocked: state !== "locked", freeUntil, daysLeft, credits, creditsUsed: Number(acct.credits_used) };
}
