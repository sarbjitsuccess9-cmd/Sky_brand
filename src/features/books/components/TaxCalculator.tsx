"use client";

import { useMemo, useState } from "react";
import { ActionForm, SubmitButton } from "@/features/admin/components/ActionForm";
import type { ActionResult } from "@/features/admin/types";
import { BLANK_INPUT, computeTax, type TaxInput, type TaxRates, type TaxResult } from "../taxCalc";
import { fmtDate, inr } from "../types";
import { inputCls, selectCls } from "./kit";

type Props = { rates: TaxRates; initial?: Partial<TaxInput>; filingId?: number; save?: (p: ActionResult, fd: FormData) => Promise<ActionResult>; disclaimer: string; fyLabel: string };

const NUM: { k: keyof TaxInput; label: string; hint?: string; group: string }[] = [
  { k: "salary", label: "Salary (gross, yearly)", group: "Income" },
  { k: "otherIncome", label: "Other income (interest, rent, etc.)", group: "Income" },
  { k: "houseProperty", label: "House property income (loss as negative)", group: "Income" },
  { k: "turnover", label: "Business turnover / gross receipts", group: "Business" },
  { k: "businessProfit", label: "Your actual profit (books)", hint: "Used when you keep books, or to compare with the presumptive profit.", group: "Business" },
  { k: "d80c", label: "80C (PPF, ELSS, LIC…)", hint: "Old regime only. Up to the cap.", group: "Deductions (old regime)" },
  { k: "d80dSelf", label: "80D health cover - self & family", group: "Deductions (old regime)" },
  { k: "d80dParents", label: "80D health cover - parents", group: "Deductions (old regime)" },
  { k: "d80ccd1b", label: "80CCD(1B) extra NPS", group: "Deductions (old regime)" },
  { k: "d80tta", label: "80TTA / 80TTB savings interest", group: "Deductions (old regime)" },
  { k: "employerNps", label: "Employer NPS 80CCD(2)", hint: "Allowed in both regimes.", group: "Deductions (old regime)" },
  { k: "otherDeductions", label: "Other deductions", group: "Deductions (old regime)" },
  { k: "tds", label: "TDS already deducted", group: "Tax already paid" },
  { k: "advanceTax", label: "Advance tax paid", group: "Tax already paid" },
  { k: "selfAssessment", label: "Self-assessment tax paid", group: "Tax already paid" },
];

