"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Loader2, PhoneCall } from "lucide-react";
import { Sheet } from "@/components/ui/Interactive";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/lib/utils";
import { requestUrgentCallAction } from "../actions";

// "URGENT call" for customers. They say why, we log it, then show the number once (or book a Sky call-back).
// Everyone else uses the chat button. Drop anywhere a business is shown to shoppers.
type Props = { targetRole: "entrepreneur" | "vendor" | "retailer" | "network" | "franchise"; targetId: number; businessName?: string; context?: string; className?: string; label?: string };

export function UrgentCallButton({ targetRole, targetId, businessName, context, className, label = "Urgent? Call" }: Props) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [mode, setMode] = useState<"reveal" | "callback">("reveal");
  const [phone, setPhone] = useState("");
  const [shown, setShown] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [needLogin, setNeedLogin] = useState(false);
  const [pending, start] = useTransition();
  const { toast } = useToast();
  const field = "w-full rounded-xl border border-line bg-white px-3 py-2 text-[14px] outline-none focus:border-brand";

  const submit = () =>
    start(async () => {
      setError(null);
      const r = await requestUrgentCallAction({ targetRole, targetId, reason, mode, phone: phone || undefined, context });
      if (r.ok) {
        if (r.phone) setShown(r.phone);
        else {
          toast({ kind: "success", title: r.message ?? "Done" });
          setOpen(false);
        }
      } else {
        setNeedLogin(!!r.needLogin);
        setError(r.error ?? "Couldn't do that.");
      }
    });

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={cn("inline-flex h-11 items-center justify-center gap-2 rounded-full border border-sale/40 bg-white px-5 text-[14px] font-semibold text-sale transition active:scale-95", className)}>
        <PhoneCall className="size-4" /> {label}
      </button>
      <Sheet open={open} onClose={() => { setOpen(false); setShown(null); }} title="Urgent call" side="bottom">
        <div className="space-y-4 p-5 pb-8">
          {shown ? (
            <div className="rounded-2xl bg-mist p-5 text-center">
              <p className="text-[13px] text-muted">{businessName ?? "The business"} — shown once</p>
              <a href={`tel:${shown.replace(/\s/g, "")}`} className="mt-1 block font-display text-3xl font-extrabold text-brand">{shown}</a>
              <p className="mt-2 text-[12.5px] text-muted">This request was recorded. Please call only about the urgent matter; everything else is faster on chat.</p>
            </div>
          ) : (
            <>
              <p className="text-[14px] text-muted">Phone numbers are private on Sky. For something truly urgent{businessName ? ` with ${businessName}` : ""}, tell us what&apos;s happening — it&apos;s recorded, and you get 3 a day.</p>
              <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={300} placeholder="e.g. My order arrives tomorrow and the address needs changing" className={field} aria-label="Why is it urgent?" />
              <div className="flex gap-2" role="radiogroup">
                {([["reveal", "Show me the number"], ["callback", "Call me back"]] as const).map(([k, l]) => (
                  <button key={k} type="button" role="radio" aria-checked={mode === k} onClick={() => setMode(k)} className={cn("h-10 flex-1 rounded-full border text-[13px] font-semibold", mode === k ? "border-ink bg-ink text-white" : "border-line")}>{l}</button>
                ))}
              </div>
              {mode === "callback" && <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="Your phone (optional if saved on your account)" className={field} aria-label="Your phone" />}
              {error && <p className="text-[13px] text-sale">{error} {needLogin && <Link href="/login" className="font-semibold underline">Sign in</Link>}</p>}
              <button type="button" disabled={pending || reason.trim().length < 12} onClick={submit} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-brand text-[14px] font-semibold text-white disabled:opacity-50">
                {pending && <Loader2 className="size-4 animate-spin" />} Continue
              </button>
            </>
          )}
        </div>
      </Sheet>
    </>
  );
}
