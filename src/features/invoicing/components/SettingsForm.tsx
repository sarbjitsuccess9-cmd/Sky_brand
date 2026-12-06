"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { BadgeCheck, ImagePlus, Loader2, X } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { LiquidToggle } from "@/components/ui/LiquidGlass";
import { cn } from "@/lib/utils";
import { saveProfileAction } from "../actions";
import { stateFromGstinPrefix, validateGstin, validatePan } from "../gst";
import { financialYear, formatInvoiceNo, todayISO } from "../money";
import { DOC_TYPE_IDS, DOC_TYPES, type OwnerProfile } from "../types";
import { ErrorText, StateSelect, Step, imageToDataUrl, inputCls, labelCls } from "./ui";

export function ImageField({ label, value, onChange, hint, max = 480 }: { label: string; value: string; onChange: (v: string) => void; hint?: string; max?: number }) {
  const ref = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  return (
    <div>
      <p className={labelCls}>{label}</p>
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => ref.current?.click()} className="relative grid h-20 w-32 shrink-0 place-items-center overflow-hidden rounded-xl border border-dashed border-line bg-mist transition hover:border-brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {value ? <img src={value} alt="" className="size-full object-contain p-1.5" /> : <ImagePlus className="size-5 text-faint" />}
        </button>
        <div className="text-[12.5px] text-muted">
          <p>{hint ?? "PNG or JPG — resized automatically."}</p>
          {value ? <button type="button" onClick={() => onChange("")} className="mt-1 inline-flex items-center gap-1 font-semibold text-sale"><X className="size-3.5" /> Remove</button> : null}
        </div>
        <input ref={ref} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; try { onChange(await imageToDataUrl(f, max)); } catch (x) { toast({ kind: "error", title: "That didn't work", body: x instanceof Error ? x.message : "" }); } }} />
      </div>
    </div>
  );
}

