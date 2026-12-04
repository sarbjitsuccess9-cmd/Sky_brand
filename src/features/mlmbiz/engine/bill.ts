// Resource-based quote for a plan. Pure: the server recomputes it from the saved plan (the browser's number is never trusted).
import { resolved } from "./params";
import type { Plan } from "./types";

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
const WEIGHT: Record<string, number> = { binary: 2200, trinary: 2600, unilevel: 1500, repurchase: 1300, matrix: 2400, direct: 600, matching: 1200, stairstep: 2200, generation: 1600, passup: 900, monoline: 1000, board: 1500, pool: 1800, rank_cap: 700, extra: 500 };
const NAMES: Record<string, string> = { binary: "Binary", trinary: "Trinary", unilevel: "Unilevel", repurchase: "Repurchase levels", matrix: "Forced matrix", direct: "Direct bonus", matching: "Matching bonus", stairstep: "Stair-step ranks", generation: "Generation bonus", passup: "Pass-up", monoline: "Single line", board: "Board", pool: "Global pool", rank_cap: "Rank-based cap", extra: "Custom bonus" };

export type BillLine = { label: string; detail: string; amount: number };
export type Quote = { lines: BillLine[]; raw: number; subtotal: number; tier: "normal" | "powerful" | "custom"; gstPercent: number; gst: number; total: number; needsCall: boolean };

export function quoteBill(plan: Plan, capacity: number, features: string[]): Quote {
  const lines: BillLine[] = [{ label: "Programme platform", detail: "Member site, wallets, team tree, orders, payouts and your own support desk", amount: BASE }];
  for (const c of plan.components) {
    const p = resolved(c);
    const lv = Number(p.levels ?? p.depth ?? p.gens ?? 0);
    const extraLv = c.type === "matrix" || c.type === "unilevel" || c.type === "repurchase" ? Math.max(0, lv - 5) : 0;
    const amount = (WEIGHT[c.type] ?? 800) + extraLv * 150;
    const name = c.type === "extra" ? String(p.name || "Custom bonus") : NAMES[c.type] ?? c.type;
    lines.push({ label: name, detail: extraLv ? `${lv} levels (${extraLv} beyond the first five)` : "Plan component", amount });
  }
  if (plan.ranks.length > 3) lines.push({ label: "Ranks", detail: `${plan.ranks.length} ranks (first 3 included)`, amount: (plan.ranks.length - 3) * 350 });
  const cap = CAPACITY_TIERS.find((t) => capacity <= t.members) ?? CAPACITY_TIERS[CAPACITY_TIERS.length - 1]!;
  if (cap.price > 0) lines.push({ label: "Member capacity", detail: cap.label, amount: cap.price });
  for (const f of FEATURES) if (features.includes(f.id)) lines.push({ label: f.label, detail: "Add-on", amount: f.price });
  const raw = lines.reduce((t, l) => t + l.amount, 0);
  let tier: Quote["tier"] = "normal";
  let subtotal = Math.min(BANDS.normal.max, Math.max(BANDS.normal.min, raw));
  if (raw > BANDS.normal.max) {
    tier = "powerful";
    subtotal = Math.min(BANDS.powerful.max, Math.max(BANDS.powerful.min, raw));
  }
  const needsCall = raw > BANDS.powerful.max;
  if (needsCall) tier = "custom";
  if (subtotal !== raw) lines.push({ label: tier === "normal" ? "Normal plan band" : "Powerful plan band", detail: tier === "normal" ? "Normal plans are priced ₹9,000 – ₹15,000" : "Powerful plans are priced ₹20,000 – ₹25,000", amount: subtotal - raw });
  const gst = Math.round(subtotal * GST_PERCENT) / 100;
  return { lines, raw, subtotal, tier, gstPercent: GST_PERCENT, gst, total: subtotal + gst, needsCall };
}
