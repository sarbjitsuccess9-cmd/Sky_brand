"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exec, one } from "@/lib/db";
import type { ActionResult } from "@/features/admin/types";
import { saveSetting } from "./settings";
import { maybeRefreshStats } from "./stats";
import { LABELS, SCOPES, SLOTS, TARGET_TYPES } from "./types";
import { requirePermission } from "@/features/admin/access";

// Staff actions for /admin/visibility. Every one starts with requirePermission("ads", "edit") and validates with zod.
const done = (ok: boolean, message: string): ActionResult => ({ ok, message, ts: Date.now() });
const refresh = () => revalidatePath("/admin/visibility");
const dt = z.preprocess((v) => (v === "" || v == null ? null : String(v).replace("T", " ").slice(0, 19)), z.string().nullable());

const Highlight = z.object({
  id: z.coerce.number().int().positive().optional(),
  target_type: z.enum(TARGET_TYPES as [string, ...string[]]),
  target: z.string().trim().max(60).default(""), // brand → "role:id"; others → id
  scope: z.enum(SCOPES as [string, ...string[]]).default("global"),
  scope_value: z.string().trim().max(120).default(""),
  slot: z.string().trim().max(40).default(""),
  weight: z.coerce.number().int().min(1).max(100).default(50),
  label: z.enum(LABELS as [string, ...string[]]).default("Featured"),
  note: z.string().trim().max(255).default(""),
  starts_at: dt,
  ends_at: dt,
});

function parseTarget(type: string, target: string): { role: string; id: number } | null {
  if (type === "brand") {
    const [role, id] = target.split(":");
    if (role === "sky") return { role: "sky", id: 0 };
    return ["entrepreneur", "vendor", "retailer"].includes(role ?? "") && Number(id) > 0 ? { role: role!, id: Number(id) } : null;
  }
  if (type === "page") return { role: "", id: 0 };
  return Number(target) > 0 ? { role: "", id: Number(target) } : null;
}

export async function saveHighlightAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission("ads", "edit");
  const v = Highlight.safeParse(Object.fromEntries(fd));
  if (!v.success) return done(false, v.error.issues[0]?.message ?? "Check the form.");
  const d = v.data;
  const t = parseTarget(d.target_type, d.target);
  if (!t) return done(false, "Pick what to highlight.");
  if (d.scope !== "global" && !d.scope_value) return done(false, "Add the category, state, city, country or slot for this scope.");
  if (d.slot && !SLOTS.some((x) => x.value === d.slot)) return done(false, "Unknown slot.");
  if (d.starts_at && d.ends_at && d.ends_at < d.starts_at) return done(false, "The end date is before the start date.");
  const cols = [d.target_type, t.role, t.id, d.scope, d.scope === "global" ? "" : d.scope_value, d.slot, d.weight, d.label, d.note || null, d.starts_at, d.ends_at] as const;
  if (d.id) {
    await exec("UPDATE sky_highlights SET target_type = ?, target_role = ?, target_id = ?, scope = ?, scope_value = ?, slot = ?, weight = ?, label = ?, note = ?, starts_at = ?, ends_at = ? WHERE id = ? AND source = 'admin'", [...cols, d.id]);
  } else {
    await exec("INSERT INTO sky_highlights (target_type, target_role, target_id, scope, scope_value, slot, weight, label, note, starts_at, ends_at, created_by, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'admin')", [...cols, s.uid]);
  }
  refresh();
  return done(true, d.id ? "Highlight updated." : "Highlight added — it's live now.");
}

const Id = z.object({ id: z.coerce.number().int().positive() });

export async function toggleHighlightAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("ads", "edit");
  const v = Id.safeParse(Object.fromEntries(fd));
  if (!v.success) return done(false, "Highlight not found.");
  await exec("UPDATE sky_highlights SET is_active = 1 - is_active WHERE id = ?", [v.data.id]);
  refresh();
  return done(true, "Updated.");
}

