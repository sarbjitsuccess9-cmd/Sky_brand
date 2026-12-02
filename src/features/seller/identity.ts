import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { one } from "@/lib/db";
import { requireRole, SELLER_ROLES } from "@/lib/session";

// Who is using the Seller Hub. Every /seller page and action starts with getSeller(), and every
// query filters by the seller's id through sellerProductFilter() (products) or (seller_role, seller_id) (Seller Hub tables).
//   vendor   → vendor_list.id    (B2B / bulk sellers; products via product_list.vendor_id)
//   retailer → b_vendor_list.id  (B2C retail sellers; products via product_list.b_vendor_id)

export type SellerRole = "vendor" | "retailer";
export type Seller = {
  role: SellerRole;
  id: number;
  name: string;
  email: string;
  shop: string;
  avatar: string | null;
  mobile: string | null;
};

export const getSeller = cache(async (): Promise<Seller> => {
  const s = await requireRole(SELLER_ROLES, "/seller");
  const role = s.role as SellerRole;
  if (role === "vendor") {
    const r = await one<{ shop_owner: string; shop_name: string; email: string | null; avatar: string | null; contact: string | null; status: number; delete_flag: number }>(
      "SELECT shop_owner, shop_name, email, avatar, contact, status, delete_flag FROM vendor_list WHERE id = ?",
      [s.uid],
    );
    if (!r || Number(r.delete_flag) === 1) redirect("/login?as=vendor");
    return { role, id: s.uid, name: r.shop_owner || s.name, email: r.email || s.email, shop: r.shop_name || r.shop_owner, avatar: r.avatar || null, mobile: r.contact || null };
  }
  const r = await one<{ name: string; company_name: string | null; email: string; profile_image: string | null; mobile: string | null; is_active: number | null }>(
    "SELECT name, company_name, email, profile_image, mobile, is_active FROM b_vendor_list WHERE id = ?",
    [s.uid],
  );
  if (!r || r.is_active === 0) redirect("/login?as=retailer");
  return { role, id: s.uid, name: r.name || s.name, email: r.email || s.email, shop: r.company_name || r.name, avatar: r.profile_image || null, mobile: r.mobile || null };
});

/** WHERE fragment that limits product_list (aliased `alias`, default "p") to the seller's own products. */
export function sellerProductFilter(seller: Pick<Seller, "role" | "id">, alias = "p"): { sql: string; params: number[] } {
  const col = seller.role === "vendor" ? "vendor_id" : "b_vendor_id";
  return { sql: `${alias}.${col} = ?`, params: [seller.id] };
}

/** Column that stores product ownership for this seller type. */
export function ownerColumn(seller: Pick<Seller, "role">): "vendor_id" | "b_vendor_id" {
  return seller.role === "vendor" ? "vendor_id" : "b_vendor_id";
}

/** Seller Hub tables key rows by (seller_role, seller_id). */
export function sellerKey(seller: Pick<Seller, "role" | "id">): [SellerRole, number] {
  return [seller.role, seller.id];
}
