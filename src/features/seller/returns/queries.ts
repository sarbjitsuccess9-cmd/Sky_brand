import "server-only";
import { query } from "@/lib/db";
import type { Seller } from "../identity";

export type SellerReturn = {
  id: number;
  order_id: number;
  code: string | null;
  product_id: number | null;
  product_name: string | null;
  image_path: string | null;
  customer_name: string | null;
  customer_email: string | null;
  quantity: number;
  reason: string;
  details: string | null;
  refund_amount: number;
  status: "requested" | "approved" | "picked_up" | "refunded" | "rejected";
  seller_note: string | null;
  created_at: string;
  updated_at: string;
};

export async function listReturns(s: Pick<Seller, "role" | "id">, status?: string): Promise<SellerReturn[]> {
  const params: unknown[] = [s.role, s.id];
  let where = "r.seller_role = ? AND r.seller_id = ?";
  if (status === "open") where += " AND r.status IN ('requested','approved','picked_up')";
  else if (status === "closed") where += " AND r.status IN ('refunded','rejected')";
  return query<SellerReturn>(
    `SELECT r.id, r.order_id, o.code, r.product_id, r.product_name, p.image_path, r.customer_name, r.customer_email, r.quantity, r.reason, r.details,
            r.refund_amount, r.status, r.seller_note, r.created_at, r.updated_at
     FROM seller_returns r LEFT JOIN order_list o ON o.id = r.order_id LEFT JOIN product_list p ON p.id = r.product_id
     WHERE ${where} ORDER BY FIELD(r.status, 'requested', 'approved', 'picked_up', 'refunded', 'rejected'), r.created_at DESC`,
    params,
  );
}
