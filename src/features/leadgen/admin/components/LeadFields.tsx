"use client";

import { useRef, useState } from "react";
import { Upload } from "lucide-react";
import { BUDGET_BANDS, CSV_SAMPLE } from "../types";

const inp = "h-10 w-full rounded-xl border border-line bg-white px-3 text-[13px] outline-none placeholder:text-faint focus:border-brand focus:ring-4 focus:ring-brand/10";
const Label = ({ t, children }: { t: string; children: React.ReactNode }) => (
  <label className="block"><span className="mb-1 block text-[12px] font-semibold">{t}</span>{children}</label>
);

/** One lead typed in, and/or many leads pasted or uploaded as CSV. Both go to the same action. */
export function LeadFields({ categories, showAssign }: { categories: string[]; showAssign?: boolean }) {
  const [csv, setCsv] = useState("");
  const file = useRef<HTMLInputElement>(null);
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Label t="Lead's name"><input name="lead_name" className={inp} placeholder="Asha Menon" autoComplete="off" /></Label>
        <Label t="Phone"><input name="lead_phone" className={inp} inputMode="tel" placeholder="98765 01234" autoComplete="off" /></Label>
        <Label t="E-mail"><input name="lead_email" type="email" className={inp} placeholder="asha@example.in" autoComplete="off" /></Label>
        <Label t="What do they need?"><input name="lead_need" className={inp} placeholder="20 office chairs for a new clinic" autoComplete="off" /></Label>
        <Label t="Category">
          <input name="lead_category" list="lg-cats" className={inp} placeholder="furniture_store" autoComplete="off" />
          <datalist id="lg-cats">{categories.map((c) => <option key={c} value={c} />)}</datalist>
        </Label>
        <Label t="Budget">
          <select name="lead_budget" className={inp} defaultValue="">{BUDGET_BANDS.map((b) => <option key={b.key} value={b.key}>{b.label}</option>)}</select>
        </Label>
        <Label t="City"><input name="lead_city" className={inp} placeholder="Pune" autoComplete="off" /></Label>
        <Label t="State"><input name="lead_state" className={inp} placeholder="Maharashtra" autoComplete="off" /></Label>
        <Label t="Note members see before claiming"><input name="lead_brief" className={inp} placeholder="Wants a quote this week" maxLength={500} /></Label>
        <Label t="Internal note (staff only)"><input name="lead_notes" className={inp} maxLength={500} /></Label>
        {showAssign && <Label t="Give to (fixed mode: member id like entrepreneur:200, or e-mail)"><input name="lead_assign" className={inp} placeholder="entrepreneur:201" /></Label>}
      </div>
      <div className="rounded-2xl border border-dashed border-line p-3">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <p className="text-[12.5px] font-semibold">Many leads at once — paste rows or choose a CSV file</p>
          <button type="button" onClick={() => file.current?.click()} className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line px-3 text-[12px] font-semibold hover:border-ink"><Upload className="size-3.5" /> Choose file</button>
          <button type="button" onClick={() => setCsv(CSV_SAMPLE)} className="text-[12px] font-medium text-brand">Show the format</button>
          <input ref={file} type="file" accept=".csv,text/csv,text/plain" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setCsv(await f.text()); e.target.value = ""; }} />
        </div>
        <textarea name="csv" value={csv} onChange={(e) => setCsv(e.target.value)} rows={5} spellCheck={false} placeholder={"name,phone,email,city,state,category,need,budget\nAsha Menon,9876501234,,Pune,Maharashtra,furniture_store,20 office chairs,25k_1l"} className="w-full rounded-xl border border-line bg-white p-3 font-mono text-[12px] outline-none focus:border-brand" />
        <p className="mt-1 text-[11.5px] text-muted">Needs a header row. A name, a phone or e-mail, and what they need (or a category) are required. Repeats inside the batch are skipped.</p>
      </div>
    </div>
  );
}
