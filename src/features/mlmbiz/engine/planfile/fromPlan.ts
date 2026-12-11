// Engine Plan → SkyPlan file (the inverse of toPlan). toPlan(fromPlan(plan)) gives the same plan back.
import { defaultParams } from "../params";
import type { ParamValue, Plan } from "../types";
import { SKYPLAN_VERSION, type SkyPlan } from "./schema";
import { VOLUME_KEYS } from "./toPlan";

type Vol = NonNullable<SkyPlan["volume"]>;
const def = (v: unknown) => JSON.stringify(v);

/** The `volume` section for a money-mode binary — null when the component uses anything volume can't express (then it stays a `payouts` entry). */
export function binaryToVolume(params: Record<string, ParamValue>): Omit<Vol, "basis"> | null {
  if (params.mode !== "money" && params.mode !== "count") return null;
  const base = defaultParams("binary");
  for (const k of Object.keys(base)) if (!(VOLUME_KEYS as readonly string[]).includes(k) && def(params[k]) !== def(base[k])) return null;
  const n = (k: string) => Number(params[k]) || 0;
  const v: Omit<Vol, "basis"> = { pairRatios: String(params.pairRatios).split(",").map((x) => x.trim()).filter(Boolean), firstPairDouble: params.openingDouble === "weaker" ? "weaker" : "stronger", pay: { ...(n("fixed") > 0 ? { fixed: n("fixed") } : { pct: n("payPct") }), ...(params.payOn === "large" ? { on: "large" as const } : {}) }, carry: params.carry as "forever" | "limited" | "none", capFlush: params.capFlush === "flush" ? "flush" : "carry" };
  if (n("minLeft") || n("minRight")) v.legMin = [n("minLeft"), n("minRight")];
  if (v.carry === "limited") v.carryMax = n("carryMax");
  if (n("reqLeft") || n("reqRight")) v.requireDirects = { left: n("reqLeft"), right: n("reqRight") };
  const caps: NonNullable<Vol["caps"]> = {};
  if (n("capDaily")) caps.daily = n("capDaily");
  if (n("capWeekly")) caps.weekly = n("capWeekly");
  if (n("capCycle")) caps.cycle = n("capCycle");
  if (Object.keys(caps).length) v.caps = caps;
  return v;
}

export function fromPlan(plan: Plan): SkyPlan {
  const f: SkyPlan = { skyplan: SKYPLAN_VERSION };
  if (plan.structure) f.structure = plan.structure as SkyPlan["structure"];
  let skipFirst = false;
  const first = plan.components[0];
  const vol = first && first.type === "binary" ? binaryToVolume(first.params) : null;
  if (vol && first!.id === "binary") { f.volume = { basis: first!.params.mode === "count" ? "count" : plan.volume?.basis ?? "pv", ...(plan.volume?.expr ? { expr: plan.volume.expr } : {}), ...vol }; skipFirst = true; }
  else if (plan.volume) f.volume = { basis: plan.volume.basis, ...(plan.volume.expr ? { expr: plan.volume.expr } : {}) };
  const payouts = plan.components.filter((c, i) => c.type !== "custom_rules" && !(skipFirst && i === 0));
  if (payouts.length) f.payouts = payouts.map((c) => ({ use: c.type, id: c.id, params: c.params }));
  if (plan.offers) f.offers = plan.offers.map((o) => ({
    id: o.id, name: o.name, kind: o.kind, price: o.price, pv: o.pv,
    ...(o.binaryValue !== undefined ? { binaryValue: o.binaryValue } : {}), ...(o.cycle ? { cycle: o.cycle } : {}), ...(o.minAmount !== undefined ? { minAmount: o.minAmount } : {}),
    ...(o.payouts.directBonus !== undefined ? { directIncome: o.payouts.directBonus } : {}), ...(o.payouts.spillPayout !== undefined ? { spillIncome: o.payouts.spillPayout } : {}),
    ...(o.payouts.repurchasePct !== undefined ? { repurchasePct: o.payouts.repurchasePct } : {}), ...(o.payouts.levelPcts ? { levelPcts: o.payouts.levelPcts } : {}), ...(o.payouts.pairPayout !== undefined ? { pairPayout: o.payouts.pairPayout } : {}),
  }));
  if (plan.payoutRules?.length) f.rules = plan.payoutRules as SkyPlan["rules"];
  if (plan.ranks.length) f.ranks = plan.ranks;
  const { payout, ...settings } = plan.rules;
  f.settings = Object.fromEntries(Object.entries(settings).filter(([, v]) => v !== undefined));
  if (payout) f.payout = payout;
  if (plan.labels) f.labels = plan.labels;
  return f;
}
