"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Eye, Loader2 } from "lucide-react";
import { LiquidToggle } from "@/components/ui/LiquidGlass";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/lib/utils";
import { decideApplicationAction, releasePayoutAction, resolveDisputeAction, revealPayoutAction, saveSettingsAction, setCreatorFlagsAction, updateRequestAction } from "../admin-actions";
import type { Settings } from "../queries";
import { ActionForm, SubmitButton, fieldCls } from "./ActionForm";

const sm = `${fieldCls} h-10 text-[13.5px]`;

export function DecideForm({ id }: { id: number }) {
  const [reject, setReject] = useState(false);
  return (
    <ActionForm action={decideApplicationAction} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      <textarea name="note" rows={2} maxLength={500} placeholder={reject ? "Reason (the applicant sees this)" : "Welcome note (optional)"} className={cn(fieldCls, "py-2 text-[13.5px]")} />
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" name="decision" value="approve" onClick={() => setReject(false)} className="h-10 rounded-full bg-ok px-5 text-[13px] font-bold text-white transition active:scale-95">Approve</button>
        <button type="submit" name="decision" value="reject" onClick={() => setReject(true)} className="h-10 rounded-full border border-sale/40 px-5 text-[13px] font-bold text-sale transition hover:bg-sale/10 active:scale-95">Reject</button>
      </div>
    </ActionForm>
  );
}

/** Verified / featured toggles, promo weight and suspend — each saves on tap. */
export function FlagControls({ id, verified, promoted, weight, status }: { id: number; verified: boolean; promoted: boolean; weight: number; status: string }) {
  const [v, setV] = useState(verified);
  const [p, setP] = useState(promoted);
  const [w, setW] = useState(String(weight));
  const [pending, start] = useTransition();
  const { toast } = useToast();
  const router = useRouter();
  const send = (field: string, value: string, note?: string) =>
    start(async () => {
      const fd = new FormData();
      fd.set("id", String(id)); fd.set("field", field); fd.set("value", value);
      if (note) fd.set("note", note);
      const r = await setCreatorFlagsAction(undefined, fd);
      if (r?.ok) { toast({ kind: "success", title: r.message ?? "Saved" }); router.refresh(); } else toast({ kind: "error", title: "Couldn't save", body: r?.error });
    });
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px]">
      <label className="flex items-center gap-2">Verified <LiquidToggle checked={v} onChange={(x) => { setV(x); send("verified", x ? "1" : "0"); }} label="Verified badge" /></label>
      <label className="flex items-center gap-2">Featured <LiquidToggle checked={p} onChange={(x) => { setP(x); send("promoted", x ? "1" : "0"); }} label="Featured creator" /></label>
      {p && (
        <label className="flex items-center gap-1.5">Weight
          <input value={w} onChange={(e) => setW(e.target.value)} onBlur={() => Number(w) !== weight && send("weight", w)} inputMode="numeric" className="h-9 w-16 rounded-lg border border-line bg-white px-2 text-center" />
        </label>
      )}
      {status === "approved" && <button disabled={pending} onClick={() => { const n = window.prompt("Why is this creator being suspended? (they will see it)"); if (n) send("status", "suspended", n); }} className="h-9 rounded-full border border-line px-3 font-semibold text-sale hover:bg-sale/10">Suspend</button>}
      {status === "suspended" && <button disabled={pending} onClick={() => send("status", "approved")} className="h-9 rounded-full bg-ok/10 px-3 font-semibold text-ok">Reinstate</button>}
      {pending && <Loader2 className="size-4 animate-spin text-muted" />}
    </div>
  );
}

export function ResolveForm({ id }: { id: number }) {
  return (
    <ActionForm action={resolveDisputeAction} className="grid gap-2 sm:grid-cols-[200px_1fr_auto]">
      <input type="hidden" name="id" value={id} />
      <select name="outcome" className={sm}><option value="release_creator">Pay the creator</option><option value="refund_brand">Refund the brand</option><option value="no_action">No change</option></select>
      <input name="resolution" required minLength={5} maxLength={600} placeholder="What you decided and why" className={sm} />
      <SubmitButton size="sm">Resolve</SubmitButton>
    </ActionForm>
  );
}

export function PayoutRow({ id, held, approved }: { id: number; held: boolean; approved: number }) {
  const [text, setText] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={pending} onClick={() => start(async () => { const r = await revealPayoutAction(id); setText(r.ok ? (r.text ?? "") : (r.error ?? "")); })} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3 text-[12.5px] font-semibold hover:border-ink"><Eye className="size-3.5" /> Show payout details</button>
        {text && <code className="rounded-lg bg-mist px-2.5 py-1.5 text-[12.5px]">{text}</code>}
      </div>
      {approved > 0 && (
        held ? <p className="text-[12.5px] font-semibold text-sale">Open dispute — resolve it before paying.</p> : (
          <ActionForm action={releasePayoutAction} className="flex flex-wrap gap-2">
            <input type="hidden" name="id" value={id} />
            <input name="ref" required minLength={4} placeholder="UTR / UPI reference of your transfer" className={cn(sm, "max-w-xs flex-1")} />
            <SubmitButton size="sm" variant="dark">Mark ₹{approved.toLocaleString("en-IN")} paid</SubmitButton>
          </ActionForm>
        )
      )}
    </div>
  );
}

export function RequestForm({ id, status, note }: { id: number; status: string; note: string | null }) {
  return (
    <ActionForm action={updateRequestAction} className="flex flex-wrap gap-2">
      <input type="hidden" name="id" value={id} />
      <select name="status" defaultValue={status} className={sm}>{["requested", "assigned", "in_progress", "closed"].map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}</select>
      <input name="staff_note" defaultValue={note ?? ""} placeholder="Note" className={cn(sm, "min-w-40 flex-1")} />
      <SubmitButton size="sm" variant="outline">Save</SubmitButton>
    </ActionForm>
  );
}

export function SettingsForm({ s }: { s: Settings }) {
  const F = ({ k, label, hint, v }: { k: string; label: string; hint: string; v: number }) => (
    <label className="block"><span className="mb-1 block text-[13px] font-semibold">{label}</span><input name={k} defaultValue={v} inputMode="decimal" className={`${fieldCls} h-11`} /><span className="mt-1 block text-[12px] text-muted">{hint}</span></label>
  );
  return (
    <ActionForm action={saveSettingsAction} className="grid max-w-3xl gap-4 sm:grid-cols-2">
      <F k="fee_percent" label="Sky fee (%)" hint="Taken from the creator's side of every payout. Applies to deals accepted from now on." v={s.fee_percent} />
      <F k="brand_gst_percent" label="GST added for brands (%)" hint="Added on top of what the brand pays into escrow." v={s.brand_gst_percent} />
      <F k="min_budget" label="Minimum offer per creator (₹)" hint="For fixed-fee and hybrid campaigns." v={s.min_budget} />
      <F k="max_revisions" label="Revision rounds" hint="How many times a brand can ask for changes." v={s.max_revisions} />
      <F k="max_creators_per_brief" label="Creators per brief" hint="Most creators one brief can go to (for comparing quotes)." v={s.max_creators_per_brief} />
      <div className="sm:col-span-2"><SubmitButton>Save settings</SubmitButton></div>
    </ActionForm>
  );
}
