import "server-only";
import { one } from "@/lib/db";
import { getSession } from "@/lib/session";
import type { MemberRole } from "./config";

// The signed-in member using the lead generator: an entrepreneur (/engine) or a B2B / retail seller (/seller).
export type Member = {
  role: MemberRole;
  id: number;
  name: string;
  phone: string | null;
  plan: string | null; // entrepreneurs only (eb_vendor_list.sky_plan)
  registeredAt: Date | null;
  surface: "engine" | "seller";
  basePath: "/engine/leadgen" | "/seller/leadgen";
};

export async function loadMember(role: MemberRole, id: number): Promise<Member | null> {
  if (role === "entrepreneur") {
    const r = await one<{ name: string; mobile: string | null; plan: string | null; reg: string | null }>(
      "SELECT name, mobile, COALESCE(sky_plan, subscription_plan) AS plan, registration_date AS reg FROM eb_vendor_list WHERE id = ?",
      [id],
    );
    return r && { role, id, name: r.name, phone: r.mobile, plan: r.plan, registeredAt: r.reg ? new Date(r.reg) : null, surface: "engine", basePath: "/engine/leadgen" };
  }
  if (role === "vendor") {
    const r = await one<{ name: string; contact: string | null; reg: string | null }>("SELECT COALESCE(NULLIF(shop_owner, ''), shop_name) AS name, contact, date_created AS reg FROM vendor_list WHERE id = ? AND delete_flag = 0", [id]);
    return r && { role, id, name: r.name, phone: r.contact, plan: null, registeredAt: r.reg ? new Date(r.reg) : null, surface: "seller", basePath: "/seller/leadgen" };
  }
  const r = await one<{ name: string; mobile: string | null; reg: string | null }>("SELECT name, mobile, registration_date AS reg FROM b_vendor_list WHERE id = ?", [id]);
  return r && { role, id, name: r.name, phone: r.mobile, plan: null, registeredAt: r.reg ? new Date(r.reg) : null, surface: "seller", basePath: "/seller/leadgen" };
}

/** For server actions: the signed-in lead-generator user, or null. Never trusts anything from the browser. */
export async function sessionMember(): Promise<Member | null> {
  const s = await getSession();
  if (!s || !["entrepreneur", "vendor", "retailer"].includes(s.role)) return null;
  return loadMember(s.role as MemberRole, s.uid);
}
