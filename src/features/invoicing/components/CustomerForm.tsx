"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BadgeCheck, Loader2, Plus, Trash2 } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/lib/utils";
import { saveCustomerFullAction } from "../actions";
import { stateFromGstinPrefix, stateLabel, validateGstin, validatePan } from "../gst";
import { TEMPLATES } from "../templates";
import type { CustomerFull } from "../types";
import { ErrorText, Seg, StateSelect, inputCls, labelCls } from "./ui";

export const blankCustomer: CustomerFull = {
  id: 0, name: "", businessName: "", tags: "", creditLimit: null, paymentTermsDays: null, birthday: null, anniversary: null, preferredTemplate: "", source: "manual",
  gstin: "", pan: "", mobile: "", email: "", stateCode: "", billing: "", shipping: "", notes: "", addresses: [],
};

/** Every field of a customer, editable in one form (used on the customer page and in the "Add customer" sheet). */
export function CustomerForm({ initial, isAdmin, onSaved, submitLabel = "Save customer" }: { initial: CustomerFull; isAdmin: boolean; onSaved?: (id: number) => void; submitLabel?: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const [c, setC] = useState<CustomerFull>(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const up = (p: Partial<CustomerFull>) => setC((x) => ({ ...x, ...p }));
  const g = c.gstin.length === 15 ? validateGstin(c.gstin) : null;
  const tags = c.tags.split(",").map((t) => t.trim()).filter(Boolean);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    const r = await saveCustomerFullAction({ ...c, id: c.id || null, creditLimit: c.creditLimit, source: c.source || "manual" });
    setBusy(false);
    if (!r.ok) return setErr(r.error);
    toast({ kind: "success", title: "Customer saved" });
    onSaved ? onSaved(r.id) : router.refresh();
  };
  const num = (v: string) => (v.trim() === "" ? null : Math.max(0, parseFloat(v) || 0));
  return (
    <form onSubmit={save} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label className={labelCls}>Contact name</label><input className={inputCls} value={c.name} onChange={(e) => up({ name: e.target.value })} autoFocus={!c.id} /></div>
        <div><label className={labelCls}>Business name</label><input className={inputCls} value={c.businessName} onChange={(e) => up({ businessName: e.target.value })} placeholder="If it's a company" /></div>
        <div>
          <label className={labelCls}>GSTIN</label>
          <input className={cn(inputCls, "font-mono uppercase", g && !g.ok && "border-sale", g?.ok && "border-ok")} maxLength={15} value={c.gstin}
            onChange={(e) => { const v = e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, ""); const ck = v.length === 15 ? validateGstin(v) : null; up({ gstin: v, ...(ck?.ok ? { stateCode: ck.stateCode!, pan: ck.pan ?? c.pan } : v.length >= 2 && !c.stateCode && stateFromGstinPrefix(v) ? { stateCode: stateFromGstinPrefix(v) } : {}) }); }} />
          {g ? (g.ok ? <p className="mt-1 flex items-center gap-1 text-[12.5px] text-ok"><BadgeCheck className="size-3.5" /> Valid · {stateLabel(g.stateCode)}</p> : <ErrorText>{g.error}</ErrorText>) : null}
        </div>
        <div><label className={labelCls}>PAN</label><input className={cn(inputCls, "font-mono uppercase")} maxLength={10} value={c.pan} onChange={(e) => up({ pan: e.target.value.toUpperCase() })} />{c.pan.length === 10 && !validatePan(c.pan).ok ? <ErrorText>{validatePan(c.pan).error}</ErrorText> : null}</div>
        <div><label className={labelCls}>Phone</label><input className={inputCls} inputMode="tel" value={c.mobile} onChange={(e) => up({ mobile: e.target.value })} /></div>
        <div><label className={labelCls}>Email</label><input className={inputCls} type="email" value={c.email} onChange={(e) => up({ email: e.target.value })} /></div>
        <div className="sm:col-span-2"><label className={labelCls}>State (place of supply)</label><StateSelect value={c.stateCode} onChange={(s) => up({ stateCode: s })} /></div>
        <div><label className={labelCls}>Billing address</label><textarea rows={3} className={cn(inputCls, "h-auto py-2.5")} value={c.billing} onChange={(e) => up({ billing: e.target.value })} /></div>
        <div><label className={labelCls}>Default shipping address <span className="font-normal text-faint">(blank = same)</span></label><textarea rows={3} className={cn(inputCls, "h-auto py-2.5")} value={c.shipping} onChange={(e) => up({ shipping: e.target.value })} /></div>
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between"><p className="text-[13px] font-semibold">More shipping addresses</p>
          <button type="button" onClick={() => up({ addresses: [...c.addresses, { label: "", address: "", stateCode: "" }] })} className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-brand"><Plus className="size-3.5" /> Add address</button></div>
        {c.addresses.length === 0 ? <p className="text-[12.5px] text-muted">Warehouses, branches, home — pick any of them on a bill.</p> : null}
        <div className="space-y-2">
          {c.addresses.map((a, i) => (
            <div key={a.id ?? `n${i}`} className="grid gap-2 rounded-xl border border-line p-3 sm:grid-cols-[140px_1fr_auto]">
              <input className={cn(inputCls, "h-10")} placeholder="Label (Warehouse)" value={a.label} onChange={(e) => up({ addresses: c.addresses.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} />
              <textarea rows={2} className={cn(inputCls, "h-auto py-2")} placeholder="Address" value={a.address} onChange={(e) => up({ addresses: c.addresses.map((x, j) => (j === i ? { ...x, address: e.target.value } : x)) })} />
              <button type="button" aria-label="Remove address" className="grid size-10 place-items-center rounded-full text-faint hover:bg-sale/10 hover:text-sale" onClick={() => up({ addresses: c.addresses.filter((_, j) => j !== i) })}><Trash2 className="size-4" /></button>
            </div>
          ))}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className={labelCls}>Tags / groups <span className="font-normal text-faint">(comma separated)</span></label>
          <input className={inputCls} value={c.tags} onChange={(e) => up({ tags: e.target.value })} placeholder="wholesale, Delhi, VIP" />
          {tags.length ? <p className="mt-1.5 flex flex-wrap gap-1.5">{tags.map((t) => <span key={t} className="rounded-full bg-brand/10 px-2.5 py-0.5 text-[12px] font-semibold text-brand">{t}</span>)}</p> : null}
        </div>
        <div><label className={labelCls}>Credit limit ₹</label><input className={inputCls} inputMode="decimal" value={c.creditLimit ?? ""} placeholder="No limit" onChange={(e) => up({ creditLimit: num(e.target.value) })} /></div>
        <div>
          <label className={labelCls}>Payment terms (days to pay)</label>
          <div className="flex items-center gap-2"><input className={cn(inputCls, "w-24")} inputMode="numeric" value={c.paymentTermsDays ?? ""} placeholder="Default" onChange={(e) => up({ paymentTermsDays: e.target.value === "" ? null : Math.min(365, Math.round(num(e.target.value) ?? 0)) })} />
            <Seg value={String(c.paymentTermsDays ?? "")} onChange={(v) => up({ paymentTermsDays: v === "" ? null : Number(v) })} items={[{ id: "0", label: "Now" }, { id: "15", label: "15d" }, { id: "30", label: "30d" }]} /></div>
        </div>
        <div><label className={labelCls}>Birthday</label><input type="date" className={inputCls} value={c.birthday ?? ""} onChange={(e) => up({ birthday: e.target.value || null })} /></div>
        <div><label className={labelCls}>Anniversary</label><input type="date" className={inputCls} value={c.anniversary ?? ""} onChange={(e) => up({ anniversary: e.target.value || null })} /></div>
        <div className="sm:col-span-2"><label className={labelCls}>Preferred bill design</label>
          <select className={inputCls} value={c.preferredTemplate} onChange={(e) => up({ preferredTemplate: e.target.value })}><option value="">My default design</option>{TEMPLATES.filter((t) => isAdmin || !t.adminOnly).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></div>
        <div className="sm:col-span-2"><label className={labelCls}>Notes</label><input className={inputCls} maxLength={255} value={c.notes} onChange={(e) => up({ notes: e.target.value })} placeholder="Only you see this" /></div>
      </div>
      <ErrorText>{err}</ErrorText>
      <button disabled={busy} className="inline-flex h-11 items-center gap-2 rounded-full bg-brand px-6 text-[13.5px] font-semibold text-white shadow-glow transition hover:bg-brand-600 active:scale-95 disabled:opacity-60">{busy ? <Loader2 className="size-4 animate-spin" /> : null} {submitLabel}</button>
    </form>
  );
}
