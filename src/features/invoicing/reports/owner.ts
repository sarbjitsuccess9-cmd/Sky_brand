import "server-only";
import { one } from "@/lib/db";
import { getSession, type Session } from "@/lib/session";
import { planAtLeast } from "@/features/home/planRank";
import type { Owner } from "../types";

// Resolves "whose bills are these?" for pages, actions and the REST API. Entrepreneur → ('entrepreneur', id); staff → ('admin', 0).
// Sellers (vendor / retailer) plug in here later. Plan gate: Ignite and above (staff always allowed).
export type InvCtx = {
  session: Session;
  owner: Owner;
  /** Plan id of the owner (entrepreneurs only). */
  plan: string;
  /** False → show the upgrade preview instead of the dashboard. */
  allowed: boolean;
  isStaff: boolean;
  ownerName: string;
};

export async function invoicingContext(): Promise<InvCtx | null> {
  const s = await getSession();
  if (!s) return null;
  if (s.role === "admin") return { session: s, owner: { role: "admin", id: 0 }, plan: "empire", allowed: true, isStaff: true, ownerName: "Sky Brand" };
  if (s.role === "entrepreneur") {
    const r = await one<{ sky_plan: string | null; business_name: string | null; name: string | null }>(
      "SELECT sky_plan, business_name, name FROM eb_vendor_list WHERE id = ? LIMIT 1",
      [s.uid],
    );
    if (!r) return null;
    const plan = String(r.sky_plan ?? "spark");
    return { session: s, owner: { role: "entrepreneur", id: s.uid }, plan, allowed: planAtLeast(plan, "ignite"), isStaff: false, ownerName: r.business_name || r.name || s.name };
  }
  return null;
}

/** Admin-only helper for the API: "?owner=entrepreneur:201". */
export function parseOwnerParam(v: string | null | undefined): Owner | null {
  const m = /^(entrepreneur|admin|vendor|retailer):(\d{1,10})$/.exec(String(v ?? "").trim());
  return m ? { role: m[1] as Owner["role"], id: Number(m[2]) } : null;
}
