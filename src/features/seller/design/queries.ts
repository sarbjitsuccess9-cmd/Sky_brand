import "server-only";
import { query } from "@/lib/db";
import type { Seller } from "../identity";

export type SavedDesign = { id: number; name: string; image_path: string; product_id: number | null; product_name: string | null; created_at: string };

export async function listDesigns(seller: Pick<Seller, "role" | "id">): Promise<SavedDesign[]> {
  return query<SavedDesign>(
    `SELECT d.id, d.name, d.image_path, d.product_id, p.name AS product_name, d.created_at
     FROM seller_designs d LEFT JOIN product_list p ON p.id = d.product_id
     WHERE d.seller_role = ? AND d.seller_id = ? ORDER BY d.id DESC LIMIT 48`,
    [seller.role, seller.id],
  );
}
