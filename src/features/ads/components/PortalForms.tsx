"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2, Pause, Pencil, Play, Square, Trash2, Undo2 } from "lucide-react";
import { ActionForm, ConfirmButton, SubmitButton } from "@/features/admin/components/ActionForm";
import { useToast } from "@/components/ui/Toast";
import { PayButton } from "@/features/payments/components/PayButton";
import { cn } from "@/lib/utils";
import { cancelTopupAction, createTopupAction, requestRefundAction, saveMyBillingAction, setMyCampaignStatusAction } from "../portal-actions";
import { skinClass, type Skin } from "./CampaignForm";
import type { CampaignStatus } from "../types";

const inr = (n: number) => `₹${Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

/** Wallet top-up: choose an amount → server stores it → pay (Razorpay, or the team collects when no gateway keys are set). */
export function TopupBox({ skin, min, max, gst, presets, pending }: { skin: Skin; min: number; max: number; gst: number; presets: number[]; pending: { id: number; amount: number }[] }) {
  const k = skinClass(skin);
  const router = useRouter();
  const { toast } = useToast();
  const [amount, setAmount] = useState(presets[1] ?? 2000);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<{ id: number; amount: number } | null>(pending[0] ?? null);
  const total = Math.round(amount * (1 + gst / 100) * 100) / 100;
  async function go() {
    setBusy(true);
    const r = await createTopupAction(amount);
    setBusy(false);
    if (!r.ok || !r.topupId) return toast({ kind: "error", title: r.error ?? "Couldn’t start the top-up" });
    setOpen({ id: r.topupId, amount: r.amount ?? amount });
  }
  async function cancel() {
    if (!open) return;
    await cancelTopupAction(open.id);
    setOpen(null);
    router.refresh();
  }
  return (
    <div className="space-y-3">
      {open ? (
        <div className={cn("space-y-3 p-4", k.soft)}>
          <p className={cn("text-[14px] font-bold", k.strong)}>Add {inr(open.amount)} to your ad wallet</p>
          <p className={cn("text-[12.5px]", k.muted)}>{inr(open.amount)} + {gst}% GST = {inr(Math.round(open.amount * (1 + gst / 100) * 100) / 100)}. The full {inr(open.amount)} goes into your wallet; the GST is on your receipt.</p>
          <div className="flex flex-wrap items-center gap-2">
            <PayButton label="Pay now" input={{ purpose: "ad_wallet", refId: String(open.id), amount: open.amount, gstPercent: gst, description: `Sky Ads wallet top-up ${inr(open.amount)}` }} onDone={() => { setOpen(null); router.refresh(); }} />
            <button type="button" onClick={cancel} className={cn("h-10 rounded-full px-4 text-[13px] font-semibold hover:underline", k.muted)}>Choose a different amount</button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {presets.map((p) => (
              <button key={p} type="button" onClick={() => setAmount(p)} className={cn("h-10 rounded-full px-4 text-[13px] font-bold ring-1 transition", amount === p ? "bg-brand text-white ring-brand" : "bg-white text-ink ring-line hover:ring-brand/40")}>{inr(p)}</button>
            ))}
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <label className="min-w-[160px] flex-1">
              <span className={k.label}>Or type an amount</span>
              <input type="number" min={min} max={max} step="100" value={amount} onChange={(e) => setAmount(Number(e.target.value))} className={k.input} />
            </label>
            <button type="button" onClick={go} disabled={busy || !(amount >= min && amount <= max)} className="inline-flex h-10 items-center gap-2 rounded-full bg-brand px-5 text-[13px] font-bold text-white transition hover:bg-brand-600 disabled:opacity-50">
              {busy && <Loader2 className="size-4 animate-spin" />} Continue — {inr(total)} with GST
            </button>
          </div>
          <p className={cn("text-[12px]", k.muted)}>From {inr(min)} to {inr(max)}. Unused money can be refunded any time.</p>
        </>
      )}
    </div>
  );
}

export function RefundForm({ skin, balance }: { skin: Skin; balance: number }) {
  const k = skinClass(skin);
  return (
    <ActionForm action={requestRefundAction} resetOnSuccess className="grid gap-2 sm:grid-cols-[160px_1fr_auto] sm:items-end">
      <label><span className={k.label}>Amount (₹)</span><input name="amount" type="number" min={100} max={Math.floor(balance)} step="1" required defaultValue={Math.floor(balance) >= 100 ? Math.floor(balance) : ""} className={k.input} /></label>
      <label><span className={k.label}>Why (optional)</span><input name="reason" maxLength={255} className={k.input} /></label>
      <SubmitButton variant="outline">Ask for a refund</SubmitButton>
    </ActionForm>
  );
}

export function BillingForm({ skin, name, gstin }: { skin: Skin; name: string; gstin: string | null }) {
  const k = skinClass(skin);
  return (
    <ActionForm action={saveMyBillingAction} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <label><span className={k.label}>Name on receipts</span><input name="name" defaultValue={name} maxLength={160} className={k.input} /></label>
      <label><span className={k.label}>GSTIN (optional)</span><input name="gstin" defaultValue={gstin ?? ""} maxLength={15} placeholder="22AAAAA0000A1Z5" className={k.input} /></label>
      <SubmitButton variant="outline">Save</SubmitButton>
    </ActionForm>
  );
}

const btn = "inline-flex h-8 items-center gap-1 rounded-full px-3 text-[12px] font-semibold ring-1 ring-line transition hover:ring-brand/40";
/** Pause / resume / end / withdraw / delete — depends on the campaign's state. */
export function CampaignActions({ id, status, pauseReason, editHref }: { id: number; status: CampaignStatus; pauseReason: string | null; editHref: string }) {
  const one = (op: string, label: React.ReactNode, cls = btn) => (
    <ActionForm action={setMyCampaignStatusAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="op" value={op} />
      <SubmitButton variant="ghost" size="sm" className={cls}>{label}</SubmitButton>
    </ActionForm>
  );
  const staffPaused = status === "paused" && (pauseReason === "staff" || pauseReason === "fraud");
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {status !== "ended" && status !== "pending" && <a href={editHref} className={btn}><Pencil className="size-3" aria-hidden /> Edit</a>}
      {status === "approved" && one("pause", <><Pause className="size-3" aria-hidden /> Pause</>)}
      {status === "paused" && !staffPaused && one("resume", <><Play className="size-3" aria-hidden /> Resume</>)}
      {status === "pending" && one("withdraw", <><Undo2 className="size-3" aria-hidden /> Take back</>)}
      {["approved", "paused"].includes(status) && (
        <ActionForm action={setMyCampaignStatusAction}>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="op" value="end" />
          <ConfirmButton confirmLabel="End for good?"><Square className="size-3" aria-hidden /> End</ConfirmButton>
        </ActionForm>
      )}
      {["draft", "rejected"].includes(status) && (
        <ActionForm action={setMyCampaignStatusAction}>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="op" value="delete" />
          <ConfirmButton confirmLabel="Delete?"><Trash2 className="size-3" aria-hidden /> Delete</ConfirmButton>
        </ActionForm>
      )}
    </div>
  );
}
