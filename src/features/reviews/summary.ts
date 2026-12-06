import "server-only";
import { cache } from "react";
import { exec, one, query } from "@/lib/db";
import { getRankSettings } from "@/features/visibility/settings";
import type { Summary, TargetRef } from "./types";

// Rating aggregates (sky_rating_summary). Products also count the legacy product_reviews table; a business
// counts its own reviews plus every review of its products. bayes = (prior_mean × prior_weight + sum) / (prior_weight + n).

const BUCKETS = `SUM(ROUND(r) = 1), SUM(ROUND(r) = 2), SUM(ROUND(r) = 3), SUM(ROUND(r) = 4), SUM(ROUND(r) = 5)`;
const UPSERT = `ON DUPLICATE KEY UPDATE rating_avg = VALUES(rating_avg), rating_count = VALUES(rating_count), c1 = VALUES(c1), c2 = VALUES(c2), c3 = VALUES(c3), c4 = VALUES(c4), c5 = VALUES(c5), bayes = VALUES(bayes)`;
const COLS = `(target_type, target_role, target_id, rating_avg, rating_count, c1, c2, c3, c4, c5, bayes)`;

const PRODUCT_RATINGS = `(SELECT product_id AS t, rating AS r FROM product_reviews WHERE status = 1
   UNION ALL SELECT target_id, rating FROM sky_reviews WHERE target_type = 'product' AND status = 'published')`;

const BRAND_OF_PRODUCT = `(SELECT 'retailer' AS role, p.b_vendor_id AS id, x.r FROM ${PRODUCT_RATINGS} x JOIN product_list p ON p.id = x.t WHERE p.b_vendor_id IS NOT NULL
   UNION ALL SELECT 'entrepreneur', p.eb_vendor_id, x.r FROM ${PRODUCT_RATINGS} x JOIN product_list p ON p.id = x.t WHERE p.b_vendor_id IS NULL AND p.eb_vendor_id IS NOT NULL
   UNION ALL SELECT 'vendor', p.vendor_id, x.r FROM ${PRODUCT_RATINGS} x JOIN product_list p ON p.id = x.t WHERE p.b_vendor_id IS NULL AND p.eb_vendor_id IS NULL AND p.vendor_id > 0
   UNION ALL SELECT 'sky', 0, x.r FROM ${PRODUCT_RATINGS} x JOIN product_list p ON p.id = x.t WHERE p.b_vendor_id IS NULL AND p.eb_vendor_id IS NULL AND COALESCE(p.vendor_id, 0) = 0
   UNION ALL SELECT target_role, target_id, rating FROM sky_reviews WHERE target_type = 'business' AND status = 'published')`;

async function priors() {
  const s = await getRankSettings();
  return [s.bayesMean, s.bayesWeight] as const;
}

/** Recomputes every summary (products, businesses, other targets). Cheap enough to run every 30 minutes. */
export async function rebuildAllSummaries() {
  const [m, w] = await priors();
  await exec(
    `INSERT INTO sky_rating_summary ${COLS}
     SELECT 'product', '', t, AVG(r), COUNT(*), ${BUCKETS}, (? * ? + SUM(r)) / (? + COUNT(*)) FROM ${PRODUCT_RATINGS} y GROUP BY t ${UPSERT}`,
    [m, w, w],
  );
  await exec(
    `INSERT INTO sky_rating_summary ${COLS}
     SELECT 'business', role, id, AVG(r), COUNT(*), ${BUCKETS}, (? * ? + SUM(r)) / (? + COUNT(*)) FROM ${BRAND_OF_PRODUCT} y GROUP BY role, id ${UPSERT}`,
    [m, w, w],
  );
  await exec(
    `INSERT INTO sky_rating_summary ${COLS}
     SELECT target_type, '', target_id, AVG(rating), COUNT(*), SUM(rating = 1), SUM(rating = 2), SUM(rating = 3), SUM(rating = 4), SUM(rating = 5), (? * ? + SUM(rating)) / (? + COUNT(*))
     FROM sky_reviews WHERE status = 'published' AND target_type NOT IN ('product', 'business') GROUP BY target_type, target_id ${UPSERT}`,
    [m, w, w],
  );
}

