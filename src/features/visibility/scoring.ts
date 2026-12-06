// Ranking engine — pure functions. No database, no clock except the `now` you pass in, so they are easy to test.
// score = highlight boost (explicit highlight beats everything) + Sky-own boost + plan tier + popularity + sales
//         + Bayesian rating + freshness (+ a small hourly rotation so equals take turns).
import { PLAN_RANK, type PlanTier } from "@/features/home/planRank";
import type { Highlight, HighlightLabel, RankContext, RankItem, RankSettings, TierItem, TierKey, TierSection } from "./types";
import { TIER_META } from "./types";

export const DEFAULT_SETTINGS: RankSettings = {
  tierOrder: ["promoted", "viewed", "sellers", "new"],
  tierCounts: { promoted: 6, viewed: 8, sellers: 8, new: 8 },
  weights: { highlight: 1000, sky: 150, views: 10, sales: 14, uses: 12, rating: 22, fresh: 18, rotate: 6 },
  planPoints: { spark: 10, ignite: 25, ascend: 45, summit: 70, titan: 100, empire: 140 },
  skyBoostOn: true,
  skyBoost: 150,
  skyMaxPromoted: 2,
  promotedPerPage: 6,
  maxPerBrand: 2,
  newDays: 120,
  planFeatureMin: "summit",
  planFreeDays: { spark: 0, ignite: 2, ascend: 5, summit: 10, titan: 20, empire: 40 },
  scopeMultipliers: { global: 1, country: 0.9, category: 0.6, state: 0.5, city: 0.3 },
  bayesMean: 3.8,
  bayesWeight: 5,
  reviewAutoPublish: true,
  reviewDailyLimit: 5,
  profanity: [],
};

const TIERS: TierKey[] = ["promoted", "viewed", "sellers", "new"];
const PLAN_ORDER: PlanTier[] = ["spark", "ignite", "ascend", "summit", "titan", "empire"];
export const PLAN_TIERS = PLAN_ORDER;

const num = (v: unknown, d: number) => (Number.isFinite(Number(v)) && v !== "" && v !== null ? Number(v) : d);
function json<T>(raw: string | undefined, d: T): T {
  if (!raw) return d;
  try {
    const v = JSON.parse(raw);
    return v && typeof v === "object" ? (v as T) : d;
  } catch {
    return d;
  }
}

/** Builds settings from the sky_rank_settings rows (missing or broken values fall back to the defaults). */
export function parseSettings(rows: Record<string, string>): RankSettings {
  const d = DEFAULT_SETTINGS;
  const order = json<string[]>(rows.tier_order, d.tierOrder).filter((t): t is TierKey => TIERS.includes(t as TierKey));
  const tierOrder = [...new Set([...order, ...TIERS])] as TierKey[];
  const min = String(rows.plan_feature_min ?? d.planFeatureMin).toLowerCase();
  return {
    tierOrder,
    tierCounts: { ...d.tierCounts, ...json(rows.tier_counts, {}) },
    weights: { ...d.weights, ...json(rows.weights, {}) },
    planPoints: { ...d.planPoints, ...json(rows.plan_points, {}) },
    skyBoostOn: rows.sky_boost_on === undefined ? d.skyBoostOn : rows.sky_boost_on === "1",
    skyBoost: num(rows.sky_boost, d.skyBoost),
    skyMaxPromoted: Math.max(0, Math.round(num(rows.sky_max_promoted, d.skyMaxPromoted))),
    promotedPerPage: Math.max(0, Math.round(num(rows.promoted_per_page, d.promotedPerPage))),
    maxPerBrand: Math.max(1, Math.round(num(rows.max_per_brand, d.maxPerBrand))),
    newDays: Math.max(1, Math.round(num(rows.new_days, d.newDays))),
    planFeatureMin: PLAN_ORDER.includes(min as PlanTier) ? (min as PlanTier) : "",
    planFreeDays: { ...d.planFreeDays, ...json(rows.plan_free_days, {}) },
    scopeMultipliers: { ...d.scopeMultipliers, ...json(rows.scope_multipliers, {}) },
    bayesMean: num(rows.bayes_prior_mean, d.bayesMean),
    bayesWeight: Math.max(0, num(rows.bayes_prior_weight, d.bayesWeight)),
    reviewAutoPublish: rows.review_auto_publish === undefined ? d.reviewAutoPublish : rows.review_auto_publish === "1",
    reviewDailyLimit: Math.max(1, Math.round(num(rows.review_daily_limit, d.reviewDailyLimit))),
    profanity: String(rows.profanity_words ?? "").split(",").map((w) => w.trim().toLowerCase()).filter(Boolean),
  };
}