function Result({ r, title, best }: { r: TaxResult; title: string; best: boolean }) {
  return (
    <div className={`min-w-0 rounded-2xl border p-4 ${best ? "border-ok bg-ok/5" : "border-line bg-white"}`}>
      <div className="flex items-center justify-between gap-2"><h3 className="font-display text-[15px] font-bold">{title}</h3>{best && <span className="rounded-full bg-ok px-2 py-0.5 text-[11px] font-semibold text-white">Lower tax</span>}</div>
      <p className="mt-2 font-display text-[26px] font-bold tabular-nums">{r.refund > 0 ? `${inr(r.refund)} refund` : `${inr(r.payable)}`}</p>
      <p className="text-[12px] text-muted">{r.refund > 0 ? "after tax already paid" : "still to pay after credits"} · effective rate {r.effectiveRate}%</p>
      <dl className="mt-3 space-y-1 text-[13px]">
        {[["Gross total income", r.grossTotal], ["Standard deduction", -r.stdDeduction], ...r.deductions.map((d) => [d.label, -d.amount] as [string, number]), ["Taxable income", r.taxable], ["Tax on slabs", r.slabTax], ["Rebate 87A", -r.rebate], ["Surcharge", r.surcharge], ["Cess", r.cess], ["Total tax", r.totalTax], ["Credits (TDS + advance)", -r.credits]].map(([l, v]) => (
          <div key={String(l)} className="flex justify-between gap-3"><dt className="text-muted">{l}</dt><dd className="tabular-nums">{inr(Number(v))}</dd></div>
        ))}
      </dl>
      {r.warnings.length > 0 && <ul className="mt-3 space-y-1 text-[12px] text-warn">{r.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>}
    </div>
  );
}

export function TaxCalculator({ rates, initial, filingId, save, disclaimer, fyLabel }: Props) {
  const [inp, setInp] = useState<TaxInput>({ ...BLANK_INPUT, ...initial });
  const set = <K extends keyof TaxInput>(k: K, v: TaxInput[K]) => setInp((x) => ({ ...x, [k]: v }));
  const both = useMemo(() => ({ new: computeTax({ ...inp, regime: "new" }, rates), old: computeTax({ ...inp, regime: "old" }, rates) }), [inp, rates]);
  const bestNew = both.new.totalTax <= both.old.totalTax;
  const chosen = inp.regime === "new" ? both.new : both.old;
  const groups = [...new Set(NUM.map((n) => n.group))];
  return (
    <div className="space-y-4">
      <p className="rounded-xl bg-warn/10 px-3 py-2 text-[12.5px] text-warn">{disclaimer} Rates for {fyLabel} (in force {fmtDate(rates.asOf)}).</p>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <div className="min-w-0 space-y-4">
          <div className="grid gap-3 rounded-2xl border border-line bg-white p-4 sm:grid-cols-2">
            <label className="block"><span className="mb-1 block text-[12.5px] font-medium text-ink/80">Regime to file under</span>
              <select value={inp.regime} onChange={(e) => set("regime", e.target.value as TaxInput["regime"])} className={selectCls}><option value="new">New regime</option><option value="old">Old regime</option></select></label>
            <label className="block"><span className="mb-1 block text-[12.5px] font-medium text-ink/80">Age</span>
              <select value={inp.age} onChange={(e) => set("age", e.target.value as TaxInput["age"])} className={selectCls}><option value="general">Under 60</option><option value="senior">60 to 79</option><option value="super_senior">80 and above</option></select></label>
            <label className="block sm:col-span-2"><span className="mb-1 block text-[12.5px] font-medium text-ink/80">Business income method</span>
              <select value={inp.businessMode} onChange={(e) => set("businessMode", e.target.value as TaxInput["businessMode"])} className={selectCls}>
                <option value="none">No business income</option><option value="44AD">Presumptive - business (44AD)</option><option value="44ADA">Presumptive - profession (44ADA)</option><option value="books">Actual profit from books</option></select></label>
            {inp.businessMode === "44AD" && (
              <>
                <label className="block"><span className="mb-1 block text-[12.5px] font-medium text-ink/80">Share received digitally %</span><input type="number" min={0} max={100} value={inp.digitalPct} onChange={(e) => set("digitalPct", Number(e.target.value) || 0)} className={inputCls} /></label>
                <label className="block"><span className="mb-1 block text-[12.5px] font-medium text-ink/80">Cash receipts % of total</span><input type="number" min={0} max={100} value={inp.cashPct} onChange={(e) => set("cashPct", Number(e.target.value) || 0)} className={inputCls} /></label>
              </>
            )}
          </div>
          {groups.map((g) => (
            <fieldset key={g} className="min-w-0 rounded-2xl border border-line bg-white p-4">
              <legend className="px-1 text-[13px] font-semibold">{g}</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {NUM.filter((n) => n.group === g).map((n) => (
                  <label key={n.k} className="block min-w-0"><span className="mb-1 block text-[12.5px] font-medium text-ink/80">{n.label}</span>
                    <input type="number" inputMode="decimal" value={(inp[n.k] as number) || ""} placeholder="0" onChange={(e) => set(n.k, (Number(e.target.value) || 0) as never)} className={inputCls} />
                    {n.hint && <span className="mt-1 block text-[11.5px] text-muted">{n.hint}</span>}</label>
                ))}
              </div>
            </fieldset>
          ))}
        </div>
        <div className="min-w-0 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2"><Result r={both.new} title="New regime" best={bestNew} /><Result r={both.old} title="Old regime" best={!bestNew} /></div>
          {chosen.presumptiveMin !== null && <p className="rounded-xl bg-mist px-3 py-2 text-[12.5px]">Presumptive scheme: income to declare is at least {inr(chosen.presumptiveMin)}.</p>}
          {chosen.advance.length > 0 && chosen.payable > 0 && (
            <div className="rounded-2xl border border-line bg-white p-4">
              <h3 className="mb-2 font-display text-[15px] font-bold">Advance tax schedule ({inp.regime} regime)</h3>
              <ul className="divide-y divide-line text-[13px]">{chosen.advance.map((a) => <li key={a.label} className="flex justify-between gap-3 py-1.5"><span>{a.label} · by {fmtDate(a.due)}</span><span className="tabular-nums">{inr(a.instalment)} <span className="text-muted">({a.pct}% cumulative)</span></span></li>)}</ul>
            </div>
          )}
          {save && filingId && (
            <ActionForm action={save} className="rounded-2xl border border-line bg-white p-4">
              <input type="hidden" name="id" value={filingId} />
              <input type="hidden" name="input" value={JSON.stringify(inp)} />
              <p className="mb-2 text-[13px] text-muted">Save this estimate on the filing. We recompute it from the dated rates when saving.</p>
              <SubmitButton>Save estimate to this filing</SubmitButton>
            </ActionForm>
          )}
        </div>
      </div>
    </div>
  );
}
