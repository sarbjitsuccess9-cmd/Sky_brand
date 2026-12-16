import Link from "next/link";
import { TaxCalculator } from "../components/TaxCalculator";
import { Panel, q1, selSm } from "../components/kit";
import { getSettings } from "../core";
import { getFiling } from "../filings";
import { loadTaxRates } from "../tax";
import { saveComputationAction } from "../actions";
import { BLANK_INPUT, type TaxInput } from "../taxCalc";
import { currentFy, fyLabel, fyOptions } from "../types";
import type { Ctx } from "./ctx";

export async function TaxPage({ a, base, sp, disclaimer }: Ctx) {
  const fid = Number(q1(sp.filing)) || 0;
  let filing = fid ? await getFiling(fid) : null;
  if (filing && !a.isStaff && !(filing.owner_role === a.owner.role && filing.owner_id === a.owner.id)) filing = null;
  const fy = filing?.fy ?? (Number(q1(sp.fy)) || currentFy());
  const [rates, s] = await Promise.all([loadTaxRates(fy), getSettings(a.owner)]);
  let initial: Partial<TaxInput> = { regime: s.tax_regime, businessMode: s.presumptive === "none" ? "none" : s.presumptive };
  if (filing?.comp_json) { try { initial = { ...initial, ...(JSON.parse(filing.comp_json).input as Partial<TaxInput>) }; } catch { /* ignore a bad saved blob */ } }
  else if (filing?.regime === "old" || filing?.regime === "new") initial.regime = filing.regime;
  void BLANK_INPUT;
  return (
    <>
      {filing ? <p className="mb-3 text-[13px]">For filing <Link href={`${base}/filings/${filing.id}`} className="font-semibold text-brand">{filing.code} · {filing.client_name}</Link></p> : (
        <form action={`${base}/tax`} className="mb-3 flex flex-wrap items-center gap-2"><select name="fy" defaultValue={String(fy)} className={selSm}>{fyOptions(4).map((y) => <option key={y} value={y}>{fyLabel(y)}</option>)}</select><button className="h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-white">Use this year&apos;s rates</button></form>
      )}
      <TaxCalculator key={`${fy}-${fid}`} rates={rates} initial={initial} filingId={filing?.id} save={filing ? saveComputationAction : undefined} disclaimer={disclaimer} fyLabel={fyLabel(fy)} />
      <Panel title="How this works" className="mt-4"><p className="text-[13px] text-muted">Slabs, rebate, surcharge, cess and presumptive rules are read from a dated rate table, so it follows the Budget without a code change. Capital gains at special rates, AMT, interest under 234A/B/C and many exemptions are not modelled - treat the figure as a starting point for your CA.</p></Panel>
    </>
  );
}