/** Recomputes one target (and, for a product, the business behind it). Call after any review change. */
export async function refreshSummary(ref: TargetRef) {
  const [m, w] = await priors();
  const role = ref.type === "business" ? ref.role ?? "" : "";
  await exec("DELETE FROM sky_rating_summary WHERE target_type = ? AND target_role = ? AND target_id = ?", [ref.type, role, ref.id]);
  if (ref.type === "product") {
    await exec(
      `INSERT INTO sky_rating_summary ${COLS}
       SELECT 'product', '', t, AVG(r), COUNT(*), ${BUCKETS}, (? * ? + SUM(r)) / (? + COUNT(*)) FROM ${PRODUCT_RATINGS} y WHERE t = ? GROUP BY t ${UPSERT}`,
      [m, w, w, ref.id],
    );
    const p = await one<{ eb: number | null; b: number | null; v: number | null }>("SELECT eb_vendor_id AS eb, b_vendor_id AS b, vendor_id AS v FROM product_list WHERE id = ?", [ref.id]);
    if (p) {
      const brand: TargetRef = p.b ? { type: "business", role: "retailer", id: p.b } : p.eb ? { type: "business", role: "entrepreneur", id: p.eb } : p.v ? { type: "business", role: "vendor", id: p.v } : { type: "business", role: "sky", id: 0 };
      await refreshSummary(brand);
    }
  } else if (ref.type === "business") {
    await exec("DELETE FROM sky_rating_summary WHERE target_type = 'business' AND target_role = ? AND target_id = ?", [role, ref.id]);
    await exec(
      `INSERT INTO sky_rating_summary ${COLS}
       SELECT 'business', role, id, AVG(r), COUNT(*), ${BUCKETS}, (? * ? + SUM(r)) / (? + COUNT(*)) FROM ${BRAND_OF_PRODUCT} y WHERE role = ? AND id = ? GROUP BY role, id ${UPSERT}`,
      [m, w, w, role, ref.id],
    );
  } else {
    await exec(
      `INSERT INTO sky_rating_summary ${COLS}
       SELECT target_type, '', target_id, AVG(rating), COUNT(*), SUM(rating = 1), SUM(rating = 2), SUM(rating = 3), SUM(rating = 4), SUM(rating = 5), (? * ? + SUM(rating)) / (? + COUNT(*))
       FROM sky_reviews WHERE status = 'published' AND target_type = ? AND target_id = ? GROUP BY target_type, target_id ${UPSERT}`,
      [m, w, w, ref.type, ref.id],
    );
  }
}

type Row = { rating_avg: number; rating_count: number; bayes: number; c1: number; c2: number; c3: number; c4: number; c5: number };
const toSummary = (r: Row): Summary => ({ avg: Number(r.rating_avg), count: Number(r.rating_count), bayes: Number(r.bayes), dist: [r.c1, r.c2, r.c3, r.c4, r.c5].map(Number) as Summary["dist"] });

export const getSummary = cache(async (type: TargetRef["type"], id: number, role = ""): Promise<Summary | null> => {
  const r = await one<Row>("SELECT rating_avg, rating_count, bayes, c1, c2, c3, c4, c5 FROM sky_rating_summary WHERE target_type = ? AND target_role = ? AND target_id = ?", [type, type === "business" ? role : "", id]);
  return r && Number(r.rating_count) > 0 ? toSummary(r) : null;
});

/** Summaries for many targets at once (cards, directories). Key = id. */
export async function getSummaries(type: TargetRef["type"], ids: number[], role = ""): Promise<Record<number, Summary>> {
  if (!ids.length) return {};
  const rows = await query<Row & { target_id: number }>("SELECT target_id, rating_avg, rating_count, bayes, c1, c2, c3, c4, c5 FROM sky_rating_summary WHERE target_type = ? AND target_role = ? AND target_id IN (?)", [type, type === "business" ? role : "", ids]);
  return Object.fromEntries(rows.map((r) => [Number(r.target_id), toSummary(r)]));
}
