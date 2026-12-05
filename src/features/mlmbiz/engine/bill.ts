// Resource-based quote for a plan. Pure: the server recomputes it from the saved plan (the browser's number is never trusted).
import { renderMsg, M } from "./messages/en";
import { resolved } from "./params";
import { costOf } from "./plugins/registry";
import "./plugins/index";
import type { Msg, Plan } from "./types";

export const GST_PERCENT = 18;
export const BANDS = { normal: { min: 9000, max: 15000 }, powerful: { min: 20000, max: 25000 } } as const;

export const CAPACITY_TIERS = [
  { members: 250, price: 0, label: "Up to 250 members" },
  { members: 1000, price: 1500, label: "Up to 1,000 members" },
  { members: 5000, price: 3500, label: "Up to 5,000 members" },
  { members: 25000, price: 7000, label: "Up to 25,000 members" },
  { members: 100000, price: 12000, label: "Up to 1,00,000 members" },
] as const;

export const FEATURES = [
  { id: "auto_cycle", label: "Sky team runs your cycle close", help: "We close caps, flush and pools on schedule so you never have to.", price: 1500 },
  { id: "priority_support", label: "Priority MLM support desk", help: "Chat and call line that answers first.", price: 1500 },
  { id: "launch_call", label: "Launch call with a compliance expert", help: "A 45-minute walkthrough of your plan before you go live.", price: 1000 },
] as const;

const BASE = 5000;
// label / detail are English fallbacks; labelMsg / detailMsg are the translatable forms.
export type BillLine = { label: string; detail: string; amount: number; labelMsg: Msg; detailMsg: Msg };
export type Quote = { lines: BillLine[]; raw: number; subtotal: number; tier: "normal" | "powerful" | "custom"; gstPercent: number; gst: number; total: number; needsCall: boolean };
const line = (labelMsg: Msg, detailMsg: Msg, amount: number): BillLine => ({ label: renderMsg(labelMsg), detail: renderMsg(detailMsg), amount, labelMsg, detailMsg });

export function quoteBill(plan: Plan, capacity: number, features: string[]): Quote {
  const lines: BillLine[] = [line(M("bill.platform"), M("bill.platform_d"), BASE)];
  for (const c of plan.components) {
    const p = resolved(c);
    const amount = costOf(c.type, p);
    const lv = Number(p.levels ?? p.depth ?? p.gens ?? 0);
    const label: Msg = c.type === "extra" ? M("bill.custom_named", { name: String(p.name || "Custom bonus") }) : M(`comp.${c.type}`);
    lines.push(line(label, ["unilevel", "repurchase", "matrix", "upline_levels"].includes(c.type) && lv > 5 ? M("bill.levels_d", { n: lv, extra: lv - 5 }) : M("bill.component_d"), amount));
  }
  if (plan.ranks.length > 3) lines.push(line(M("bill.ranks"), M("bill.ranks_d", { n: plan.ranks.length }), (plan.ranks.length - 3) * 350));
  // Resources beyond the components: offers with their own payouts, subscriptions (renewal engine), rank rules, payout settings, caps.
  const offers = plan.offers ?? [];
  if (offers.length > 2) lines.push(line(M("bill.offers"), M("bill.offers_d", { n: offers.length }), (offers.length - 2) * 300));
  const custom = offers.filter((o) => Object.values(o.payouts ?? {}).some((v) => v !== undefined)).length;
  if (custom) lines.push(line(M("bill.offer_payouts"), M("bill.offer_payouts_d", { n: custom }), 400 + custom * 150));
  if (offers.some((o) => o.kind === "subscription")) lines.push(line(M("bill.subscriptions"), M("bill.subscriptions_d"), 600));
  if (plan.ranks.some((r) => (r.minCycles ?? 0) > 0 || (r.minLegDirects ?? 0) > 0 || (r.minActiveMonths ?? 0) > 0)) lines.push(line(M("bill.rank_rules"), M("bill.rank_rules_d"), 500));
  if (plan.ranks.some((r) => (r.rewardCash ?? 0) > 0 || (r.boostPct ?? 0) > 0 || (r.capLift ?? 0) > 0)) lines.push(line(M("bill.rank_rewards"), M("bill.rank_rewards_d"), 500));
  const pr = plan.rules.payout;
  if (pr && (pr.adminChargePct > 0 || pr.tdsPct > 0)) lines.push(line(M("bill.payout_settings"), M("bill.payout_settings_d"), 400));
  if ((plan.rules.capDailyAll ?? 0) > 0 || (plan.rules.capWeeklyAll ?? 0) > 0) lines.push(line(M("bill.plan_caps"), M("bill.plan_caps_d"), 300));
  if (plan.components.some((c) => resolved(c).requires && resolved(c).requires !== "none")) lines.push(line(M("bill.gates"), M("bill.gates_d"), 300));
  const cap = CAPACITY_TIERS.find((t) => capacity <= t.members) ?? CAPACITY_TIERS[CAPACITY_TIERS.length - 1]!;
  if (cap.price > 0) lines.push(line(M("bill.capacity"), M("bill.capacity_d", { n: cap.members }), cap.price));
  for (const f of FEATURES) if (features.includes(f.id)) lines.push(line(M(`bill.feature.${f.id}`), M("bill.addon"), f.price));
  const raw = lines.reduce((t, l) => t + l.amount, 0);
  let tier: Quote["tier"] = "normal";
  let subtotal = Math.min(BANDS.normal.max, Math.max(BANDS.normal.min, raw));
  if (raw > BANDS.normal.max) {
    tier = "powerful";
    subtotal = Math.min(BANDS.powerful.max, Math.max(BANDS.powerful.min, raw));
  }
  const needsCall = raw > BANDS.powerful.max;
  if (needsCall) tier = "custom";
  if (subtotal !== raw) lines.push(line(M(tier === "normal" ? "bill.band_normal" : "bill.band_powerful"), M(tier === "normal" ? "bill.band_normal_d" : "bill.band_powerful_d"), subtotal - raw));
  const gst = Math.round(subtotal * GST_PERCENT) / 100;
  return { lines, raw, subtotal, tier, gstPercent: GST_PERCENT, gst, total: subtotal + gst, needsCall };
}
