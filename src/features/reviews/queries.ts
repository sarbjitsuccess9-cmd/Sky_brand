import "server-only";
import { query, one } from "@/lib/db";
import type { Session } from "@/lib/session";
import type { ReviewRow, ReviewStatus, TargetRef } from "./types";

type Raw = Omit<ReviewRow, "photos"> & { photos: string | null; about?: string | null };

const parsePhotos = (v: string | null): string[] => {
  try {
    const a = v ? JSON.parse(v) : [];
    return Array.isArray(a) ? a.filter((x): x is string => typeof x === "string").slice(0, 4) : [];
  } catch {
    return [];
  }
};
const shape = (r: Raw): ReviewRow & { about?: string | null } => ({ ...r, photos: parsePhotos(r.photos), rating: Number(r.rating), verified: Number(r.verified), helpful_count: Number(r.helpful_count), report_count: Number(r.report_count) });

const SKY_COLS = `r.id, r.target_type, r.target_role, r.target_id, r.reviewer_role, r.reviewer_id, r.reviewer_name, r.verified, r.rating, r.title, r.body, r.photos,
  r.status, r.reply_body, r.reply_at, r.helpful_count, r.report_count, r.created_at, 'sky' AS source`;
// Legacy product_reviews rows (written by the old review form) are read as published reviews.
const LEGACY_COLS = `-r.id AS id, 'product' AS target_type, '' AS target_role, r.product_id AS target_id, IF(r.user_id IS NULL, 'guest', 'customer') AS reviewer_role, COALESCE(r.user_id, 0) AS reviewer_id,
  CONVERT(r.name USING utf8mb4) COLLATE utf8mb4_unicode_ci AS reviewer_name, r.verified_purchase AS verified, r.rating, CONVERT(r.title USING utf8mb4) COLLATE utf8mb4_unicode_ci AS title, CONVERT(r.review USING utf8mb4) COLLATE utf8mb4_unicode_ci AS body, NULL AS photos, 'published' AS status, NULL AS reply_body, NULL AS reply_at, 0 AS helpful_count, 0 AS report_count, r.created_at, 'legacy' AS source`;

/** Published reviews of one target, newest first (helpful first with sort "helpful"). Products also include legacy reviews; a business includes reviews of its products. */
export async function listReviews(ref: TargetRef, o: { limit?: number; offset?: number; sort?: "new" | "helpful" | "high" | "low" } = {}): Promise<(ReviewRow & { about?: string | null })[]> {
  const order = { new: "created_at DESC", helpful: "helpful_count DESC, created_at DESC", high: "rating DESC, created_at DESC", low: "rating ASC, created_at DESC" }[o.sort ?? "new"];
  const lim = [o.limit ?? 10, o.offset ?? 0];
  let sql: string;
  let params: unknown[];
  if (ref.type === "product") {
    sql = `SELECT * FROM (SELECT ${SKY_COLS}, NULL AS about FROM sky_reviews r WHERE r.target_type = 'product' AND r.target_id = ? AND r.status = 'published'
           UNION ALL SELECT ${LEGACY_COLS}, NULL AS about FROM product_reviews r WHERE r.product_id = ? AND r.status = 1) x ORDER BY ${order} LIMIT ? OFFSET ?`;
    params = [ref.id, ref.id, ...lim];
  } else if (ref.type === "business") {
    const col = ref.role === "retailer" ? "p.b_vendor_id = ?" : ref.role === "entrepreneur" ? "p.eb_vendor_id = ?" : ref.role === "vendor" ? "p.vendor_id = ? AND p.eb_vendor_id IS NULL AND p.b_vendor_id IS NULL" : "p.eb_vendor_id IS NULL AND p.b_vendor_id IS NULL AND COALESCE(p.vendor_id, 0) = 0 AND ? = ?";
    const bind = ref.role === "sky" ? [0, 0] : [ref.id];
    sql = `SELECT * FROM (SELECT ${SKY_COLS}, NULL AS about FROM sky_reviews r WHERE r.target_type = 'business' AND r.target_role = ? AND r.target_id = ? AND r.status = 'published'
           UNION ALL SELECT ${SKY_COLS}, SUBSTRING(p.name, 1, 80) AS about FROM sky_reviews r JOIN product_list p ON p.id = r.target_id WHERE r.target_type = 'product' AND r.status = 'published' AND ${col}
           UNION ALL SELECT ${LEGACY_COLS}, SUBSTRING(p.name, 1, 80) AS about FROM product_reviews r JOIN product_list p ON p.id = r.product_id WHERE r.status = 1 AND ${col}) x ORDER BY ${order} LIMIT ? OFFSET ?`;
    params = [ref.role ?? "", ref.id, ...bind, ...bind, ...lim];
  } else {
    sql = `SELECT ${SKY_COLS}, NULL AS about FROM sky_reviews r WHERE r.target_type = ? AND r.target_id = ? AND r.status = 'published' ORDER BY ${order.replace(/(\w+)(?= (DESC|ASC))/g, "r.$1")} LIMIT ? OFFSET ?`;
    params = [ref.type, ref.id, ...lim];
  }
  return (await query<Raw & { about?: string | null }>(sql, params)).map(shape);
}

