// SkyPlan file → engine Plan. Pure. The file is sugar: `volume` becomes a money-mode binary component, `offers[].incomes` become payout rules,
// `rules` run through the custom_rules plugin, `payouts[]` are plugin components as they are.
import { defaultParams } from "../params";
import { DEFAULT_RULES } from "../templates";
import type { Component, ComponentType, CustomRule, Offer, ParamValue, Plan, Rank, Rules, StructureSpec } from "../types";
import type { SkyPlan } from "./schema";

type Vol = NonNullable<SkyPlan["volume"]>;
/** Binary params that `volume` controls; everything else stays at the plugin default. */
export const VOLUME_KEYS = ["mode", "pairRatios", "openingDouble", "payPct", "payOn", "fixed", "minLeft", "minRight", "carry", "carryMax", "capFlush", "capDaily", "capWeekly", "capCycle", "reqLeft", "reqRight"] as const;

export function volumeToBinary(v: Vol): Record<string, ParamValue> {
  return {
    mode: v.basis === "count" ? "count" : "money", pairRatios: (v.pairRatios?.length ? v.pairRatios : ["1:2", "1:1"]).join(","), openingDouble: v.firstPairDouble ?? "stronger",
    payPct: v.pay?.pct ?? 100, payOn: v.pay?.on ?? "small", fixed: v.pay?.fixed ?? 0, minLeft: v.legMin?.[0] ?? 0, minRight: v.legMin?.[1] ?? 0,
    carry: v.carry ?? "forever", carryMax: v.carryMax ?? 5000, capFlush: v.capFlush ?? "carry",
    capDaily: v.caps?.daily ?? 0, capWeekly: v.caps?.weekly ?? 0, capCycle: v.caps?.cycle ?? 0,
    reqLeft: v.requireDirects?.left ?? 0, reqRight: v.requireDirects?.right ?? 0,
  };
}

const rank = (r: NonNullable<SkyPlan["ranks"]>[number]): Rank => ({ ...r, name: r.name, minGroupPV: r.minGroupPV ?? 0, minDirects: r.minDirects ?? 0, minPersonalPV: r.minPersonalPV ?? 0, pct: r.pct ?? 0, poolShares: r.poolShares ?? 0, capDaily: r.capDaily ?? 0 });

export function toPlan(f: SkyPlan): Plan {
  const settings = Object.fromEntries(Object.entries(f.settings ?? {}).filter(([, v]) => v !== undefined));
  const rules: Rules = { ...DEFAULT_RULES, ...settings } as Rules;
  const sp = f.structure?.placement;
  if (sp) rules.placement = sp === "manual" || sp === "custom" ? "manual" : "auto";
  if (sp === "extreme") rules.placeBy = "extreme";
  if (sp === "breadth" || sp === "balance") rules.placeBy = "breadth";
  if (f.payout) rules.payout = { adminChargePct: f.payout.adminChargePct ?? 0, tdsPct: f.payout.tdsPct ?? 0, minWithdrawal: f.payout.minWithdrawal ?? 0, payoutDay: f.payout.payoutDay ?? 0 };

  const components: Component[] = [];
  const used = new Set<string>();
  const uid = (base: string) => { let id = base, n = 2; while (used.has(id)) id = `${base}-${n++}`; used.add(id); return id; };
  const legs = f.structure?.legs;
  if (f.volume && (legs === undefined || legs === 2) && (f.volume.pairRatios || f.volume.pay || f.volume.legMin || f.volume.requireDirects || f.volume.carry || f.volume.caps || f.volume.firstPairDouble))
    components.push({ id: uid("binary"), type: "binary", params: { ...defaultParams("binary"), ...volumeToBinary(f.volume) } });
  for (const p of f.payouts ?? []) components.push({ id: uid(p.id ?? p.use), type: p.use as ComponentType, params: { ...defaultParams(p.use as ComponentType), ...(p.params ?? {}) } });

  const payoutRules: CustomRule[] = [...((f.rules ?? []) as CustomRule[])];
  const offers: Offer[] | undefined = f.offers?.map((o) => {
    const payouts: Offer["payouts"] = {};
    if (o.directIncome !== undefined) payouts.directBonus = o.directIncome;
    if (o.spillIncome !== undefined) payouts.spillPayout = o.spillIncome;
    if (o.repurchasePct !== undefined) payouts.repurchasePct = o.repurchasePct;
    if (o.levelPcts) payouts.levelPcts = o.levelPcts;
    if (o.pairPayout !== undefined) payouts.pairPayout = o.pairPayout;
    (o.incomes ?? []).forEach((inc, i) => payoutRules.push({ id: `income-${o.id}-${i + 1}`, name: inc.name, on: "order", who: inc.to ?? "sponsor", amount: { fixed: inc.amount }, products: [o.id] }));
    return { id: o.id, kind: o.kind ?? (o.price > 0 ? "joining_pack" : "free_join"), name: o.name, price: o.price, pv: o.pv ?? o.price, ...(o.binaryValue !== undefined ? { binaryValue: o.binaryValue } : {}), ...(o.cycle ? { cycle: o.cycle } : {}), ...(o.minAmount !== undefined ? { minAmount: o.minAmount } : {}), payouts };
  });
  if (payoutRules.length) components.push({ id: uid("custom_rules"), type: "custom_rules", params: { count: payoutRules.length } });

  const plan: Plan = { components, ranks: (f.ranks ?? []).map(rank), rules };
  if (offers) plan.offers = offers;
  if (f.volume) plan.volume = { basis: f.volume.basis, ...(f.volume.expr ? { expr: f.volume.expr } : {}) };
  if (f.structure) plan.structure = f.structure as StructureSpec;
  if (payoutRules.length) plan.payoutRules = payoutRules;
  if (f.labels) plan.labels = f.labels;
  return plan;
}
