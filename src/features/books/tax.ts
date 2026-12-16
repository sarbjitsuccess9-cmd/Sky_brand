import "server-only";
import { exec, query } from "@/lib/db";
import type { RegimeRates, Slab, TaxRates } from "./taxCalc";
import { currentFy } from "./types";

type Row = { group_key: string; regime: string; band: string; key_name: string; lower_amt: number; upper_amt: number | null; rate: number; amount: number; label: string; effective_from: string; effective_to: string | null; source_note: string };

/** Rows in force on `asOf` — for each (group, regime, band, key, lower bound) the one with the latest effective date wins. */
export async function ratesInForce(asOf: string): Promise<Row[]> {
  const rows = await query<Row>(
    "SELECT group_key, regime, band, key_name, lower_amt, upper_amt, rate, amount, label, DATE_FORMAT(effective_from,'%Y-%m-%d') AS effective_from, DATE_FORMAT(effective_to,'%Y-%m-%d') AS effective_to, source_note FROM sky_books_rates WHERE effective_from <= ? AND (effective_to IS NULL OR effective_to >= ?) ORDER BY effective_from",
    [asOf, asOf],
  ).catch(() => []);
  const best = new Map<string, Row>();
  for (const r of rows) best.set(`${r.group_key}|${r.regime}|${r.band}|${r.key_name}|${r.lower_amt}`, r);
  return [...best.values()];
}

/** Income-tax rates for a financial year (rates in force on 1 April of that year). */
export async function loadTaxRates(fy: number = currentFy()): Promise<TaxRates> {
  const asOf = `${fy}-04-01`;
  const rows = await ratesInForce(asOf);
  const build = (regime: "old" | "new"): RegimeRates => {
    const slabs: RegimeRates["slabs"] = { general: [], senior: [], super_senior: [] };
    const params: Record<string, number> = {};
    const surcharge: RegimeRates["surcharge"] = [];
    for (const r of rows) {
      if (r.group_key === "slab" && r.regime === regime) {
        const s: Slab = { lower: Number(r.lower_amt), upper: r.upper_amt === null ? null : Number(r.upper_amt), rate: Number(r.rate) };
        (slabs[(r.band as keyof typeof slabs) in slabs ? (r.band as keyof typeof slabs) : "general"]).push(s);
      } else if (r.group_key === "param" && (r.regime === regime || r.regime === "")) params[r.key_name] = Number(r.amount) || Number(r.rate) || 0;
      else if (r.group_key === "surcharge" && r.regime === regime) surcharge.push({ lower: Number(r.lower_amt), rate: Number(r.rate) });
    }
    if (!slabs.senior.length) slabs.senior = slabs.general;
    if (!slabs.super_senior.length) slabs.super_senior = slabs.general;
    return { slabs, params, surcharge };
  };
  const p = (k: string) => { const r = rows.find((x) => x.group_key === "param" && x.key_name === k && x.regime === ""); return r ? { rate: Number(r.rate), amount: Number(r.amount) } : { rate: 0, amount: 0 }; };
  return {
    fy, asOf, new: build("new"), old: build("old"), cess: p("cess").rate || 4,
    presumptive: { rate44ad: p("44ad_rate").rate || 8, digital44ad: p("44ad_digital_rate").rate || 6, limit44ad: p("44ad_limit").amount, limit44adDigital: p("44ad_limit_digital").amount, rate44ada: p("44ada_rate").rate || 50, limit44ada: p("44ada_limit").amount, limit44adaDigital: p("44ada_limit_digital").amount },
    advanceMin: p("advance_tax_min").amount || 10000,
  };
}

export type TdsRate = { section: string; label: string; rate: number; threshold: number };
export async function tdsRates(asOf: string): Promise<TdsRate[]> {
  return (await ratesInForce(asOf)).filter((r) => r.group_key === "tds").map((r) => ({ section: r.key_name, label: r.label, rate: Number(r.rate), threshold: Number(r.lower_amt) })).sort((a, b) => a.section.localeCompare(b.section));
}

export async function allRates(): Promise<Row[]> {
  return query<Row>("SELECT id, group_key, regime, band, key_name, lower_amt, upper_amt, rate, amount, label, DATE_FORMAT(effective_from,'%Y-%m-%d') AS effective_from, DATE_FORMAT(effective_to,'%Y-%m-%d') AS effective_to, source_note FROM sky_books_rates ORDER BY group_key, regime, band, key_name, lower_amt, effective_from DESC").catch(() => []);
}

/** Staff add a dated rate: a later effective date supersedes the older row (the old one is kept for past years). */
export async function addRate(r: { group: string; regime: string; band: string; key: string; lower: number; upper: number | null; rate: number; amount: number; label: string; from: string; note: string }) {
  await exec(
    `INSERT INTO sky_books_rates (group_key, regime, band, key_name, lower_amt, upper_amt, rate, amount, label, effective_from, source_note)
     VALUES (?,?,?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE upper_amt = VALUES(upper_amt), rate = VALUES(rate), amount = VALUES(amount), label = VALUES(label), source_note = VALUES(source_note)`,
    [r.group, r.regime, r.band, r.key, r.lower, r.upper, r.rate, r.amount, r.label.slice(0, 160), r.from, r.note.slice(0, 200)],
  );
}