/** (prior × weight + sum) / (weight + n): one 5-star review does not beat two hundred 4.6s. */
export const bayesian = (sum: number, n: number, mean: number, weight: number) => (mean * weight + sum) / (weight + n);

/** Plan points for a rank 0..6 (0 = no plan). */
export function planPointsOf(rank: number, s: RankSettings): number {
  const tier = PLAN_ORDER[Math.min(6, Math.max(0, Math.round(rank))) - 1];
  return tier ? Number(s.planPoints[tier] ?? 0) : 0;
}

const norm = (v: unknown) => String(v ?? "").trim().toLowerCase();
const slotsOf = (ctx: RankContext) => (ctx.slot === undefined ? [] : Array.isArray(ctx.slot) ? ctx.slot : [ctx.slot]);

/** Window + scope + slot check (does NOT look at what the highlight targets). */
export function highlightApplies(h: Highlight, ctx: RankContext): boolean {
  if (!h.is_active) return false;
  const now = (ctx.now ?? new Date()).getTime();
  const t = (v: string | null) => (v ? new Date(v.replace(" ", "T")).getTime() : null);
  const from = t(h.starts_at);
  const to = t(h.ends_at);
  if (from !== null && from > now) return false;
  if (to !== null && to < now) return false;
  const slots = slotsOf(ctx);
  if (h.slot && !slots.includes(h.slot)) return false;
  switch (h.scope) {
    case "global":
      return true;
    case "category":
      return ctx.categoryId != null && Number(h.scope_value) === Number(ctx.categoryId);
    case "state":
      return !!ctx.state && norm(ctx.state) === norm(h.scope_value);
    case "city":
      return !!ctx.city && norm(ctx.city) === norm(h.scope_value);
    case "country":
      return norm(ctx.country ?? "india") === norm(h.scope_value);
    case "page-slot":
      return slots.includes(h.scope_value);
  }
}

/** Does this highlight point at this item (the item itself, its brand or its category)? */
export function highlightTargets(h: Highlight, item: Pick<RankItem, "kind" | "id" | "brandRole" | "brandId" | "isSky" | "categoryId">): boolean {
  switch (h.target_type) {
    case "product":
    case "course":
    case "service":
    case "webinar":
      return h.target_type === item.kind && Number(h.target_id) === item.id;
    case "brand":
      return h.target_role === "sky" ? item.isSky : h.target_role === item.brandRole && Number(h.target_id) === item.brandId;
    case "category":
      return item.kind === "product" && item.categoryId != null && Number(h.target_id) === item.categoryId;
    default:
      return false;
  }
}

/** Strongest applicable explicit highlight (higher weight first; paid ad wins a tie over an admin one only by id order). */
export function bestHighlight(item: RankItem, highlights: Highlight[], ctx: RankContext): Highlight | null {
  let best: Highlight | null = null;
  for (const h of highlights) {
    if (!highlightApplies(h, ctx) || !highlightTargets(h, item)) continue;
    if (!best || h.weight > best.weight || (h.weight === best.weight && h.id < best.id)) best = h;
  }
  return best;
}

const daysSince = (iso: string | null, now: Date) => (iso ? Math.max(0, (now.getTime() - new Date(iso.replace(" ", "T")).getTime()) / 86_400_000) : 9999);
const rotation = (id: number, now: Date, amount: number) => ((((id * 2654435761) >>> 0) + Math.floor(now.getTime() / 3_600_000) * 40503) % 1000) / 1000 * amount;

export const popularity = (i: RankItem, s: RankSettings) => s.weights.views * Math.log(1 + i.views) + s.weights.uses * Math.log(1 + i.uses);
export const sellingPower = (i: RankItem, s: RankSettings) => s.weights.sales * Math.log(1 + i.sales) + ratingPoints(i, s);
export const ratingPoints = (i: RankItem, s: RankSettings) => s.weights.rating * ((i.rating ?? s.bayesMean) - 3);
const freshPoints = (i: RankItem, now: Date, s: RankSettings) => s.weights.fresh / (1 + daysSince(i.createdAt, now) / 30);

/** Organic score: plan + Sky boost + popularity + sales + rating + a little freshness. */
export function organicScore(i: RankItem, s: RankSettings, now = new Date()): number {
  return planPointsOf(i.planRank, s) + (i.isSky && s.skyBoostOn ? s.skyBoost : 0) + popularity(i, s) + s.weights.sales * Math.log(1 + i.sales) + ratingPoints(i, s) + freshPoints(i, now, s);
}