export async function myReview(ref: TargetRef, who: Pick<Session, "role" | "uid">): Promise<ReviewRow | null> {
  const r = await one<Raw>(`SELECT ${SKY_COLS} FROM sky_reviews r WHERE r.target_type = ? AND r.target_role = ? AND r.target_id = ? AND r.reviewer_role = ? AND r.reviewer_id = ?`, [ref.type, ref.type === "business" ? ref.role ?? "" : "", ref.id, who.role, who.uid]);
  return r ? shape(r) : null;
}

export async function votedIds(reviewIds: number[], who: Pick<Session, "role" | "uid"> | null): Promise<Set<number>> {
  const ids = reviewIds.filter((i) => i > 0);
  if (!who || !ids.length) return new Set();
  const rows = await query<{ review_id: number }>("SELECT review_id FROM sky_review_votes WHERE voter_role = ? AND voter_id = ? AND review_id IN (?)", [who.role, who.uid, ids]);
  return new Set(rows.map((r) => Number(r.review_id)));
}

/** Moderation queue for /admin/visibility. */
export async function adminReviews(status: ReviewStatus | "reported", limit = 60) {
  const where = status === "reported" ? "r.report_count > 0 AND r.status <> 'hidden'" : "r.status = ?";
  const rows = await query<Raw & { target_name: string | null }>(
    `SELECT ${SKY_COLS}, r.hidden_reason,
       CASE r.target_type WHEN 'product' THEN (SELECT SUBSTRING(name, 1, 60) FROM product_list WHERE id = r.target_id)
                          WHEN 'course' THEN (SELECT title FROM tutorials WHERE id = r.target_id)
                          WHEN 'consultant' THEN (SELECT name FROM consultants WHERE id = r.target_id)
                          WHEN 'webinar' THEN (SELECT title FROM webinars WHERE id = r.target_id)
                          WHEN 'business' THEN CASE r.target_role WHEN 'entrepreneur' THEN (SELECT business_name FROM eb_vendor_list WHERE id = r.target_id)
                                                                  WHEN 'retailer' THEN (SELECT company_name FROM b_vendor_list WHERE id = r.target_id)
                                                                  WHEN 'vendor' THEN (SELECT shop_name FROM vendor_list WHERE id = r.target_id) ELSE 'Sky Brand' END
                          ELSE NULL END AS target_name
     FROM sky_reviews r WHERE ${where} ORDER BY r.created_at DESC LIMIT ?`,
    status === "reported" ? [limit] : [status, limit],
  );
  return rows.map((r) => ({ ...shape(r), target_name: r.target_name }));
}

export async function reviewCounts() {
  const r = await one<{ pending: number; reported: number; total: number }>(
    "SELECT SUM(status = 'pending') AS pending, SUM(report_count > 0 AND status <> 'hidden') AS reported, COUNT(*) AS total FROM sky_reviews",
  );
  return { pending: Number(r?.pending ?? 0), reported: Number(r?.reported ?? 0), total: Number(r?.total ?? 0) };
}

/** Reviews waiting on / written about a business owner's things (Engine & Seller "Reviews" widgets). */
export async function openReports(limit = 40) {
  return query<{ id: number; review_id: number; reason: string; reporter_role: string; created_at: string }>("SELECT id, review_id, reason, reporter_role, created_at FROM sky_review_reports WHERE status = 'open' ORDER BY created_at DESC LIMIT ?", [limit]);
}