export async function deleteHighlightAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("ads", "edit");
  const v = Id.safeParse(Object.fromEntries(fd));
  if (!v.success) return done(false, "Highlight not found.");
  await exec("DELETE FROM sky_highlights WHERE id = ?", [v.data.id]);
  refresh();
  return done(true, "Highlight removed.");
}

/** "Highlight this brand everywhere": one global highlight on the brand (all its products, courses, listings) in every slot. */
export async function highlightBrandEverywhereAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission("ads", "edit");
  const t = parseTarget("brand", String(fd.get("brand") ?? ""));
  if (!t) return done(false, "Pick a brand.");
  const days = Math.min(365, Math.max(0, Number(fd.get("days")) || 0));
  const exists = await one("SELECT id FROM sky_highlights WHERE target_type = 'brand' AND target_role = ? AND target_id = ? AND scope = 'global' AND slot = '' AND source = 'admin' AND is_active = 1", [t.role, t.id]);
  if (exists) return done(false, "This brand is already highlighted everywhere.");
  await exec(
    `INSERT INTO sky_highlights (target_type, target_role, target_id, scope, slot, weight, label, note, starts_at, ends_at, created_by, source)
     VALUES ('brand', ?, ?, 'global', '', 90, ?, 'Highlighted everywhere', NOW(), ${days ? "NOW() + INTERVAL ? DAY" : "NULL"}, ?, 'admin')`,
    [t.role, t.id, t.role === "sky" ? "Sky Brand" : "Featured", ...(days ? [days] : []), s.uid],
  );
  refresh();
  return done(true, "Brand highlighted everywhere.");
}

/* ── Ranking policy ─────────────────────────────────────────────────────────────────── */
const Num = (min: number, max: number) => z.coerce.number().min(min).max(max);
const Policy = z.object({
  tier_order: z.string().regex(/^(promoted|viewed|sellers|new)(,(promoted|viewed|sellers|new)){3}$/, "Put each section in exactly once."),
  c_promoted: Num(0, 24), c_viewed: Num(0, 24), c_sellers: Num(0, 24), c_new: Num(0, 24),
  w_highlight: Num(0, 10000), w_views: Num(0, 200), w_sales: Num(0, 200), w_uses: Num(0, 200), w_rating: Num(0, 200), w_fresh: Num(0, 200), w_rotate: Num(0, 50),
  p_spark: Num(0, 1000), p_ignite: Num(0, 1000), p_ascend: Num(0, 1000), p_summit: Num(0, 1000), p_titan: Num(0, 1000), p_empire: Num(0, 1000),
  f_spark: Num(0, 31), f_ignite: Num(0, 31), f_ascend: Num(0, 31), f_summit: Num(0, 31), f_titan: Num(0, 31), f_empire: Num(0, 31),
  sky_boost: Num(0, 1000), sky_max_promoted: Num(0, 24), promoted_per_page: Num(0, 24), max_per_brand: Num(1, 24), new_days: Num(1, 730),
  plan_feature_min: z.enum(["", "spark", "ignite", "ascend", "summit", "titan", "empire"]).default(""),
  bayes_prior_mean: Num(1, 5), bayes_prior_weight: Num(0, 100),
  review_daily_limit: Num(1, 50), review_auto_publish: z.string().optional(),
  profanity_words: z.string().max(2000).default(""),
  mult_global: Num(0, 5), mult_country: Num(0, 5), mult_category: Num(0, 5), mult_state: Num(0, 5), mult_city: Num(0, 5),
});

