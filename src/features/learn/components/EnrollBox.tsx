"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BookOpen, CheckCircle2, Clock, Infinity as InfinityIcon, Loader2, PhoneCall, PlayCircle, Smartphone } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Input } from "@/components/ui/Form";
import { useToast } from "@/components/ui/Toast";
import { discountPercent, formatINR } from "@/lib/format";
import { enrollAction, verifyCoursePaymentAction, type EnrollState } from "../actions";
import type { EnrollmentStatus } from "../queries";
import { formatMinutes } from "./CourseCard";

type Props = {
  slug: string;
  title: string;
  price: number;
  compare: number | null;
  lessons: number;
  minutes: number;
  signedIn: boolean;
  razorpay: boolean;
  status: EnrollmentStatus | null;
  progress: number; // 0–100
};

/** Sticky price box on /learn/[slug]: enrol free, pay with Razorpay, or request a call-back. */
export function EnrollBox({ slug, title, price, compare, lessons, minutes, signedIn, razorpay, status, progress }: Props) {
  const [state, action, pending] = useActionState<EnrollState, FormData>(enrollAction, undefined);
  const [paying, setPaying] = useState(false);
  const router = useRouter();
  const { toast } = useToast();
  const off = compare ? discountPercent(price, compare) : 0;
  const active = status === "enrolled" || status === "completed";
  const requested = state?.pending || (status === "pending_payment" && !razorpay);

  useEffect(() => {
    const rp = state?.razorpay;
    if (!rp) return;
    const open = () => {
      if (!window.Razorpay) return;
      setPaying(true);
      new window.Razorpay({
        key: rp.key,
        order_id: rp.orderId,
        amount: rp.amount,
        currency: "INR",
        name: "Sky Academy",
        description: rp.title,
        prefill: { name: rp.name, email: rp.email },
        theme: { color: "#1463ff" },
        handler: async (resp: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
          const v = await verifyCoursePaymentAction({ slug: rp.slug, orderId: resp.razorpay_order_id, paymentId: resp.razorpay_payment_id, signature: resp.razorpay_signature });
          if (v.ok) {
            toast({ kind: "success", title: "You're in!", body: "Your course is unlocked. Enjoy the first lesson." });
            router.push(`/learn/${rp.slug}/play`);
          } else {
            setPaying(false);
            toast({ kind: "error", title: "Payment not verified", body: v.error });
          }
        },
        modal: { ondismiss: () => setPaying(false) },
      }).open();
    };
    if (window.Razorpay) open();
    else {
      const s = document.createElement("script");
      s.src = "https://checkout.razorpay.com/v1/checkout.js";
      s.onload = open;
      document.body.appendChild(s);
    }
  }, [state?.razorpay, router, toast]);

  return (
    <div className="rounded-3xl border border-line bg-white p-5 shadow-lift">
      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
        <span className="font-display text-[34px] font-extrabold leading-none tracking-tight tabular-nums text-ink">{price > 0 ? formatINR(price) : "Free"}</span>
        {compare && <span className="text-[15px] text-faint line-through tabular-nums">{formatINR(compare)}</span>}
        {off > 0 && <span className="rounded-full bg-ok/10 px-2 py-0.5 text-[12px] font-bold text-ok">{off}% off</span>}
      </div>
      <p className="mt-1 text-[13px] text-muted">{price > 0 ? "One payment · yours for life" : "No card, no catch — just sign in and start."}</p>

      {active ? (
        <div className="mt-5">
          <div className="mb-1.5 flex justify-between text-[12px] font-semibold">
            <span className="text-ink">{status === "completed" ? "Completed" : "Your progress"}</span>
            <span className="tabular-nums text-brand">{progress}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-mist">
            <div className="h-full rounded-full bg-gradient-to-r from-brand to-glow transition-all duration-700" style={{ width: `${progress}%` }} />
          </div>
          <ButtonLink href={`/learn/${slug}/play`} className="mt-4 w-full" size="lg" arrow>
            {status === "completed" ? "Watch again" : progress > 0 ? "Continue learning" : "Start the first lesson"}
          </ButtonLink>
        </div>
      ) : requested ? (
        <div className="mt-5 rounded-2xl bg-brand-50 p-4 ring-1 ring-brand/15">
          <p className="flex items-center gap-2 font-semibold text-ink">
            <PhoneCall className="size-4 text-brand" /> Request received
          </p>
          <p className="mt-1 text-[13px] leading-relaxed text-muted">Our team will call you to complete enrolment — usually within one working day. You can watch the free preview lessons meanwhile.</p>
          <ButtonLink href="/learn/my" variant="outline" size="sm" className="mt-3">
            See my courses
          </ButtonLink>
        </div>
      ) : (
        <form action={action} className="mt-5 space-y-3">
          <input type="hidden" name="slug" value={slug} />
          {price > 0 && !razorpay && signedIn && (
            <div>
              <label htmlFor="enrol-phone" className="mb-1.5 block text-[13px] font-medium text-ink">
                Your mobile — we&apos;ll call to complete payment
              </label>
              <Input id="enrol-phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="98xxxxxxxx" required aria-invalid={Boolean(state?.fieldErrors?.phone)} />
              {state?.fieldErrors?.phone && <p className="mt-1 text-[12px] text-sale">{state.fieldErrors.phone}</p>}
            </div>
          )}
          {state?.error && <p className="rounded-xl bg-sale/10 px-3 py-2 text-[13px] text-sale">{state.error}</p>}
          <Button type="submit" size="lg" className="w-full" disabled={pending || paying} arrow={!pending && !paying}>
            {pending || paying ? (
              <>
                <Loader2 className="size-4 animate-spin" /> {paying ? "Opening payment…" : "One moment…"}
              </>
            ) : price <= 0 ? (
              "Start learning — free"
            ) : razorpay ? (
              `Enrol for ${formatINR(price)}`
            ) : signedIn ? (
              "Request a call to enrol"
            ) : (
              `Enrol for ${formatINR(price)}`
            )}
          </Button>
          {!signedIn && <p className="text-center text-[12px] text-faint">You&apos;ll sign in or create a free account first.</p>}
        </form>
      )}

      <ul className="mt-5 space-y-2 border-t border-line pt-4 text-[13px] text-muted">
        <li className="flex items-center gap-2.5">
          <BookOpen className="size-4 text-brand" /> {lessons} bite-sized lessons
        </li>
        <li className="flex items-center gap-2.5">
          <Clock className="size-4 text-brand" /> {formatMinutes(minutes)} in total — learn at your pace
        </li>
        <li className="flex items-center gap-2.5">
          <PlayCircle className="size-4 text-brand" /> Free preview before you pay
        </li>
        <li className="flex items-center gap-2.5">
          <Smartphone className="size-4 text-brand" /> Works on your phone, saves your progress
        </li>
        <li className="flex items-center gap-2.5">
          <InfinityIcon className="size-4 text-brand" /> Lifetime access
        </li>
        <li className="flex items-center gap-2.5">
          <CheckCircle2 className="size-4 text-brand" /> Apply every lesson inside your Business Engine
        </li>
      </ul>
      <p className="sr-only">{title}</p>
    </div>
  );
}
