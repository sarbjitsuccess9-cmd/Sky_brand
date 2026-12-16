"use client";

import { useMemo, useState } from "react";
import { Plus, Printer, Trash2 } from "lucide-react";
import { inputCls, selectCls } from "./kit";
import { GST_RATE_OPTIONS, inr, r2 } from "../types";

export function PrintButton({ label = "Print / save as PDF" }: { label?: string }) {
  return (
    <button type="button" onClick={() => window.print()} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-white px-3.5 text-[13px] font-semibold text-ink hover:border-ink print:hidden">
      <Printer className="size-4" /> {label}
    </button>
  );
}

/** Amount + GST fields with a live split, so nobody has to do the maths. Posts amount, gstRate, gstMode, intra. */
export function AmountGst({ label = "Amount", showItc, defaultIntra = true }: { label?: string; showItc?: boolean; defaultIntra?: boolean }) {
  const [amount, setAmount] = useState("");
  const [rate, setRate] = useState("0");
  const [mode, setMode] = useState<"excl" | "incl">("excl");
  const [intra, setIntra] = useState(defaultIntra);
  const split = useMemo(() => {
    const a = Number(amount) || 0, r = Number(rate) || 0;
    const base = mode === "incl" ? r2(a / (1 + r / 100)) : a;
    const gst = mode === "incl" ? r2(a - base) : r2((a * r) / 100);
    return { base, gst, total: r2(base + gst) };
  }, [amount, rate, mode]);
  return (
    <div className="col-span-full grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <label className="block"><span className="mb-1 block text-[12.5px] font-medium text-ink/80">{label}</span>
        <input name="amount" inputMode="decimal" required value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" className={inputCls} /></label>
      <label className="block"><span className="mb-1 block text-[12.5px] font-medium text-ink/80">GST rate</span>
        <select name="gstRate" value={rate} onChange={(e) => setRate(e.target.value)} className={selectCls}>{GST_RATE_OPTIONS.map((g) => <option key={g} value={g}>{g}%</option>)}</select></label>
      <label className="block"><span className="mb-1 block text-[12.5px] font-medium text-ink/80">Amount is</span>
        <select name="gstMode" value={mode} onChange={(e) => setMode(e.target.value as "excl" | "incl")} className={selectCls}><option value="excl">Before GST</option><option value="incl">Including GST</option></select></label>
      <label className="block"><span className="mb-1 block text-[12.5px] font-medium text-ink/80">Tax type</span>
        <select name="intra" value={intra ? "1" : "0"} onChange={(e) => setIntra(e.target.value === "1")} className={selectCls}><option value="1">Same state (CGST + SGST)</option><option value="0">Other state (IGST)</option></select></label>
      {showItc && (
        <label className="flex items-center gap-2 self-end pb-2 text-[13px]"><input type="checkbox" name="itc" value="1" defaultChecked className="size-4 accent-brand" /> I can claim GST credit</label>
      )}
      <p className="col-span-full rounded-xl bg-mist px-3 py-2 text-[12.5px] text-muted" aria-live="polite">
        Base <b className="text-ink">{inr(split.base, 2)}</b> + GST <b className="text-ink">{inr(split.gst, 2)}</b> = <b className="text-ink">{inr(split.total, 2)}</b>
      </p>
    </div>
  );
}

type Opt = { id: number; label: string };
/** Manual journal lines: add rows, shows whether debits equal credits. */
export function JournalLines({ accounts }: { accounts: Opt[] }) {
  const [rows, setRows] = useState([{ k: 1, dr: "", cr: "" }, { k: 2, dr: "", cr: "" }]);
  const dr = r2(rows.reduce((s, r) => s + (Number(r.dr) || 0), 0));
  const cr = r2(rows.reduce((s, r) => s + (Number(r.cr) || 0), 0));
  const upd = (k: number, f: "dr" | "cr", v: string) => setRows((x) => x.map((r) => (r.k === k ? { ...r, [f]: v, ...(f === "dr" && v ? { cr: "" } : f === "cr" && v ? { dr: "" } : {}) } : r)));
  return (
    <div className="space-y-2">
      {rows.map((r) => (
        <div key={r.k} className="grid grid-cols-[minmax(0,1fr)_88px_88px_32px] items-center gap-2 sm:grid-cols-[minmax(0,1fr)_130px_130px_32px]">
          <select name="acc" className={selectCls} defaultValue=""><option value="">Account…</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select>
          <input name="dr" inputMode="decimal" placeholder="Debit" value={r.dr} onChange={(e) => upd(r.k, "dr", e.target.value)} className={inputCls} />
          <input name="cr" inputMode="decimal" placeholder="Credit" value={r.cr} onChange={(e) => upd(r.k, "cr", e.target.value)} className={inputCls} />
          <button type="button" aria-label="Remove line" onClick={() => setRows((x) => (x.length > 2 ? x.filter((y) => y.k !== r.k) : x))} className="grid size-8 place-items-center rounded-full text-muted hover:bg-mist"><Trash2 className="size-4" /></button>
        </div>
      ))}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={() => setRows((x) => [...x, { k: Math.max(...x.map((y) => y.k)) + 1, dr: "", cr: "" }])} className="inline-flex items-center gap-1 text-[13px] font-semibold text-brand"><Plus className="size-4" /> Add a line</button>
        <p className={`text-[12.5px] font-medium ${dr === cr && dr > 0 ? "text-ok" : "text-muted"}`}>Debit {inr(dr, 2)} · Credit {inr(cr, 2)} {dr === cr && dr > 0 ? "· balanced" : dr || cr ? `· difference ${inr(Math.abs(dr - cr), 2)}` : ""}</p>
      </div>
    </div>
  );
}
