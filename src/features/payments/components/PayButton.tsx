"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, ShieldCheck } from "lucide-react";
import { buttonClass } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/lib/utils";
import { createPaymentAction, paymentModeAction, verifyPaymentAction } from "../actions";
import type { PayInput } from "../types";

// <PayButton input={{ purpose: "plan", refId: "ignite", amount: 2999, gstPercent: 18, description: "Ignite — 1 month" }} label="Pay & activate" />
// Razorpay when keys are set; otherwise records an offline payment and the team calls to collect.
type Props = {
  input: PayInput;
  label: string;
  className?: string;
  variant?: "primary" | "dark" | "light" | "outline" | "ghost" | "glass";
  size?: "sm" | "md" | "lg";
  onDone?: (result: "paid" | "offline") => void;
  disabled?: boolean;
};

function loadCheckout(): Promise<boolean> {
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });
}

// One lookup per page load, shared by every PayButton (so many buttons don't each hit the server).
let modeProbe: Promise<{ online: boolean; test: boolean }> | null = null;
const probeMode = () => (modeProbe ??= paymentModeAction().catch(() => ({ online: false, test: false })));

export function PayButton({ input, label, className, variant = "primary", size = "md", onDone, disabled }: Props) {
  const [busy, setBusy] = useState(false);
  const [test, setTest] = useState(false);
  useEffect(() => {
    let alive = true;
    probeMode().then((m) => alive && setTest(m.test));
    return () => {
      alive = false;
    };
  }, []);
  const router = useRouter();
  const { toast } = useToast();

  const pay = async () => {
    setBusy(true);
    try {
      const start = await createPaymentAction(input);
      if (!start.ok) {
        toast({ kind: "error", title: "Payment couldn't start", body: start.error });
        return setBusy(false);
      }
      if (start.mode === "offline" && start.paid) {
        toast({ kind: "success", title: "All done — covered by your coupon", body: start.message });
        onDone?.("paid");
        router.refresh();
        return setBusy(false);
      }
      if (start.mode === "offline") {
        toast({ kind: "info", title: "We'll call you to complete payment", body: start.message });
        onDone?.("offline");
        router.refresh();
        return setBusy(false);
      }
      if (!(await loadCheckout()) || !window.Razorpay) {
        toast({ kind: "error", title: "Couldn't open the payment window", body: "Check your connection and try again." });
        return setBusy(false);
      }
      new window.Razorpay({
        key: start.keyId,
        order_id: start.orderId,
        amount: start.amountPaise,
        currency: "INR",
        name: start.name,
        description: start.description,
        prefill: start.prefill,
        theme: { color: "#1463ff" },
        handler: async (r: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
          const v = await verifyPaymentAction({ paymentId: start.paymentId, orderId: r.razorpay_order_id, razorpayPaymentId: r.razorpay_payment_id, signature: r.razorpay_signature });
          setBusy(false);
          if (v.ok) {
            toast({ kind: "success", title: "Payment received — thank you!", body: start.description });
            onDone?.("paid");
            router.refresh();
          } else toast({ kind: "error", title: "Payment not verified", body: v.error });
        },
        modal: { ondismiss: () => setBusy(false) },
      }).open();
    } catch {
      toast({ kind: "error", title: "Something went wrong", body: "Please try again." });
      setBusy(false);
    }
  };

  return (
    <button type="button" onClick={pay} disabled={busy || disabled} className={cn(buttonClass({ variant, size }), "gap-2 disabled:opacity-60", className)}>
      {busy ? <Loader2 className="size-4 animate-spin" /> : <ShieldCheck className="size-4" />}
      {label}
      {test && <span className="rounded-full bg-warn/20 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-warn" title="Razorpay test keys — no real money moves">Test mode</span>}
    </button>
  );
}
