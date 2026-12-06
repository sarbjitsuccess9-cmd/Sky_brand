"use client";

import { useEffect, useState, useTransition } from "react";
import { Loader2, Repeat, Wallet } from "lucide-react";
import { Sheet } from "@/components/ui/Interactive";
import { LiquidToggle } from "@/components/ui/LiquidGlass";
import { useToast } from "@/components/ui/Toast";
import { PAYMENT_METHODS } from "../../types";
import { addDaysISO, todayISO } from "../../money";
import { createRecurring, purgeBills, recordPayment } from "../actions";
import type { BillRow } from "../queries";
import { fieldCls, inr, labelCls } from "./primitives";

const btn = "inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl text-[14px] font-semibold transition disabled:opacity-50";

export function PaySheet({ row, onClose, onDone }: { row: BillRow | null; onClose: () => void; onDone: () => void }) {
  const { toast } = useToast();
  const [pending, start] = useTransition();
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("upi");
  const [paidOn, setPaidOn] = useState(todayISO());
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  useEffect(() => {
    if (row) { setAmount(String(row.balance)); setPaidOn(todayISO()); setReference(""); setNote(""); }
  }, [row]);
  const bal = row?.balance ?? 0;
  const amt = Number(amount) || 0;
  return (
    <Sheet open={!!row} onClose={onClose} title="Record a payment">
      {row && (
        <form
          className="space-y-4 p-5"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const r = await recordPayment({ id: row.id, amount: amt, method: method as "upi", paidOn, reference, note });
              if (r.ok) { toast({ kind: "success", title: r.message }); onDone(); onClose(); } else toast({ kind: "error", title: r.error });
            });
          }}
        >
          <div className="rounded-2xl bg-mist p-4">
            <p className="text-[12px] text-muted">{row.invoiceNo ?? "Bill"} · {row.customerName || "Walk-in"}</p>
            <div className="mt-1 flex items-end justify-between">
              <p className="font-display text-2xl font-bold tabular-nums">{inr(row.balance, 2)}</p>
              <p className="text-[12px] text-muted">of {inr(row.grandTotal, 2)} still due</p>
            </div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white"><div className="h-full rounded-full bg-ok" style={{ width: `${Math.min(100, (row.paidAmount / (row.grandTotal || 1)) * 100)}%` }} /></div>
          </div>
          <div>
            <label className={labelCls}>Amount received</label>
            <input className={fieldCls} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))} autoFocus />
            <div className="mt-2 flex gap-2">
              {[["Full", bal], ["Half", Math.round(bal / 2)], ["25%", Math.round(bal / 4)]].map(([l, v]) => (
                <button type="button" key={String(l)} onClick={() => setAmount(String(v))} className="rounded-full border border-line px-3 py-1 text-[12px] font-semibold text-muted transition hover:border-brand hover:text-brand">{l} · {inr(Number(v))}</button>
              ))}
            </div>
            {amt > 0 && amt < bal - 0.005 && <p className="mt-2 text-[12px] text-warn">Part payment — {inr(bal - amt, 2)} will stay pending.</p>}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Method</label>
              <select className={fieldCls} value={method} onChange={(e) => setMethod(e.target.value)}>
                {PAYMENT_METHODS.filter((m) => !["later", "credit"].includes(m.id)).map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
              </select>
            </div>
            <div>
              <label className={labelCls}>Received on</label>
              <input type="date" className={fieldCls} value={paidOn} max={todayISO()} onChange={(e) => setPaidOn(e.target.value)} />
            </div>
          </div>
          <div>
            <label className={labelCls}>Reference (optional)</label>
            <input className={fieldCls} value={reference} onChange={(e) => setReference(e.target.value)} placeholder="UPI ref, cheque no…" maxLength={120} />
          </div>
          <div>
            <label className={labelCls}>Note (optional)</label>
            <input className={fieldCls} value={note} onChange={(e) => setNote(e.target.value)} maxLength={255} />
          </div>
          <button disabled={pending || amt <= 0} className={`${btn} bg-brand text-white hover:bg-brand-600`}>
            {pending ? <Loader2 className="size-4 animate-spin" /> : <Wallet className="size-4" />} Save payment
          </button>
        </form>
      )}
    </Sheet>
  );
}

