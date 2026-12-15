// Income-tax estimate (pure — safe in the browser so the calculator answers as you type). Rates come from `sky_books_rates` (dated), never hard-coded here.
// ESTIMATE ONLY: capital gains at special rates, AMT, 234A/B/C interest, relief under 89 and many exemptions are not modelled.
import { r2 } from "./types";

export type Slab = { lower: number; upper: number | null; rate: number };
export type RegimeRates = {
  slabs: { general: Slab[]; senior: Slab[]; super_senior: Slab[] };
  params: Record<string, number>;
  surcharge: { lower: number; rate: number }[];
};
export type TaxRates = {
  fy: number;
  asOf: string;
  new: RegimeRates;
  old: RegimeRates;
  cess: number;
  presumptive: { rate44ad: number; digital44ad: number; limit44ad: number; limit44adDigital: number; rate44ada: number; limit44ada: number; limit44adaDigital: number };
  advanceMin: number;
};

export type TaxInput = {
  regime: "old" | "new";
  age: "general" | "senior" | "super_senior";
  salary: number;
  otherIncome: number;
  houseProperty: number; // net, may be negative (interest on a home loan)
  businessMode: "none" | "44AD" | "44ADA" | "books";
  turnover: number;
  digitalPct: number; // 0-100, share of receipts received digitally (44AD)
  businessProfit: number; // actual / declared profit
  cashPct: number; // cash receipts % (for the higher limits)
  d80c: number; d80dSelf: number; d80dParents: number; d80ccd1b: number; d80tta: number; employerNps: number; otherDeductions: number;
  tds: number; advanceTax: number; selfAssessment: number;
};
export const BLANK_INPUT: TaxInput = {
  regime: "new", age: "general", salary: 0, otherIncome: 0, houseProperty: 0, businessMode: "none", turnover: 0, digitalPct: 100, businessProfit: 0, cashPct: 0,
  d80c: 0, d80dSelf: 0, d80dParents: 0, d80ccd1b: 0, d80tta: 0, employerNps: 0, otherDeductions: 0, tds: 0, advanceTax: 0, selfAssessment: 0,
};

export type TaxResult = {
  regime: "old" | "new";
  salaryIncome: number; businessIncome: number; houseProperty: number; otherIncome: number; grossTotal: number;
  stdDeduction: number; deductions: { label: string; amount: number }[]; deductionTotal: number; taxable: number;
  slabRows: { label: string; amount: number; rate: number; tax: number }[];
  slabTax: number; rebate: number; marginalRelief: number; surcharge: number; cess: number; totalTax: number;
  credits: number; payable: number; refund: number; effectiveRate: number;
  advance: { label: string; due: string; pct: number; cumulative: number; instalment: number }[];
  presumptiveMin: number | null;
  warnings: string[];
};

const slabTax = (slabs: Slab[], income: number) => {
  let tax = 0;
  const rows: TaxResult["slabRows"] = [];
  for (const s of slabs) {
    if (income <= s.lower) break;
    const top = s.upper === null ? income : Math.min(income, s.upper);
    const amt = Math.max(0, top - s.lower);
    const t = (amt * s.rate) / 100;
    tax += t;
    rows.push({ label: s.upper === null ? `Above ${s.lower.toLocaleString("en-IN")}` : `${s.lower.toLocaleString("en-IN")} - ${s.upper.toLocaleString("en-IN")}`, amount: r2(amt), rate: s.rate, tax: r2(t) });
  }
  return { tax: r2(tax), rows };
};

function surchargeRate(rr: RegimeRates, regime: "old" | "new", income: number) {
  let rate = 0;
  for (const s of [...rr.surcharge].sort((a, b) => a.lower - b.lower)) if (income > s.lower) rate = s.rate;
  return regime === "new" ? Math.min(rate, 25) : rate;
}

/** tax + surcharge with marginal relief (the extra tax can never exceed the extra income above the surcharge threshold). */
function withSurcharge(rr: RegimeRates, regime: "old" | "new", slabs: Slab[], income: number, taxBeforeRebate: number): { surcharge: number } {
  const rate = surchargeRate(rr, regime, income);
  if (!rate) return { surcharge: 0 };
  let sc = (taxBeforeRebate * rate) / 100;
  const thresholds = rr.surcharge.map((s) => s.lower).sort((a, b) => a - b).filter((t) => income > t);
  const T = thresholds[thresholds.length - 1];
  if (T !== undefined) {
    const tT = slabTax(slabs, T).tax;
    const lower = surchargeRate(rr, regime, T);
    const atT = tT + (tT * lower) / 100;
    const cap = atT + (income - T);
    if (taxBeforeRebate + sc > cap) sc = Math.max(0, cap - taxBeforeRebate);
  }
  return { surcharge: r2(sc) };
}

