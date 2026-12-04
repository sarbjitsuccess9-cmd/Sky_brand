"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Loader2 } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { Input } from "@/components/ui/Form";
import { cn } from "@/lib/utils";
import { addProgramProductAction, cancelOrderAction, markOrderPaidAction, removeProgramProductAction, setOrderStatusAction, setProgramPausedAction, settleWithdrawalAction } from "../actions";

type R = { ok?: boolean; error?: string; message?: string } | undefined;
const btn = "inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-semibold transition active:scale-95 disabled:opacity-50";

/** One button that runs a server action, toasts the result and refreshes the page. */
export function ActionButton({ run, children, tone = "outline", confirm }: { run: () => Promise<R>; children: React.ReactNode; tone?: "outline" | "primary" | "danger"; confirm?: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const [p, start] = useTransition();
  return (
    <button
      type="button"
      disabled={p}
      onClick={() => {
        if (confirm && !window.confirm(confirm)) return;
        start(async () => {
          const r = await run();
          toast(r?.ok ? { kind: "success", title: r.message ?? "Done" } : { kind: "error", title: r?.error ?? "Something went wrong" });
          router.refresh();
        });
      }}
      className={cn(btn, tone === "primary" ? "bg-brand text-white hover:bg-brand-600" : tone === "danger" ? "border border-sale/40 text-sale hover:bg-sale/5" : "border border-line hover:border-ink")}
    >
      {p && <Loader2 className="size-3.5 animate-spin" />}
      {children}
    </button>
  );
}

export function CopyLink({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" onClick={() => { navigator.clipboard?.writeText(text.startsWith("/") ? location.origin + text : text); setDone(true); setTimeout(() => setDone(false), 1500); }} className={cn(btn, "border border-line hover:border-ink")}>
      {done ? <Check className="size-3.5 text-ok" /> : <Copy className="size-3.5" />} {done ? "Copied" : label}
    </button>
  );
}

export function PriceAdd({ productId, price }: { productId: number; price: number }) {
  const [v, setV] = useState(String(price));
  return (
    <div className="flex items-center gap-1.5">
      <Input type="number" min={1} value={v} onChange={(e) => setV(e.target.value)} className="h-9 w-24 px-2 text-[13px]" aria-label="Price members pay (₹)" />
      <ActionButton tone="primary" run={() => addProgramProductAction(productId, Number(v) || price)}>Add</ActionButton>
    </div>
  );
}

export const RemoveProduct = ({ id }: { id: number }) => <ActionButton tone="danger" run={() => removeProgramProductAction(id)}>Remove</ActionButton>;
export const PauseButton = ({ paused }: { paused: boolean }) => <ActionButton run={() => setProgramPausedAction(!paused)} confirm={paused ? undefined : "Pause the programme? Members can still log in, but new joins and orders stop."}>{paused ? "Resume programme" : "Pause programme"}</ActionButton>;

export function OrderButtons({ id, paid, status, cancelled }: { id: number; paid: boolean; status: string; cancelled: boolean }) {
  if (cancelled) return <span className="text-[12.5px] text-muted">Cancelled</span>;
  const next = status === "new" ? "packed" : status === "packed" ? "shipped" : status === "shipped" ? "delivered" : null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {!paid && <ActionButton tone="primary" run={() => markOrderPaidAction(id)}>Payment received</ActionButton>}
      {next && <ActionButton run={() => setOrderStatusAction(id, next)}>Mark {next}</ActionButton>}
      {!paid && <ActionButton tone="danger" confirm="Cancel this order?" run={() => cancelOrderAction(id)}>Cancel</ActionButton>}
    </div>
  );
}

export function WithdrawButtons({ id, status }: { id: number; status: string }) {
  const [ref, setRef] = useState("");
  if (status === "paid" || status === "rejected") return <span className="text-[12.5px] capitalize text-muted">{status}</span>;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {status === "pending" && <ActionButton run={() => settleWithdrawalAction(id, "approved")}>Approve</ActionButton>}
      <Input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="UTR / reference" className="h-9 w-32 px-2 text-[13px]" />
      <ActionButton tone="primary" run={() => settleWithdrawalAction(id, "paid", ref)}>Mark paid</ActionButton>
      <ActionButton tone="danger" confirm="Reject and return the money to the member's wallet?" run={() => settleWithdrawalAction(id, "rejected")}>Reject</ActionButton>
    </div>
  );
}