export function SettingsForm({ profile }: { profile: OwnerProfile }) {
  const router = useRouter();
  const { toast } = useToast();
  const [p, setP] = useState(profile);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ path: string; message: string } | null>(null);
  const upd = (patch: Partial<OwnerProfile>) => setP((x) => ({ ...x, ...patch }));
  const g = p.gstin.length === 15 ? validateGstin(p.gstin) : null;
  const at = (k: string) => (err?.path === k ? err.message : null);
  const sample = (t: (typeof DOC_TYPE_IDS)[number]) => formatInvoiceNo(p.numbering, t, financialYear(todayISO()), 1);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const r = await saveProfileAction({ ...p, defaultDueDays: Number(p.defaultDueDays) || 0 });
    setBusy(false);
    if (!r.ok) {
      setErr({ path: r.path ?? "", message: r.error });
      return toast({ kind: "error", title: "One thing to fix", body: r.error });
    }
    toast({ kind: "success", title: "Business details saved" });
    router.refresh();
  };

  return (
    <form onSubmit={save} className="grid items-start gap-4 lg:grid-cols-2">
      <div className="space-y-4">
        <Step title="Your business" hint="Printed at the top of every bill.">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2"><label className={labelCls} htmlFor="bn">Business name</label><input id="bn" className={cn(inputCls, at("businessName") && "border-sale")} value={p.businessName} onChange={(e) => upd({ businessName: e.target.value })} /><ErrorText>{at("businessName")}</ErrorText></div>
            <div className="flex items-center justify-between rounded-xl bg-mist px-3.5 py-2.5 sm:col-span-2">
              <span className="text-[13.5px]"><b>Registered for GST</b><span className="block text-[12px] text-muted">Off = you can only issue bills of supply and simple bills.</span></span>
              <LiquidToggle checked={p.gstRegistered} onChange={(v) => upd({ gstRegistered: v })} label="Registered for GST" />
            </div>
            {p.gstRegistered ? (
              <div>
                <label className={labelCls} htmlFor="gs">Your GSTIN</label>
                <input id="gs" className={cn(inputCls, "font-mono uppercase", ((g && !g.ok) || at("gstin")) && "border-sale", g?.ok && "border-ok")} maxLength={15} value={p.gstin} onChange={(e) => { const v = e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, ""); const ck = v.length === 15 ? validateGstin(v) : null; upd({ gstin: v, ...(ck?.ok ? { stateCode: ck.stateCode!, pan: ck.pan ?? p.pan } : v.length >= 2 && stateFromGstinPrefix(v) && !p.stateCode ? { stateCode: stateFromGstinPrefix(v) } : {}) }); }} />
                {g ? (g.ok ? <p className="mt-1 flex items-center gap-1 text-[12.5px] text-ok"><BadgeCheck className="size-3.5" /> Valid GSTIN</p> : <ErrorText>{g.error}</ErrorText>) : null}
                <ErrorText>{at("gstin")}</ErrorText>
              </div>
            ) : null}
            <div><label className={labelCls} htmlFor="pn">PAN</label><input id="pn" className={cn(inputCls, "font-mono uppercase", at("pan") && "border-sale")} maxLength={10} value={p.pan} onChange={(e) => upd({ pan: e.target.value.toUpperCase() })} />{p.pan.length === 10 && !validatePan(p.pan).ok ? <ErrorText>{validatePan(p.pan).error}</ErrorText> : null}<ErrorText>{at("pan")}</ErrorText></div>
            <div className="sm:col-span-2"><label className={labelCls}>Your state (decides CGST/SGST or IGST)</label><StateSelect value={p.stateCode} onChange={(c) => upd({ stateCode: c })} invalid={Boolean(at("stateCode"))} /><ErrorText>{at("stateCode")}</ErrorText></div>
            <div className="sm:col-span-2"><label className={labelCls} htmlFor="ad">Address</label><textarea id="ad" rows={2} className={cn(inputCls, "h-auto py-2.5")} value={p.address} onChange={(e) => upd({ address: e.target.value })} /></div>
            <div><label className={labelCls}>Phone</label><input className={inputCls} inputMode="tel" value={p.phone} onChange={(e) => upd({ phone: e.target.value })} /></div>
            <div><label className={labelCls}>Email</label><input className={cn(inputCls, at("email") && "border-sale")} type="email" value={p.email} onChange={(e) => upd({ email: e.target.value })} /><ErrorText>{at("email")}</ErrorText></div>
            <div className="sm:col-span-2"><label className={labelCls}>Website</label><input className={inputCls} value={p.website} onChange={(e) => upd({ website: e.target.value })} /></div>
          </div>
        </Step>
        <Step title="Bank & UPI" hint="Shown on bills with a payment QR so customers can pay in seconds.">
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className={labelCls}>Account holder</label><input className={inputCls} value={p.bankHolder} onChange={(e) => upd({ bankHolder: e.target.value })} /></div>
            <div><label className={labelCls}>Bank</label><input className={inputCls} value={p.bankName} onChange={(e) => upd({ bankName: e.target.value })} /></div>
            <div><label className={labelCls}>Branch</label><input className={inputCls} value={p.bankBranch} onChange={(e) => upd({ bankBranch: e.target.value })} /></div>
            <div><label className={labelCls}>Account number</label><input className={inputCls} inputMode="numeric" value={p.bankAccount} onChange={(e) => upd({ bankAccount: e.target.value.replace(/\D/g, "") })} /></div>
            <div><label className={labelCls}>IFSC</label><input className={cn(inputCls, "uppercase")} maxLength={11} value={p.bankIfsc} onChange={(e) => upd({ bankIfsc: e.target.value.toUpperCase() })} /></div>
            <div><label className={labelCls}>UPI ID</label><input className={cn(inputCls, at("upiId") && "border-sale")} placeholder="name@bank" value={p.upiId} onChange={(e) => upd({ upiId: e.target.value.trim() })} /><ErrorText>{at("upiId")}</ErrorText></div>
          </div>
        </Step>
      </div>
      <div className="space-y-4">
        <Step title="Logo & signature">
          <div className="grid gap-4 sm:grid-cols-2">
            <ImageField label="Logo" value={p.logo} onChange={(v) => upd({ logo: v })} />
            <ImageField label="Signature" value={p.signature} onChange={(v) => upd({ signature: v })} hint="Sign on white paper, photograph it." max={420} />
          </div>
          <ErrorText>{at("logo") || at("signature")}</ErrorText>
        </Step>
        <Step title="Defaults" hint="Every new bill starts with these.">
          <div className="grid gap-3">
            <div><label className={labelCls}>Terms &amp; conditions</label><textarea rows={4} className={cn(inputCls, "h-auto py-2.5")} value={p.defaultTerms} onChange={(e) => upd({ defaultTerms: e.target.value })} /></div>
            <div><label className={labelCls}>Notes</label><textarea rows={2} className={cn(inputCls, "h-auto py-2.5")} value={p.defaultNotes} onChange={(e) => upd({ defaultNotes: e.target.value })} /></div>
            <div className="grid grid-cols-2 items-end gap-3">
              <div><label className={labelCls}>Payment due after (days)</label><input className={inputCls} inputMode="numeric" value={p.defaultDueDays} onChange={(e) => upd({ defaultDueDays: Number(e.target.value.replace(/\D/g, "")) || 0 })} /></div>
              <div className="flex items-center justify-between rounded-xl bg-mist px-3.5 py-3 text-[13.5px]">Round off total <LiquidToggle checked={p.roundOff} onChange={(v) => upd({ roundOff: v })} label="Round off" /></div>
            </div>
          </div>
        </Step>
        <Step title="Numbering" hint="One running number per bill type per financial year (1 Apr – 31 Mar). GST allows 16 characters at most.">
          <div className="grid grid-cols-2 gap-x-3 gap-y-2.5 sm:grid-cols-3">
            {DOC_TYPE_IDS.map((t) => (
              <div key={t}>
                <label className="mb-1 block text-[11.5px] text-muted">{DOC_TYPES[t].label}</label>
                <input className={cn(inputCls, "h-10 font-mono uppercase")} maxLength={5} value={p.numbering.prefix[t]} onChange={(e) => upd({ numbering: { ...p.numbering, prefix: { ...p.numbering.prefix, [t]: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "") } } })} />
              </div>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <div><label className={labelCls}>Digits in number</label><select className={inputCls} value={p.numbering.pad} onChange={(e) => upd({ numbering: { ...p.numbering, pad: Number(e.target.value) } })}>{[3, 4, 5, 6].map((n) => <option key={n} value={n}>{n} (e.g. {String(1).padStart(n, "0")})</option>)}</select></div>
            <div><label className={labelCls}>Financial year style</label><select className={inputCls} value={p.numbering.fy} onChange={(e) => upd({ numbering: { ...p.numbering, fy: e.target.value as "long" | "short" } })}><option value="long">2026-27</option><option value="short">26-27</option></select></div>
          </div>
          <p className="mt-3 rounded-xl bg-mist px-3.5 py-2.5 font-mono text-[13px]">{sample("tax_invoice")} <span className="text-faint">·</span> {sample("credit_note")}{sample("tax_invoice").length > 16 ? <span className="ml-2 font-sans text-sale">longer than 16 characters</span> : null}</p>
        </Step>
      </div>
      <div className="lg:col-span-2">
        <button disabled={busy} className="inline-flex h-12 items-center gap-2 rounded-full bg-brand px-7 text-[14.5px] font-semibold text-white shadow-glow transition hover:bg-brand-600 active:scale-95 disabled:opacity-60">{busy ? <Loader2 className="size-4 animate-spin" /> : null} Save business details</button>
      </div>
    </form>
  );
}
