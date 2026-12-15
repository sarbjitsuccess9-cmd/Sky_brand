import "server-only";
import { one } from "@/lib/db";
import { getSession } from "@/lib/session";
import { planAtLeast, type PlanTier } from "@/features/home/planRank";
import { flag } from "@/features/admin/flags";

/** Who owns designs: the signed-in entrepreneur (Engine) or seller (Seller Hub). Staff and shoppers have no designer. */
export type PdOwner = { role: "entrepreneur" | "vendor" | "retailer"; id: number; tier: string; panel: "engine" | "seller"; name: string };

const TIERS: PlanTier[] = ["empire", "titan", "summit", "ascend", "ignite", "spark"];
export const tierOfPlan = (plan: string | null | undefined): string => TIERS.find((t) => planAtLeast(plan, t)) ?? "spark";

/** For route handlers and actions: null when nobody suitable is signed in. */
export async function currentOwner(): Promise<PdOwner | null> {
  const s = await getSession();
  if (!s) return null;
  if (s.role === "entrepreneur") {
    const r = await one<{ plan: string | null; ok: number }>("SELECT COALESCE(NULLIF(sky_plan,''), subscription_plan) AS plan, is_active AS ok FROM eb_vendor_list WHERE id = ?", [s.uid]);
    if (!r || !r.ok) return null;
    return { role: "entrepreneur", id: s.uid, tier: tierOfPlan(r.plan), panel: "engine", name: s.name };
  }
  if (s.role === "vendor" || s.role === "retailer") return { role: s.role, id: s.uid, tier: "seller", panel: "seller", name: s.name };
  return null;
}

export const designerEnabled = () => flag("pdf_designer", true);
export const basePath = (o: Pick<PdOwner, "panel">) => (o.panel === "engine" ? "/engine/pdf" : "/seller/pdf");

export const ownerFromEngine = (me: { id: number; name: string; subscription_plan: string }): PdOwner => ({ role: "entrepreneur", id: me.id, tier: tierOfPlan(me.subscription_plan), panel: "engine", name: me.name });
export const ownerFromSeller = (s: { id: number; name: string; role: "vendor" | "retailer" }): PdOwner => ({ role: s.role, id: s.id, tier: "seller", panel: "seller", name: s.name });