export function computeTax(i: TaxInput, rates: TaxRates): TaxResult {
  const rr = rates[i.regime];
  const P = (k: string) => rr.params[k] ?? 0;
  const old = i.regime === "old";
  const w: string[] = [];
  const n = (v: number) => (Number.isFinite(v) ? Math.max(0, v) : 0);
  const salary = n(i.salary);
  const std = Math.min(salary, P("std_deduction"));
  const npsCap = (salary * (P("nps_employer_pct") || 0)) / 100;
  const empNps = Math.min(n(i.employerNps), npsCap);
  const salaryIncome = Math.max(0, salary - std - empNps);

  // business
  const pr = rates.presumptive;
  let business = 0, presumptiveMin: number | null = null;
  if (i.businessMode === "44AD") {
    const t = n(i.turnover), d = Math.min(100, n(i.digitalPct)) / 100;
    presumptiveMin = r2(t * (d * pr.digital44ad + (1 - d) * pr.rate44ad) / 100);
    business = Math.max(presumptiveMin, n(i.businessProfit));
    const lim = n(i.cashPct) <= 5 ? pr.limit44adDigital : pr.limit44ad;
    if (t > lim) w.push(`Turnover is above the 44AD limit of ${lim.toLocaleString("en-IN")} - the presumptive scheme is not available; maintain books and ITR-3.`);
    if (n(i.businessProfit) > 0 && n(i.businessProfit) < presumptiveMin) w.push("Declaring less than the presumptive profit needs books of account and a tax audit if your income is above the basic exemption limit.");
  } else if (i.businessMode === "44ADA") {
    const t = n(i.turnover);
    presumptiveMin = r2((t * pr.rate44ada) / 100);
    business = Math.max(presumptiveMin, n(i.businessProfit));
    const lim = n(i.cashPct) <= 5 ? pr.limit44adaDigital : pr.limit44ada;
    if (t > lim) w.push(`Receipts are above the 44ADA limit of ${lim.toLocaleString("en-IN")} - the presumptive scheme is not available.`);
  } else if (i.businessMode === "books") business = Number.isFinite(i.businessProfit) ? i.businessProfit : 0;

  const hp = old ? Math.max(i.houseProperty, -P("cap_home_loan")) : Math.max(0, i.houseProperty);
  const other = n(i.otherIncome);
  const gross = r2(salaryIncome + business + hp + other);

  // deductions (Chapter VI-A)
  const ded: TaxResult["deductions"] = [];
  if (old) {
    const seniorD = i.age !== "general";
    const add = (label: string, v: number, cap: number) => { const a = Math.min(n(v), cap); if (a > 0) ded.push({ label, amount: r2(a) }); if (n(v) > cap) w.push(`${label} is capped at ${cap.toLocaleString("en-IN")}.`); };
    add("80C / 80CCC / 80CCD(1)", i.d80c, P("cap_80c"));
    add("80CCD(1B) extra NPS", i.d80ccd1b, P("cap_80ccd1b"));
    add("80D health insurance - self & family", i.d80dSelf, seniorD ? 50000 : P("cap_80d_self"));
    add("80D health insurance - parents", i.d80dParents, P("cap_80d_parents"));
    add("80TTA / 80TTB savings interest", i.d80tta, seniorD ? 50000 : P("cap_80tta"));
    if (n(i.otherDeductions) > 0) ded.push({ label: "Other deductions", amount: r2(n(i.otherDeductions)) });
  } else if (n(i.d80c) + n(i.d80dSelf) + n(i.d80dParents) + n(i.d80ccd1b) + n(i.d80tta) + n(i.otherDeductions) > 0) w.push("The new regime does not allow 80C, 80D, 80TTA and most other deductions - they are ignored here.");
  const dedTotal = r2(ded.reduce((s, d) => s + d.amount, 0));
  const taxable = Math.max(0, Math.floor((gross - dedTotal) / 10) * 10);

  const slabs = (rr.slabs[old ? i.age : "general"] ?? rr.slabs.general).slice().sort((a, b) => a.lower - b.lower);
  const { tax: baseTax, rows } = slabTax(slabs, taxable);
  // rebate 87A (with marginal relief in the new regime)
  let rebate = 0, relief = 0;
  const limit = P("rebate_limit");
  if (limit && taxable <= limit) rebate = Math.min(baseTax, P("rebate_max"));
  else if (!old && limit && baseTax > taxable - limit) { relief = r2(baseTax - (taxable - limit)); }
  const afterRebate = r2(baseTax - rebate - relief);
  const sc = rebate > 0 ? { surcharge: 0 } : withSurcharge(rr, i.regime, slabs, taxable, afterRebate);
  const cessBase = r2(afterRebate + sc.surcharge);
  const cess = r2((cessBase * rates.cess) / 100);
  const totalTax = Math.round(cessBase + cess);
  const credits = r2(n(i.tds) + n(i.advanceTax) + n(i.selfAssessment));
  const diff = r2(totalTax - credits);

  // advance tax schedule on the tax net of TDS
  const net = Math.max(0, totalTax - n(i.tds));
  const fy = rates.fy;
  const sched = [[15, `${fy}-06-15`, "15 June"], [45, `${fy}-09-15`, "15 September"], [75, `${fy}-12-15`, "15 December"], [100, `${fy + 1}-03-15`, "15 March"]] as const;
  const advance = net >= rates.advanceMin ? sched.map(([pct, due, lbl], idx) => { const cum = r2((net * pct) / 100); const prev = idx ? r2((net * sched[idx - 1]![0]) / 100) : 0; return { label: lbl, due, pct, cumulative: cum, instalment: r2(cum - prev) }; }) : [];
  if (i.businessMode.startsWith("44AD") && advance.length) { advance.splice(0, 3); advance[0] = { ...advance[0]!, pct: 100, cumulative: net, instalment: net }; }
  return {
    regime: i.regime, salaryIncome: r2(salaryIncome), businessIncome: r2(business), houseProperty: r2(hp), otherIncome: r2(other), grossTotal: gross,
    stdDeduction: r2(std), deductions: ded, deductionTotal: dedTotal, taxable, slabRows: rows, slabTax: baseTax, rebate: r2(rebate), marginalRelief: relief, surcharge: sc.surcharge, cess, totalTax,
    credits, payable: Math.max(0, diff), refund: Math.max(0, -diff), effectiveRate: gross > 0 ? r2((totalTax / gross) * 100) : 0, advance, presumptiveMin, warnings: w,
  };
}
