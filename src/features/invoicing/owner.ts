import "server-only";
import { redirect } from "next/navigation";
import { getSession, requireRole } from "@/lib/session";
import { getEntrepreneur } from "@/features/accounts/entrepreneurs";
import { planAtLeast } from "@/features/home/planRank";
import type { Owner } from "./types";

/** Minimum Engine plan for the bill generator. */
export const INVOICING_MIN_PLAN = "ignite" as const;
export const planAllowsInvoicing = (plan: string | null | undefined) => planAtLeast(plan, INVOICING_MIN_PLAN);

export type InvoicingAccess = {
  owner: Owner;
  /** Who is clicking (audit trail). */
  actor: { role: string; id: number; name: string };
  /** false → show the preview + upgrade screen, never real data. */
  allowed: boolean;
  plan: string;
  /** Business name for entrepreneurs (used to prefill the profile). */
  name: string;
};

/** Engine pages: the signed-in entrepreneur + whether their plan (Ignite+) unlocks invoicing. */
export async function engineInvoicing(nextPath = "/engine/invoices"): Promise<InvoicingAccess> {
  const s = await requireRole("entrepreneur", nextPath);
  const me = await getEntrepreneur(s.uid);
  if (!me || !me.is_active) redirect("/login?as=business");
  return {
    owner: { role: "entrepreneur", id: me.id },
    actor: { role: "entrepreneur", id: me.id, name: me.name },
    allowed: planAllowsInvoicing(me.subscription_plan),
    plan: me.subscription_plan,
    name: me.business_name || me.name,
  };
}

/** Admin pages: Sky Brand's own bill generator, owner = ('admin', 0). Staff always have access. */
export async function adminInvoicing(nextPath = "/admin/invoices"): Promise<InvoicingAccess> {
  const s = await requireRole("admin", nextPath);
  return { owner: { role: "admin", id: 0 }, actor: { role: "admin", id: s.uid, name: s.name }, allowed: true, plan: "empire", name: "Sky Brand" };
}

/** Server actions & route handlers: derive the owner from the session (never from the request). Throws when not allowed. */
export async function resolveOwner(): Promise<InvoicingAccess> {
  const s = await getSession();
  if (!s) throw new Error("Please sign in again.");
  if (s.role === "admin") return { owner: { role: "admin", id: 0 }, actor: { role: "admin", id: s.uid, name: s.name }, allowed: true, plan: "empire", name: "Sky Brand" };
  if (s.role === "entrepreneur") {
    const me = await getEntrepreneur(s.uid);
    if (!me || !me.is_active) throw new Error("Your account isn't active.");
    if (!planAllowsInvoicing(me.subscription_plan)) throw new Error("The bill generator comes with the Ignite plan and above.");
    return { owner: { role: "entrepreneur", id: me.id }, actor: { role: "entrepreneur", id: me.id, name: me.name }, allowed: true, plan: me.subscription_plan, name: me.business_name || me.name };
  }
  throw new Error("The bill generator isn't available for this account yet.");
}
