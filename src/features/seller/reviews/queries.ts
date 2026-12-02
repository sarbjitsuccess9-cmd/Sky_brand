import "server-only";
import { one, query } from "@/lib/db";
import { sellerProductFilter, type Seller } from "../identity";

export type SellerReview = {
  id: number;
  product_id: number;
  product_name: string;
  image_path: string | null;
  name: string;
  rating: number;
  title: string | null;
  review: string | null;
  verified_purchase: number;
  created_at: string;
  reply: string | null;
};

export async function listReviews(s: Pick<Seller, "role" | "id">, filter = "all"): Promise<SellerReview[]> {
  const f = sellerProductFilter(s);
  let extra = "";
  if (filter === "unreplied") extra = " AND x.review_id IS NULL";
  if (filter === "low") extra = " AND r.rating <= 3";
  return query<SellerReview>(
    `SELECT r.id, r.product_id, p.name AS product_name, p.image_path, r.name, r.rating, r.title, r.review, r.verified_purchase, r.created_at, x.reply
     FROM product_reviews r JOIN product_list p ON p.id = r.product_id LEFT JOIN seller_review_replies x ON x.review_id = r.id
     WHERE ${f.sql}${extra} ORDER BY (x.review_id IS NULL) DESC, r.created_at DESC LIMIT 200`,
    f.params,
  );
}

export async function ratingBreakdown(s: Pick<Seller, "role" | "id">) {
  const f = sellerProductFilter(s);
  const rows = await query<{ star: number; n: number }>(
    `SELECT ROUND(r.rating) AS star, COUNT(*) AS n FROM product_reviews r JOIN product_list p ON p.id = r.product_id WHERE ${f.sql} GROUP BY star`,
    f.params,
  );
  const replied = await one<{ n: number }>(
    `SELECT COUNT(*) AS n FROM seller_review_replies x JOIN product_reviews r ON r.id = x.review_id JOIN product_list p ON p.id = r.product_id WHERE ${f.sql}`,
    f.params,
  );
  return { stars: [5, 4, 3, 2, 1].map((star) => ({ star, n: Number(rows.find((r) => Number(r.star) === star)?.n ?? 0) })), replied: Number(replied?.n ?? 0) };
}