export async function saveRankPolicyAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("ads", "edit");
  const v = Policy.safeParse(Object.fromEntries(fd));
  if (!v.success) return done(false, v.error.issues[0]?.message ?? "Check the numbers.");
  const d = v.data;
  const tiers = ["spark", "ignite", "ascend", "summit", "titan", "empire"] as const;
  await Promise.all([
    saveSetting("tier_order", JSON.stringify(d.tier_order.split(","))),
    saveSetting("tier_counts", JSON.stringify({ promoted: d.c_promoted, viewed: d.c_viewed, sellers: d.c_sellers, new: d.c_new })),
    saveSetting("weights", JSON.stringify({ highlight: d.w_highlight, sky: d.sky_boost, views: d.w_views, sales: d.w_sales, uses: d.w_uses, rating: d.w_rating, fresh: d.w_fresh, rotate: d.w_rotate })),
    saveSetting("plan_points", JSON.stringify(Object.fromEntries(tiers.map((t) => [t, d[`p_${t}`]])))),
    saveSetting("plan_free_days", JSON.stringify(Object.fromEntries(tiers.map((t) => [t, d[`f_${t}`]])))),
    saveSetting("scope_multipliers", JSON.stringify({ global: d.mult_global, country: d.mult_country, category: d.mult_category, state: d.mult_state, city: d.mult_city })),
    saveSetting("sky_boost", String(d.sky_boost)),
    saveSetting("sky_max_promoted", String(d.sky_max_promoted)),
    saveSetting("promoted_per_page", String(d.promoted_per_page)),
    saveSetting("max_per_brand", String(d.max_per_brand)),
    saveSetting("new_days", String(d.new_days)),
    saveSetting("plan_feature_min", d.plan_feature_min),
    saveSetting("bayes_prior_mean", String(d.bayes_prior_mean)),
    saveSetting("bayes_prior_weight", String(d.bayes_prior_weight)),
    saveSetting("review_daily_limit", String(d.review_daily_limit)),
    saveSetting("review_auto_publish", d.review_auto_publish ? "1" : "0"),
    saveSetting("profanity_words", d.profanity_words.split(/[,\n]/).map((w) => w.trim().toLowerCase()).filter(Boolean).join(",")),
  ]);
  refresh();
  return done(true, "Ranking policy saved — it applies to the next page view.");
}

/** Quick switch: Sky Brand's own products, services and courses always boosted. */
export async function setSkyBoostAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("ads", "edit");
  const on = fd.get("on") === "1";
  await saveSetting("sky_boost_on", on ? "1" : "0");
  refresh();
  return done(true, on ? "Sky Brand's own listings are boosted everywhere." : "Sky Brand's own listings now rank like everyone else's.");
}

export async function recalcStatsAction(): Promise<ActionResult> {
  await requirePermission("ads", "edit");
  await maybeRefreshStats(true);
  refresh();
  return done(true, "Sales, uses and ratings recalculated.");
}

/* ── Ad price list ───────────────────────────────────────────────────────────────────── */
const Price = z.object({
  slot: z.string().trim().min(1).max(40),
  label: z.string().trim().min(2).max(80),
  description: z.string().trim().max(255).default(""),
  price_per_day: Num(0, 1_000_000),
  min_days: Num(1, 365),
  max_days: Num(1, 365),
  weight: Num(1, 100),
  target_types: z.string().trim().max(80).default("brand,product,course"),
  is_active: z.string().optional(),
});

export async function savePromoPriceAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("ads", "edit");
  const v = Price.safeParse(Object.fromEntries(fd));
  if (!v.success) return done(false, v.error.issues[0]?.message ?? "Check the price.");
  const d = v.data;
  if (d.max_days < d.min_days) return done(false, "Maximum days must be at least the minimum.");
  if (!SLOTS.some((s) => s.value === d.slot)) return done(false, "Unknown slot.");
  await exec(
    `INSERT INTO sky_promo_prices (slot, label, description, price_per_day, min_days, max_days, weight, target_types, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE label = VALUES(label), description = VALUES(description), price_per_day = VALUES(price_per_day), min_days = VALUES(min_days), max_days = VALUES(max_days), weight = VALUES(weight), target_types = VALUES(target_types), is_active = VALUES(is_active)`,
    [d.slot, d.label, d.description || null, d.price_per_day, d.min_days, d.max_days, d.weight, d.target_types, d.is_active ? 1 : 0],
  );
  refresh();
  return done(true, "Price saved.");
}
