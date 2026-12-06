import "server-only";
import { PLAN_TIERS, pickPromoted } from "./scoring";
import { PLAN_RANK_SQL, productCandidates } from "./candidates";
import { getActiveHighlights, getRankSettings } from "./settings";
import { maybeRefreshStats } from "./stats";
import { SELLER_ID_SQL, SELLER_ROLE_SQL } from "@/features/catalog/channels";
import type { RankContext, TierItem } from "./types";

export type RankedOrder = { sql: string; params: unknown[]; promoted: Map<number, TierItem> };

/**
 * Flat ordering for product listings (shop, category, search) — same policy as the tiered sections.
 * Promoted products (explicit highlight → Sky-own → plan Featured; capped, one brand can't take the page) are pinned first,
 * the rest follow by plan + Sky boost + popularity + sales + Bayesian rating + freshness.
 * `whereSql`/`params` are the listing's own WHERE (aliases p, c, e, bv, vv, pc) so only products that match the filters get pinned.
 * Usage: const o = await rankedOrderBy({ whereSql, params, ctx }); `… ORDER BY ${o.sql}, p.id DESC` with [...whereParams, ...o.params].
 */
export async function rankedOrderBy(a: { whereSql: string; params: unknown[]; ctx: RankContext; pin?: boolean }): Promise<RankedOrder> {
  void maybeRefreshStats();
  const [s, highlights] = await Promise.all([getRankSettings(), getActiveHighlights()]);
  const promoted = new Map<number, TierItem>();
  if (a.pin !== false) {
    const pool = await productCandidates({ whereSql: a.whereSql, params: a.params, limit: 300 });
    for (const t of pickPromoted(pool, highlights, a.ctx, s)) promoted.set(t.item.id, t);
  }
  const ids = [...promoted.keys()];
  const parts: string[] = [];
  const params: unknown[] = [];
  if (ids.length) {
    parts.push("IF(p.id IN (?), FIELD(p.id, ?), 999)");
    params.push(ids, ids);
  }
  const w = s.weights;
  const rating = `COALESCE((SELECT x.bayes FROM sky_rating_summary x WHERE x.target_type = 'product' AND x.target_role = '' AND x.target_id = p.id AND x.rating_count > 0),
      (SELECT x.bayes FROM sky_rating_summary x WHERE x.target_type = 'business' AND x.target_role = ${SELLER_ROLE_SQL} AND x.target_id = ${SELLER_ID_SQL}), ?)`;
  const organic = `-(COALESCE(ELT(NULLIF(${PLAN_RANK_SQL}, 0), ?, ?, ?, ?, ?, ?), 0)
    + IF(${SELLER_ROLE_SQL} = 'sky', ?, 0)
    + ? * LN(1 + p.total_views * 0.2 + p.month_views + p.week_views * 2 + p.today_views * 3)
    + ? * LN(1 + COALESCE((SELECT x.sales_30d FROM sky_rank_stats x WHERE x.target_type = 'product' AND x.target_id = p.id), 0))
    + ? * (${rating} - 3)
    + ? / (1 + DATEDIFF(NOW(), p.date_created) / 30))`;
  parts.push(organic);
  params.push(...PLAN_TIERS.map((t) => s.planPoints[t]), s.skyBoostOn ? s.skyBoost : 0, w.views, w.sales, w.rating, s.bayesMean, w.fresh);
  return { sql: parts.join(", "), params, promoted };
}