export function RecurringSheet({ row, onClose, onDone }: { row: BillRow | null; onClose: () => void; onDone: () => void }) {
  const { toast } = useToast();
  const [pending, start] = useTransition();
  const [frequency, setFrequency] = useState<"weekly" | "monthly" | "quarterly" | "yearly">("monthly");
  const [startDate, setStartDate] = useState(todayISO());
  const [endDate, setEndDate] = useState("");
  const [auto, setAuto] = useState(false);
  const [dueDays, setDueDays] = useState("15");
  const [title, setTitle] = useState("");
  useEffect(() => {
    if (row) { setStartDate(addDaysISO(todayISO(), 30)); setEndDate(""); setAuto(false); setTitle(`${row.customerName || "Customer"} · retainer`); }
  }, [row]);
  return (
    <Sheet open={!!row} onClose={onClose} title="Repeat this bill">
      {row && (
        <form
          className="space-y-4 p-5"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const r = await createRecurring({ templateId: row.id, title, frequency, startDate, endDate: endDate || null, mode: auto ? "issue" : "draft", dueDays: Number(dueDays) || 0 });
              if (r.ok) { toast({ kind: "success", title: "Schedule saved", body: r.message }); onDone(); onClose(); } else toast({ kind: "error", title: r.error });
            });
          }}
        >
          <p className="rounded-2xl bg-brand-50 p-4 text-[13px] text-brand-700">
            Sky copies <b>{row.invoiceNo ?? "this bill"}</b> ({inr(row.grandTotal)}) for {row.customerName || "the customer"} on every due date — same items, new date and number.
          </p>
          <div><label className={labelCls}>Name</label><input className={fieldCls} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} /></div>
          <div>
            <label className={labelCls}>How often</label>
            <div className="grid grid-cols-4 gap-1.5 rounded-xl bg-mist p-1">
              {(["weekly", "monthly", "quarterly", "yearly"] as const).map((f) => (
                <button type="button" key={f} onClick={() => setFrequency(f)} className={`rounded-lg py-2 text-[12px] font-semibold capitalize transition ${frequency === f ? "bg-white text-brand shadow-sm" : "text-muted"}`}>{f}</button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className={labelCls}>First bill on</label><input type="date" className={fieldCls} value={startDate} onChange={(e) => setStartDate(e.target.value)} /></div>
            <div><label className={labelCls}>Stop after (optional)</label><input type="date" className={fieldCls} value={endDate} min={startDate} onChange={(e) => setEndDate(e.target.value)} /></div>
          </div>
          <div className="flex items-center justify-between gap-4 rounded-2xl border border-line p-4">
            <div>
              <p className="text-[14px] font-semibold">Issue automatically</p>
              <p className="text-[12px] text-muted">{auto ? "Gets a bill number straight away." : "Created as a draft for you to check first."}</p>
            </div>
            <LiquidToggle checked={auto} onChange={setAuto} label="Issue automatically" />
          </div>
          <div><label className={labelCls}>Payment due after (days)</label><input className={fieldCls} inputMode="numeric" value={dueDays} onChange={(e) => setDueDays(e.target.value.replace(/\D/g, "").slice(0, 3))} /></div>
          <button disabled={pending} className={`${btn} bg-brand text-white hover:bg-brand-600`}>{pending ? <Loader2 className="size-4 animate-spin" /> : <Repeat className="size-4" />} Start repeating</button>
        </form>
      )}
    </Sheet>
  );
}

export function PurgeSheet({ ids, onClose, onDone }: { ids: number[] | null; onClose: () => void; onDone: () => void }) {
  const { toast } = useToast();
  const [pending, start] = useTransition();
  const [typed, setTyped] = useState("");
  useEffect(() => setTyped(""), [ids]);
  return (
    <Sheet open={!!ids} onClose={onClose} title="Delete forever?">
      {ids && (
        <div className="space-y-4 p-5">
          <p className="text-[14px] text-ink/80">
            {ids.length === 1 ? "This bill" : `These ${ids.length} bills`}, with their items, payments and share links, will be erased and <b>cannot be brought back</b>. Issued bills must normally be kept for 6 years under GST — if in doubt, leave them in the trash.
          </p>
          <div>
            <label className={labelCls}>Type DELETE to confirm</label>
            <input className={fieldCls} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="DELETE" autoFocus />
          </div>
          <button
            disabled={pending || typed !== "DELETE"}
            onClick={() => start(async () => {
              const r = await purgeBills({ ids, confirm: true });
              if (r.ok) { toast({ kind: "success", title: r.message }); onDone(); onClose(); } else toast({ kind: "error", title: r.error });
            })}
            className={`${btn} bg-sale text-white hover:opacity-90`}
          >
            {pending && <Loader2 className="size-4 animate-spin" />} Delete forever
          </button>
          <button onClick={onClose} className={`${btn} border border-line text-ink hover:bg-mist`}>Keep them</button>
        </div>
      )}
    </Sheet>
  );
}
