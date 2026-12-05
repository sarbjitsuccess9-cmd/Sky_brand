// Pure helpers for the builder UI: the business-model intake (local shape), template ranking, presets, story + health.
// Nothing here talks to the server. When engine/intake.ts (fork I) lands, `workedExamples` can replace `buildStory`'s lines.
import { buildTree, evaluateEvent, matrixWidth, simulate, structureOf, type SimResult } from "../engine/evaluate";
import { PARAM_DEFS, resolved, TYPE_LABEL } from "../engine/params";
import type { Template } from "../engine/templates";
import type { ComponentType, Offer, OfferPayouts, Payout, Plan, Side, SimNode, State } from "../engine/types";
import type { Intake } from "../engine/intake";

export type ModelKind = "pack" | "subscription" | "products" | "free" | "mix";
export type OfferKind = "pack" | "subscription" | "product" | "free";
export type BizOffer = { id: string; kind: OfferKind; name: string; price: number; pv: number; period: "monthly" | "quarterly" | "yearly"; payouts: OfferPayouts };
export type BizIntake = { model: ModelKind | null; offers: BizOffer[]; minJoin: number; expected: number; adminPct: number; tdsPct: number; minWithdraw: number; payoutDay: number };

export const inr = (n: number) => `₹${(Math.round(n * 100) / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
let oid = 0;
export const newOffer = (kind: OfferKind, patch: Partial<BizOffer> = {}): BizOffer => ({
  id: `o${Date.now().toString(36)}${(++oid).toString(36)}`,
  kind,
  name: kind === "pack" ? "Starter pack" : kind === "subscription" ? "Monthly membership" : kind === "product" ? "Wellness kit" : "Free membership",
  price: kind === "pack" ? 2500 : kind === "subscription" ? 999 : kind === "product" ? 1200 : 0,
  pv: kind === "pack" ? 2500 : kind === "subscription" ? 999 : kind === "product" ? 1000 : 0,
  period: "monthly",
  payouts: {},
  ...patch,
});

export const MODELS: { key: ModelKind; title: string; sub: string; tone: string; offers: OfferKind[]; min: string }[] = [
  { key: "pack", title: "Paid joining pack", sub: "People pay once to join and get a starter pack.", tone: "sky", offers: ["pack"], min: "Smallest joining amount" },
  { key: "subscription", title: "Subscription", sub: "A monthly or yearly fee keeps members active.", tone: "violet", offers: ["subscription"], min: "Smallest subscription to count as active" },
  { key: "products", title: "Buy products", sub: "Members earn by buying and re-buying your products.", tone: "emerald", offers: ["product"], min: "Smallest purchase to count as active" },
  { key: "free", title: "Free joining", sub: "Joining costs nothing. People earn when products sell.", tone: "orange", offers: ["free", "product"], min: "Smallest monthly purchase to stay active" },
  { key: "mix", title: "A mix of these", sub: "A joining pack, a subscription and products together.", tone: "rose", offers: ["pack", "subscription", "product"], min: "Smallest amount to count as active" },
];

export const defaultIntake = (capacity = 250): BizIntake => ({ model: null, offers: [], minJoin: 0, expected: capacity, adminPct: 5, tdsPct: 5, minWithdraw: 500, payoutDay: 7 });
export const offersFor = (m: ModelKind) => MODELS.find((x) => x.key === m)!.offers.map((k) => newOffer(k));

/** The offer the examples are told with: the first paid joining offer, else the first one with a price. */
export const storyOffer = (i: BizIntake): BizOffer => i.offers.find((o) => o.kind === "pack" && o.price > 0) ?? i.offers.find((o) => o.price > 0) ?? i.offers[0] ?? newOffer("pack");
export const pvRatioOf = (i: BizIntake) => {
  const o = i.offers.filter((x) => x.price > 0 && x.pv > 0);
  if (!o.length) return 1;
  const r = o.reduce((t, x) => t + x.pv / x.price, 0) / o.length;
  return Math.min(100, Math.max(0.01, Math.round(r * 10000) / 10000));
};

// ---- structure catalogue (visual gallery) ----
export type Block = { type: ComponentType; title: string; feel: string; goodFor: string[]; tone: string };
export const BLOCKS: Block[] = [
  { type: "binary", title: "Binary: left and right", feel: "Two teams, left and right. You earn when both sides sell.", goodFor: ["Team builders", "Joining packs"], tone: "sky" },
  { type: "trinary", title: "Trinary: three legs", feel: "Three teams. You earn when all three have sales.", goodFor: ["Bigger teams"], tone: "violet" },
  { type: "unilevel", title: "Levels (unilevel)", feel: "Everyone you invite stays in your front row. You earn a small share of each level.", goodFor: ["Simple plans", "Product sales"], tone: "emerald" },
  { type: "repurchase", title: "Repeat-order levels", feel: "You earn every time your team re-orders, level by level.", goodFor: ["Products people re-buy", "Subscriptions"], tone: "teal" },
  { type: "matrix", title: "Matrix: fixed width", feel: "A fixed grid, say 3 wide. Extra people spill down to fill it.", goodFor: ["Spillover", "Newcomers"], tone: "orange" },
  { type: "direct", title: "Direct bonus", feel: "Invite someone and get paid right away.", goodFor: ["Quick wins", "Any plan"], tone: "amber" },
  { type: "matching", title: "Matching bonus", feel: "You earn a share of what your own leaders earn.", goodFor: ["Leader building"], tone: "rose" },
  { type: "stairstep", title: "Ranks (stair-step)", feel: "Climb ranks and earn a bigger % as your team grows.", goodFor: ["Long-term leaders"], tone: "violet" },
  { type: "generation", title: "Generation bonus", feel: "You earn on the leaders you built, generation by generation.", goodFor: ["Leaders"], tone: "indigo" },
  { type: "pool", title: "Shared pool", feel: "A slice of all company sales is shared by top ranks.", goodFor: ["Rewarding the top"], tone: "amber" },
  { type: "passup", title: "Pass-up (2-up)", feel: "A new member's first sales go up to the person above.", goodFor: ["Free joining", "Mentoring"], tone: "orange" },
  { type: "monoline", title: "Single line", feel: "One long line in joining order. Each sale pays people ahead.", goodFor: ["Very simple plans"], tone: "sky" },
  { type: "spill", title: "Spill income", feel: "You earn a fixed amount each time someone is placed under your team by others.", goodFor: ["Binary plans", "Teamwork"], tone: "teal" },
  { type: "retail", title: "Retail margin", feel: "You keep a margin when customers you brought buy products.", goodFor: ["Product sellers", "Free joining"], tone: "emerald" },
  { type: "slab", title: "Turnover slabs", feel: "The more your team sells, the higher the % you earn on all of it.", goodFor: ["Sales targets", "Leaders"], tone: "indigo" },
  { type: "board", title: "Board (revolving)", feel: "Every N joiners fill a board and its owner gets a reward.", goodFor: ["Joining packs"], tone: "rose" },
];

const WANT: Record<ModelKind, Partial<Record<ComponentType, number>>> = {
  pack: { spill: 4, slab: 2, binary: 5, matrix: 4, direct: 4, board: 3, trinary: 3, passup: 3, stairstep: 2, unilevel: 2, matching: 2, pool: 1 },
  subscription: { retail: 3, unilevel: 5, repurchase: 5, binary: 3, direct: 3, stairstep: 3, generation: 2, pool: 2, matching: 1 },
  products: { retail: 5, slab: 3, repurchase: 5, unilevel: 5, direct: 3, stairstep: 4, generation: 3, pool: 3, matching: 2 },
  free: { retail: 5, slab: 3, direct: 5, unilevel: 5, repurchase: 5, passup: 4, stairstep: 3, pool: 2 },
  mix: { spill: 3, retail: 3, binary: 4, unilevel: 4, direct: 4, repurchase: 4, stairstep: 3, matrix: 3, pool: 2, generation: 2, matching: 2 },
};
export const blockFit = (type: ComponentType, m: ModelKind | null) => (m ? WANT[m][type] ?? 0 : 0);
export function rankTemplates(ts: Template[], m: ModelKind | null): (Template & { fit: number })[] {
  return ts
    .map((t) => {
      const parts = t.plan.components.map((c) => blockFit(c.type, m));
      const fit = parts.length ? parts.reduce((a, b) => a + b, 0) / parts.length : 0;
      return { ...t, fit };
    })
    .sort((a, b) => b.fit - a.fit);
}

export const GOOD_FOR: Record<Template["family"], string> = { binary: "Team builders", unilevel: "Everyday sales", matrix: "Spillover & newcomers", rank: "Long-term leaders", hybrid: "Balanced income", other: "Simple, special plans" };

// ---- presets ----
export type PresetKey = "starter" | "balanced" | "aggressive";
export const PRESETS: { key: PresetKey; title: string; sub: string; factor: number }[] = [
  { key: "starter", title: "Starter", sub: "Gentle payouts, safe for a young business", factor: 0.6 },
  { key: "balanced", title: "Balanced", sub: "The plan as designed. A fair middle.", factor: 1 },
  { key: "aggressive", title: "Aggressive", sub: "Bigger payouts. Check the meter!", factor: 1.4 },
];
export function applyPreset(base: Plan, key: PresetKey): Plan {
  const f = PRESETS.find((p) => p.key === key)!.factor;
  const next: Plan = JSON.parse(JSON.stringify(base));
  for (const c of next.components) {
    const p = resolved(c);
    for (const d of PARAM_DEFS[c.type]) {
      const v = p[d.key];
      if (d.kind === "percent" && typeof v === "number") p[d.key] = Math.min(d.max ?? 100, Math.round(v * f * 2) / 2);
      else if (d.kind === "list" && d.key !== "unlock" && Array.isArray(v)) p[d.key] = v.map((x) => Math.min(d.max ?? 100, Math.round(x * f * 2) / 2));
      else if (d.kind === "money" && d.key === "fixed" && typeof v === "number") p[d.key] = Math.round((v * f) / 10) * 10;
      else if (d.key === "capDaily" && key === "starter" && v === 0) p[d.key] = 2000;
    }
    c.params = p;
  }
  return next;
}

// ---- sample team ----
export const NAMES = ["You", "Asha", "Meera", "Karan", "Divya", "Imran", "Sneha", "Vikram", "Pooja", "Arjun", "Nisha", "Rohit", "Kavya", "Sameer", "Tara", "Dev", "Isha", "Neel", "Zoya", "Omar"];
export const SLOTS: Record<string, { key: Side; label: string }[]> = { binary: [{ key: "L", label: "Left" }, { key: "R", label: "Right" }], trinary: [{ key: "L", label: "Left" }, { key: "M", label: "Middle" }, { key: "R", label: "Right" }] };

export function sampleNodes(plan: Plan, want: number, pv: number, repv: number, offerId?: string): (SimNode & { name: string; placed: boolean })[] {
  const st = structureOf(plan);
  const fixed = SLOTS[st];
  const width = st === "matrix" ? matrixWidth(plan) : 2;
  const out: (SimNode & { name: string; placed: boolean })[] = [{ id: 1, parentId: null, sponsorId: null, side: null, seq: 0, pv: plan.rules.activePV, repv: 0, name: "You", placed: true }];
  const queue = [1];
  while (out.length < want && queue.length) {
    const par = queue.shift()!;
    const slots = fixed ? fixed.map((s) => s.key as Side | null) : Array.from({ length: Math.min(width, par === 1 ? 3 : 2) }, () => null as Side | null);
    for (const side of slots) {
      if (out.length >= want) break;
      const id = out.length + 1;
      out.push({ id, parentId: par, sponsorId: par, side, seq: id - 1, pv, repv, name: NAMES[id - 1] ?? `M${id}`, placed: true, offerId });
      queue.push(id);
    }
  }
  return out;
}

// ---- story: one real order through the real engine ----
export type Story = { chain: { id: number; name: string; side: Side | null }[]; buyer: number; flows: { to: number; name: string; amount: number; label: string; onChain: boolean }[]; total: number; lines: string[]; headline: string; data: StoryData };
export type StoryData = { verb: "join" | "start" | "buy"; offerName: string; price: number; pv: number; parent: string | null; side: Side | null; groups: { name: string; amt: number; kinds: string[] }[]; carry: { L: number; M: number; R: number } | null };

export function buildStory(plan: Plan, offer: { id?: string; name: string; price: number; pv: number; kind?: OfferKind }, only?: string): Story | null {
  const comps = only ? plan.components.filter((c) => c.id === only || c.type === "rank_cap") : plan.components;
  if (!plan.components.length) return null;
  const sp: Plan = { ...plan, components: comps };
  const pv = Math.max(1, offer.pv || offer.price || 1000);
  const nodes = sampleNodes(sp, structureOf(sp) === "binary" || structureOf(sp) === "trinary" ? 15 : 14, pv, 0, offer.id);
  const buyer = nodes[nodes.length - 1]!;
  buyer.name = "Ravi";
  const tree = buildTree(sp, nodes);
  const state: State = {};
  let last: Payout[] = [];
  for (const n of [...nodes].sort((a, b) => a.seq - b.seq)) {
    if (n.pv <= 0) continue;
    const out = evaluateEvent(sp, tree, state, { id: `s${n.id}`, memberId: n.id, pv: n.pv, first: true, offerId: offer.id, kind: "join" });
    if (n.id === buyer.id) last = out;
  }
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const chain: Story["chain"] = [];
  for (let cur: (typeof nodes)[number] | undefined = buyer; cur; cur = cur.parentId ? byId.get(cur.parentId) : undefined) chain.unshift({ id: cur.id, name: cur.name, side: cur.side });
  const label = (k: string, comp: string) => (comp.startsWith("extra") ? "Bonus" : TYPE_LABEL[k as ComponentType] ?? k);
  const flows = last.filter((p) => p.amount > 0).map((p) => ({ to: p.memberId, name: byId.get(p.memberId)?.name ?? "Someone", amount: p.amount, label: label(p.kind, p.component), onChain: chain.some((c) => c.id === p.memberId) }));
  const total = flows.reduce((t, f) => t + f.amount, 0);
  const parent = buyer.parentId ? byId.get(buyer.parentId) : undefined;
  const verb = offer.kind === "subscription" ? "starts" : offer.kind === "product" || offer.kind === "free" ? "buys" : "joins with";
  const where = parent ? `, placed under ${parent.name}${buyer.side ? ` on the ${buyer.side === "L" ? "left" : buyer.side === "R" ? "right" : "middle"}` : ""}` : "";
  const headline = `Ravi ${verb} ${offer.name || "your offer"} for ${inr(offer.price)}${offer.pv ? ` (${offer.pv.toLocaleString("en-IN")} points)` : ""}${where}.`;
  const lines: string[] = [];
  const group = new Map<string, typeof flows>();
  for (const f of flows) group.set(f.name, [...(group.get(f.name) ?? []), f]);
  for (const [name, fs] of group) lines.push(`${name} ${name === "You" ? "earn" : "earns"} ${inr(fs.reduce((t, f) => t + f.amount, 0))} (${[...new Set(fs.map((f) => f.label))].join(" + ")}).`);
  const root = state[1];
  if (root && (root.L || root.R || root.M) && comps.some((c) => c.type === "binary" || c.type === "trinary")) {
    lines.push(`You now have ${[root.L && `${root.L.toLocaleString("en-IN")} on the left`, root.M && `${root.M.toLocaleString("en-IN")} in the middle`, root.R && `${root.R.toLocaleString("en-IN")} on the right`].filter(Boolean).join(" and ")} points saved for later (carry).`);
  }
  if (!flows.length) lines.push("This order pays nobody yet. Raise a percentage or relax a condition.");
  const kindOf = (p: Payout) => (p.component.startsWith("extra") ? "extra" : String(p.kind));
  const groups = [...new Set(flows.map((f) => f.name))].map((nm) => {
    const ps = last.filter((p) => p.amount > 0 && (byId.get(p.memberId)?.name ?? "Someone") === nm);
    return { name: nm, amt: ps.reduce((t, p) => t + p.amount, 0), kinds: [...new Set(ps.map(kindOf))] };
  });
  const rt = state[1];
  const carry = rt && (rt.L || rt.R || rt.M) && comps.some((c) => c.type === "binary" || c.type === "trinary") ? { L: rt.L, M: rt.M, R: rt.R } : null;
  const data: StoryData = { verb: offer.kind === "subscription" ? "start" : offer.kind === "product" || offer.kind === "free" ? "buy" : "join", offerName: offer.name || "", price: offer.price, pv: offer.pv, parent: parent?.name ?? null, side: buyer.side, groups, carry };
  return { chain, buyer: buyer.id, flows, total, lines, headline, data };
}

// ---- health meter ----
export type Health = { pct: number; level: "green" | "amber" | "red"; title: string; advice: string; paid: number; sales: number; top: { label: string; share: number } | null; res: SimResult };
export function healthOf(plan: Plan, offer: { id?: string; price: number; pv: number }): Health | null {
  if (!plan.components.length) return null;
  const pv = Math.max(1, offer.pv || offer.price || 1000);
  return healthFromResult(plan, simulate(plan, sampleNodes(plan, 15, pv, Math.round(pv / 2), (offer as { id?: string }).id)));
}
export function healthFromResult(plan: Plan, res: SimResult): Health {
  const pct = res.pct;
  const byComp = plan.components.filter((c) => c.type !== "rank_cap").map((c) => ({ c, t: res.payouts.filter((p) => p.component === c.id).reduce((a, p) => a + p.amount, 0) }));
  const topC = byComp.sort((a, b) => b.t - a.t)[0];
  const top = topC && res.totalPaid > 0 ? { label: topC.c.type === "extra" ? String(topC.c.params.name ?? "Bonus") : TYPE_LABEL[topC.c.type], share: Math.round((topC.t / res.totalPaid) * 100) } : null;
  const level = pct <= 35 ? "green" : pct <= 55 ? "amber" : "red";
  const title = level === "green" ? "Healthy" : level === "amber" ? "Watch this" : "Too generous";
  const advice =
    level === "green" ? "Your business keeps most of every sale. You can raise a percentage a little if you want members to earn more."
    : level === "amber" ? `You pay out about ${Math.round(pct)}% of sales. That leaves less for product cost and profit.${top ? ` ${top.label} is the biggest share (${top.share}%). Lower it a little or add a cap.` : ""}`
    : `You pay out about ${Math.round(pct)}% of sales. Few businesses can keep that up.${top ? ` ${top.label} is the biggest share (${top.share}%). Lower it or add a daily cap.` : ""}`;
  return { pct, level, title, advice, paid: res.totalPaid, sales: res.sales, top, res };
}

export const GLOSSARY: Record<string, { word: string; def: string }> = {
  pv: { word: "PV (points)", def: "The score each purchase adds to your team. Plans pay on points, not on rupees." },
  carry: { word: "Carry", def: "Points that did not pair up this time. They wait and are used next time." },
  flush: { word: "Flush", def: "Points that expire. If they are not used by the end of the round, they are gone." },
  spill: { word: "Spill", def: "New members placed under you by someone above you. You earn from them without recruiting them." },
  cycle: { word: "Cycle", def: "One full round, for example one month. Payouts and caps are settled when it ends." },
  active: { word: "Active", def: "A member who bought the minimum this round. Only active members get paid." },
  sponsor: { word: "Sponsor", def: "The person who invited a member." },
};

// ---- bridge to the engine's Intake / Plan.offers (fork I) ----
const KIND_OUT: Record<OfferKind, Offer["kind"]> = { pack: "joining_pack", subscription: "subscription", product: "product", free: "free_join" };
const KIND_IN: Record<Offer["kind"], OfferKind> = { joining_pack: "pack", subscription: "subscription", product: "product", free_join: "free" };
export const toEngineOffers = (os: BizOffer[]): Offer[] => os.map((o) => ({ id: o.id, kind: KIND_OUT[o.kind], name: o.name, price: o.price, pv: o.pv, ...(o.kind === "subscription" ? { cycle: o.period } : {}), payouts: { ...o.payouts } }));

/** Writes the business answers into the plan (offers, minimum joining amount, payout rules) so they are saved with it. */
export function syncPlan(plan: Plan, i: BizIntake): Plan {
  return { ...plan, offers: toEngineOffers(i.offers), rules: { ...plan.rules, minJoinAmount: i.minJoin, payout: { adminChargePct: i.adminPct, tdsPct: i.tdsPct, minWithdrawal: i.minWithdraw, payoutDay: i.payoutDay } } };
}
/** Rebuilds the UI answers from a saved plan (null when the plan carries none). */
export function intakeFromPlan(plan: Plan | null, capacity: number): BizIntake | null {
  const offers = plan?.offers;
  if (!plan || !offers?.length) return null;
  const mapped: BizOffer[] = offers.map((o) => ({ id: o.id, kind: KIND_IN[o.kind] ?? "pack", name: o.name, price: o.price, pv: o.pv, period: (o.cycle as BizOffer["period"]) ?? "monthly", payouts: { ...o.payouts } }));
  const kinds = new Set(mapped.map((o) => o.kind));
  const model: ModelKind = kinds.size > 1 && !(kinds.size === 2 && kinds.has("free") && kinds.has("product")) ? "mix" : kinds.has("free") ? "free" : kinds.has("subscription") ? "subscription" : kinds.has("product") && !kinds.has("pack") ? "products" : "pack";
  const pay = plan.rules.payout;
  return { model, offers: mapped, minJoin: plan.rules.minJoinAmount ?? 0, expected: capacity, adminPct: pay?.adminChargePct ?? 5, tdsPct: pay?.tdsPct ?? 5, minWithdraw: pay?.minWithdrawal ?? 500, payoutDay: pay?.payoutDay ?? 7 };
}
export function toEngineIntake(i: BizIntake, plan: Plan): Intake {
  return {
    revenueModel: i.model === "pack" ? "joining" : i.model === "products" ? "product" : i.model === "subscription" ? "subscription" : i.model === "free" ? "free" : "mixed",
    offers: toEngineOffers(i.offers),
    minJoinAmount: i.minJoin,
    hasMinimumActivation: plan.rules.activePV > 0,
    activePVPerCycle: plan.rules.activePV,
    expectedMembers: i.expected,
    structures: plan.components.map((c) => c.type),
    payoutRules: { adminChargePct: i.adminPct, tdsPct: i.tdsPct, minWithdrawal: i.minWithdraw, payoutDay: i.payoutDay },
  };
}
