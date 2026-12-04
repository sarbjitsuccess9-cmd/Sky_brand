import "server-only";
import { one } from "@/lib/db";
import { getSession } from "@/lib/session";
import { redirect } from "next/navigation";
import type { Me } from "./types";

const FEATURE_ROLES = ["entrepreneur", "vendor", "retailer"] as const;

/** Plan id for gating. Entrepreneurs: sky_plan. Sellers: legacy plan fields mapped to the closest tier. */
async function planOf(role: Me["role"], id: number): Promise<string> {
  if (role === "entrepreneur") {
    const r = await one<{ p: string | null }>("SELECT COALESCE(sky_plan, subscription_plan) AS p FROM eb_vendor_list WHERE id = ?", [id]);
    return r?.p ?? "";
  }
  if (role === "vendor") {
    const r = await one<{ p: string | null }>("SELECT plans AS p FROM vendor_list WHERE id = ?", [id]);
    return r?.p ?? "";
  }
  const r = await one<{ p: string | null }>("SELECT subscription_type AS p FROM b_vendor_list WHERE id = ?", [id]);
  const t = r?.p ?? "";
  return t === "enterprise" ? "summit" : t === "premium" ? "ascend" : t === "trial" ? "ignite" : "spark";
}

/** The signed-in member using the supply network (entrepreneur → /engine, vendor/retailer → /seller). Redirects to login otherwise. */
export async function currentMe(): Promise<Me> {
  const s = await getSession();
  if (!s || !(FEATURE_ROLES as readonly string[]).includes(s.role)) redirect("/login?as=business&next=/engine/supply");
  const role = s.role as Me["role"];
  const loc =
    role === "entrepreneur"
      ? await one<{ city: string | null; pin: string | null; name: string | null }>("SELECT business_city AS city, business_pincode AS pin, COALESCE(NULLIF(business_name,''), name) AS name FROM eb_vendor_list WHERE id = ?", [s.uid])
      : role === "retailer"
        ? await one<{ city: string | null; pin: string | null; name: string | null }>("SELECT company_city AS city, company_pincode AS pin, COALESCE(NULLIF(company_name,''), name) AS name FROM b_vendor_list WHERE id = ?", [s.uid])
        : await one<{ city: string | null; pin: string | null; name: string | null }>("SELECT NULL AS city, NULL AS pin, shop_name AS name FROM vendor_list WHERE id = ?", [s.uid]);
  return {
    role,
    id: s.uid,
    name: loc?.name || s.name,
    plan: await planOf(role, s.uid),
    city: loc?.city ?? null,
    pincode: loc?.pin ?? null,
    host: role === "entrepreneur" ? "engine" : "seller",
  };
}
