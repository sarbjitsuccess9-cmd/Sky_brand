"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Award, BookOpen, CalendarClock, CheckCircle2, Clock, Loader2, Lock, PhoneCall, PlayCircle, Smartphone } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { PayButton } from "@/features/payments/components/PayButton";
import { discountPercent, formatINR } from "@/lib/format";
import { enrollAction, prepareCheckoutAction, type EnrollState } from "../actions";
import type { AccessState } from "../enroll";
import { formatMinutes } from "./CourseCard";

type Props = {
  slug: string;
  title: string;
  kind: "course" | "degree";
  price: number;
  compare: number | null;
  lessons: number;
  minutes: number;
  validityDays: number | null;
  certificate: boolean;
  state: AccessState;
  badgeLabel: string;
  progress: number; // 0–100
  completed: boolean;
};

/** Price / access box on a course page. Handles: sign in · free start · included (auto) · buy (PayButton) · members-only · enrolled. */
export function EnrollBox({ slug, title, kind, price, compare, lessons, minutes, validityDays, certificate, state, badgeLabel, progress, completed }: Props) {
  const [res, action, pending] = useActionState<EnrollState, FormData>(enrollAction, undefined);
  const [buy, setBuy] = useState<{ id: number; amount: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const router = useRouter();
  const off = compare ? discountPercent(price, compare) : 0;
  const unit = kind === "degree" ? "courses" : "lessons";

  const prepare = async () => {
    setBusy(true);
    setErr(null);
    const r = await prepareCheckoutAction(slug);
    setBusy(false);
    if (r.ok) setBuy({ id: r.enrollmentId, amount: r.amount });
    else setErr(r.error);
  };

  return (
    <div className="rounded-3xl border border-line bg-white p-5 shadow-lift" data-testid="enroll-box">
      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
        <span className="font-display text-[32px] font-extrabold leading-none tracking-tight tabular-nums text-ink">{price > 0 ? formatINR(price) : badgeLabel}</span>
        {price > 0 && compare && <span className="text-[15px] text-faint line-through tabular-nums">{formatINR(compare)}</span>}
        {price > 0 && off > 0 && <span className="rounded-full bg-ok/10 px-2 py-0.5 text-[12px] font-bold text-ok">{off}% off</span>}
      </div>
      {badgeLabel !== "Free" && price > 0 && !badgeLabel.startsWith("₹") && <p className="mt-1 text-[13px] font-semibold text-brand">{badgeLabel} — or buy it on its own</p>}
      <p className="mt-1 text-[13px] text-muted">{validityDays ? `${validityDays} days of access` : "Lifetime access"}</p>

      <div className="mt-5">
        {state.kind === "enrolled" && (
          <>
            <div className="mb-1.5 flex justify-between text-[12px] font-semibold">
              <span>{completed ? "Completed" : "Your progress"}</span>
              <span className="tabular-nums text-brand">{progress}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-mist">
              <div className="h-full rounded-full bg-gradient-to-r from-brand to-glow transition-all duration-700" style={{ width: `${progress}%` }} />
            </div>
            <ButtonLink href={`/learn/${slug}/play`} className="mt-4 w-full" size="lg" arrow data-testid="continue">
              {completed ? "Watch again" : progress > 0 ? "Continue learning" : "Start the first lesson"}
            </ButtonLink>
          </>
        )}

        {state.kind === "pending" && (
          <div className="rounded-2xl bg-brand-50 p-4 ring-1 ring-brand/15">
            <p className="flex items-center gap-2 font-semibold"><PhoneCall className="size-4 text-brand" /> Payment pending</p>
            <p className="mt-1 text-[13px] leading-relaxed text-muted">Our team will call you to complete enrolment — usually within one working day. You can watch the free preview lessons meanwhile.</p>
            <ButtonLink href="/learn/my" variant="outline" size="sm" className="mt-3">See my courses</ButtonLink>
          </div>
        )}

        {state.kind === "guest" && (
          <ButtonLink href={`/login?next=${encodeURIComponent(`/learn/${slug}`)}`} className="w-full" size="lg" arrow>
            {price > 0 ? `Sign in to buy` : "Sign in to start"}
          </ButtonLink>
        )}

        {state.kind === "enrol" && (
          <form action={action}>
            <input type="hidden" name="slug" value={slug} />
            <Button type="submit" size="lg" className="w-full" disabled={pending} arrow={!pending} data-testid="start-free">
              {pending ? <><Loader2 className="size-4 animate-spin" /> One moment…</> : "Start learning — free"}
            </Button>
            {res?.error && <p className="mt-2 rounded-xl bg-sale/10 px-3 py-2 text-[13px] text-sale">{res.error}</p>}
          </form>
        )}

        {state.kind === "buy" &&
          (buy ? (
            <div className="space-y-2">
              <PayButton
                input={{ purpose: "course", refId: String(buy.id), amount: buy.amount, gstPercent: 0, description: `Sky Academy — ${title}` }}
                label={`Pay ${formatINR(buy.amount)} & start`}
                size="lg"
                className="w-full"
                onDone={(r) => r === "paid" && router.push(`/learn/${slug}/play`)}
              />
              <p className="text-center text-[12px] text-faint">Secure payment · no hidden charges</p>
            </div>
          ) : (
            <>
              <Button type="button" size="lg" className="w-full" onClick={prepare} disabled={busy} arrow={!busy} data-testid="buy">
                {busy ? <><Loader2 className="size-4 animate-spin" /> One moment…</> : `Buy & get started — ${formatINR(price)}`}
              </Button>
              {err && <p className="mt-2 rounded-xl bg-sale/10 px-3 py-2 text-[13px] text-sale">{err}</p>}
            </>
          ))}

        {state.kind === "locked" && (
          <div className="rounded-2xl bg-mist p-4">
            <p className="flex items-center gap-2 font-semibold"><Lock className="size-4 text-brand" /> {state.message}</p>
            <ButtonLink href={state.href} size="sm" className="mt-3" arrow>{state.cta}</ButtonLink>
          </div>
        )}
      </div>

      <ul className="mt-5 space-y-2 border-t border-line pt-4 text-[13px] text-muted">
        <li className="flex items-center gap-2.5"><BookOpen className="size-4 text-brand" /> {lessons} {unit}</li>
        {minutes > 0 && <li className="flex items-center gap-2.5"><Clock className="size-4 text-brand" /> {formatMinutes(minutes)} of step-by-step lessons</li>}
        <li className="flex items-center gap-2.5"><PlayCircle className="size-4 text-brand" /> Free preview before you pay</li>
        <li className="flex items-center gap-2.5"><Smartphone className="size-4 text-brand" /> Works on your phone, resumes where you stopped</li>
        {validityDays && <li className="flex items-center gap-2.5"><CalendarClock className="size-4 text-brand" /> Valid for {validityDays} days</li>}
        {certificate && <li className="flex items-center gap-2.5"><Award className="size-4 text-brand" /> Verified certificate on completion</li>}
        <li className="flex items-center gap-2.5"><CheckCircle2 className="size-4 text-brand" /> Apply every lesson in your Business Engine</li>
      </ul>
      <Link href="/support" className="mt-3 block text-center text-[12px] font-semibold text-brand hover:underline">Questions before you enrol? Talk to us</Link>
    </div>
  );
}