/** Why an item is in the promoted section (null = not promotable). */
export function promotion(i: RankItem, highlights: Highlight[], ctx: RankContext, s: RankSettings): TierItem | null {
  const h = bestHighlight(i, highlights, ctx);
  if (h) return { item: i, label: h.label, highlightId: h.id, source: "highlight" };
  if (i.isSky && s.skyBoostOn) return { item: i, label: "Sky Brand", highlightId: null, source: "sky" };
  const min = s.planFeatureMin ? PLAN_RANK[s.planFeatureMin] : 0;
  if (min && !i.isSky && i.planRank >= min) return { item: i, label: "Featured", highlightId: null, source: "plan" };
  return null;
}

export function promotedScore(t: TierItem, highlights: Highlight[], s: RankSettings, now: Date): number {
  const h = t.highlightId ? highlights.find((x) => x.id === t.highlightId) : null;
  return (h ? h.weight * s.weights.highlight : 0) + organicScore(t.item, s, now) + rotation(t.item.id, now, s.weights.rotate);
}

/** Keeps order, lets one brand take at most `max` places. */
export function diversify<T>(list: T[], key: (t: T) => string, max: number): T[] {
  const seen = new Map<string, number>();
  return list.filter((t) => {
    const k = key(t);
    const n = seen.get(k) ?? 0;
    if (n >= max) return false;
    seen.set(k, n + 1);
    return true;
  });
}
const brandKey = (i: RankItem, perItemForSky: boolean) => (i.isSky ? (perItemForSky ? `sky:${i.kind}:${i.id}` : "sky") : `${i.brandRole}:${i.brandId}`);

/** The promoted section: explicit highlights first, then Sky-own, then plan Featured; capped, one brand can't take it all. */
export function pickPromoted(items: RankItem[], highlights: Highlight[], ctx: RankContext, s: RankSettings, limit = s.promotedPerPage): TierItem[] {
  const now = ctx.now ?? new Date();
  const cands = items.map((i) => promotion(i, highlights, ctx, s)).filter((t): t is TierItem => t !== null);
  cands.sort((a, b) => promotedScore(b, highlights, s, now) - promotedScore(a, highlights, s, now));
  const out: TierItem[] = [];
  const perBrand = new Map<string, number>();
  let sky = 0;
  for (const t of cands) {
    if (out.length >= Math.min(limit, s.promotedPerPage)) break;
    if (t.source === "sky") {
      if (sky >= s.skyMaxPromoted) continue;
      sky++;
    }
    const k = brandKey(t.item, t.source === "sky");
    const n = perBrand.get(k) ?? 0;
    if (n >= s.maxPerBrand) continue;
    perBrand.set(k, n + 1);
    out.push(t);
  }
  return out;
}

/** ① promoted ② most viewed & used ③ top sellers ④ new sellers — in the admin's order, no item twice. */
export function buildSections(items: RankItem[], highlights: Highlight[], ctx: RankContext, s: RankSettings, limit?: number): TierSection[] {
  const now = ctx.now ?? new Date();
  const used = new Set<string>();
  const key = (i: RankItem) => `${i.kind}:${i.id}`;
  const take = (t: TierKey, list: RankItem[]): TierItem[] => {
    const n = Math.min(limit ?? 99, s.tierCounts[t]);
    return diversify(list.filter((i) => !used.has(key(i))), (i) => brandKey(i, true), s.maxPerBrand)
      .slice(0, n)
      .map((item) => ({ item, label: null, highlightId: null, source: null }) as TierItem);
  };
  const done = new Map<TierKey, TierItem[]>();
  for (const t of s.tierOrder) {
    let picked: TierItem[] = [];
    if (t === "promoted") {
      picked = pickPromoted(items, highlights, ctx, s, Math.min(limit ?? 99, s.tierCounts.promoted));
    } else if (t === "viewed") {
      picked = take(t, [...items].filter((i) => i.views > 0 || i.uses > 0).sort((a, b) => popularity(b, s) - popularity(a, s)));
    } else if (t === "sellers") {
      picked = take(t, [...items].filter((i) => i.sales > 0).sort((a, b) => sellingPower(b, s) - sellingPower(a, s)));
    } else {
      const fresh = (i: RankItem) => daysSince(i.isSky ? i.createdAt : i.brandCreatedAt ?? i.createdAt, now);
      picked = take(t, [...items].filter((i) => fresh(i) <= s.newDays).sort((a, b) => fresh(a) - fresh(b) || organicScore(b, s, now) - organicScore(a, s, now)));
    }
    picked.forEach((p) => used.add(key(p.item)));
    done.set(t, picked);
  }
  return s.tierOrder.map((t) => ({ key: t, title: TIER_META[t].title, blurb: TIER_META[t].blurb, items: done.get(t) ?? [] })).filter((sec) => sec.items.length > 0);
}

/** Display label for a TierItem's chip. */
export const chipTone = (l: HighlightLabel | null) => (l === "Sponsored" ? "sponsored" : l === "Sky Brand" ? "sky" : l === "Featured" ? "featured" : "none");
