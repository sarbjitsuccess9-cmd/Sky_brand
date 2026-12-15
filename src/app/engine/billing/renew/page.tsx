import Link from "next/link";
import { CalendarClock, Check, Gift, Receipt, ShieldCheck } from "lucide-react";
import { getEngine } from "@/features/engine/shared/context";
import { PageHeader } from "@/features/engine/shared/ui";
import { listPlans } from "@/features/engine/billing/queries";
import { CYCLES, cyclePrice, getSalePlan, isCycle, PLAN_GST, type CycleKey } from "@/features/engine/billing/plan";
import { PayButton } from "@/features/payments/components/PayButton";
import { CallbackButton, LiveChatButton } from "@/features/support/components/SupportActions";
import { getPlanState } from "@/features/coupons/expiry";
import { priceBasket } from "@/features/coupons/core";
import { CouponPanel } from "@/features/coupons/components/CouponPanel";
import { Badge } from "@/components/ui/Bits";
import { formatDate, formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata = { title: "Renew your plan" };

const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + n);
  return d;
};
const addMonths = (d: Date, n: number) => {
  const x = new Date(d);
  x.setMonth(x.getMonth() + n);
  return x;
};

// Renewal checkout: pick plan + cycle, apply a coupon, pay (Razorpay, or "we'll call to collect" when no keys are set).
export default async function RenewPage({ searchParams }: { searchParams: Promise<{ plan?: string; cycle?: string; coupon?: string }> }) {
  const sp = await searchParams;
  const { me } = await getEngine();
  const state = await getPlanState(me.id);
  const plans = (await listPlans()).filter((p) => !p.contact_only && p.plan_price > 0);
  const planId = plans.find((p) => p.plan_id === sp.plan)?.plan_id ?? plans.find((p) => p.plan_id === state?.renewPlanId)?.plan_id ?? plans[0]?.plan_id;
  const cycle: CycleKey = isCycle(sp.cycle) ? sp.cycle : "monthly";
  const sale = planId ? await getSalePlan(planId) : null;

  if (!state || !sale || !planId) {
    return (
      <>
        <PageHeader eyebrow="Account · Plan" title="Renew your plan" description="Your plan is arranged with our team, so renewal happens on a call." />
        <div className="flex flex-wrap gap-2">
          <CallbackButton topic="billing" context="plan renewal" label="Call me" variant="solid" className="h-11" />
          <LiveChatButton topic="billing" context="plan renewal" label="Chat with billing" variant="outline" className="h-11" />
        </div>
      </>
    );
  }

  const cp = cyclePrice(sale.plan_price, cycle);
  const ref = `${sale.plan_id}:${cycle}`;
  const basket = await priceBasket({ user: { role: "entrepreneur", id: me.id }, scope: "renewal", ref, base: cp.amount, planId: sale.plan_id, state: me.business_state, gstPercent: PLAN_GST });
  const running = state.daysLeft !== null && state.daysLeft >= 0 && state.phase !== "lapsed" && state.planId === sale.plan_id;
  const startFrom = running && state.endDate ? addDays(state.endDate, 0) : new Date();
  const newEnd = addDays(addMonths(startFrom, cp.months).toISOString().slice(0, 10), basket.extraDays);
  const payPlan = basket.upgradePlan ?? sale.plan_id;
  const ended = state.phase === "grace" || state.phase === "lapsed";

  return (
    <>
      <PageHeader eyebrow="Account · Plan" title="Renew your plan" description="Secure payment with a GST receipt — or let our team collect it on a call." />

      <section className="mb-5 overflow-hidden rounded-3xl bg-night p-5 text-white sm:p-7" data-renew-hero>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="glass">{state.phase === "lapsed" ? "Plan ended" : state.phase === "grace" ? "In grace period" : state.phase === "expiring" ? "Ending soon" : "Active"}</Badge>
        </div>
        <p className="mt-3 font-display text-3xl font-bold capitalize sm:text-4xl">{state.phase === "lapsed" ? state.renewPlanId : state.planName}</p>
        <p className="mt-1 text-[14px] text-white/65">
          {state.endDate ? (ended ? `Ended ${formatDate(state.endDate)}` : `Runs until ${formatDate(state.endDate)}`) : "No end date"}
          {state.phase === "grace" && ` · ${state.graceLeft} grace day${state.graceLeft === 1 ? "" : "s"} left`}
          {state.phase === "lapsed" && state.downgradedTo && ` · now on ${state.downgradedTo[0]!.toUpperCase()}${state.downgradedTo.slice(1)}`}
        </p>
      </section>

      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-4">
          <div className="rounded-3xl border border-line bg-white p-5 sm:p-6">
            <h2 className="font-display text-lg font-bold">1 · Choose your plan</h2>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {plans.map((p) => (
                <Link key={p.plan_id} href={`/engine/billing/renew?plan=${p.plan_id}&cycle=${cycle}`} scroll={false} className={cn("rounded-2xl border p-3.5 transition", p.plan_id === sale.plan_id ? "border-brand bg-brand-50 ring-2 ring-brand/30" : "border-line hover:border-ink/30")}>
                  <p className="flex items-center justify-between font-semibold">{p.plan_name}{p.plan_id === state.renewPlanId && <Badge tone="ok">Yours</Badge>}</p>
                  <p className="text-[12.5px] text-muted">{formatINR(p.plan_price)} / month + GST</p>
                </Link>
              ))}
            </div>
            <h2 className="mt-5 font-display text-lg font-bold">2 · How long?</h2>
            <div role="tablist" aria-label="Billing cycle" className="mt-3 inline-flex max-w-full flex-wrap rounded-full bg-mist p-1">
              {(Object.keys(CYCLES) as CycleKey[]).map((k) => (
                <Link key={k} href={`/engine/billing/renew?plan=${sale.plan_id}&cycle=${k}`} scroll={false} role="tab" aria-selected={cycle === k} className={cn("rounded-full px-4 py-2 text-[13px] font-semibold transition", cycle === k ? "bg-ink text-white" : "text-muted hover:text-ink")}>
                  {CYCLES[k].label}
                  {CYCLES[k].freeMonths > 0 && <span className={cn("ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold", cycle === k ? "bg-glow text-ink" : "bg-ok/10 text-ok")}>{CYCLES[k].blurb}</span>}
                </Link>
              ))}
            </div>
          </div>
          <CouponPanel scope="renewal" refId={ref} prefill={sp.coupon} />
        </div>

        <aside className="space-y-3">
          <div className="rounded-3xl border border-line bg-white p-5 sm:p-6" data-renew-summary>
            <h2 className="font-display text-lg font-bold">Your renewal</h2>
            <dl className="mt-3 space-y-2 text-[13.5px]">
              <Row k={`${sale.plan_name} · ${cp.months === 1 ? "1 month" : `${cp.months} months`}`} v={formatINR(cp.amount)} />
              {basket.lines.map((l) => (
                <Row key={l.code} k={`${l.code} · ${l.text}`} v={l.discount > 0 ? `− ${formatINR(l.discount)}` : l.extraDays ? `+${l.extraDays} days` : "free upgrade"} tone="ok" />
              ))}
              <Row k={`GST ${PLAN_GST}%`} v={formatINR(basket.gst)} />
              <div className="flex items-baseline justify-between border-t border-line pt-3">
                <dt className="font-semibold">You pay</dt>
                <dd className="font-display text-2xl font-bold tabular-nums" data-renew-total>{formatINR(basket.total)}</dd>
              </div>
            </dl>
            <p className="mt-3 flex items-start gap-2 rounded-xl bg-mist p-3 text-[12.5px] text-muted">
              <CalendarClock className="mt-0.5 size-4 shrink-0 text-brand" />
              <span>
                {basket.upgradePlan && <b className="text-ink">You get {payPlan[0]!.toUpperCase() + payPlan.slice(1)} · </b>}
                Active until <b className="text-ink">{formatDate(newEnd)}</b>
                {basket.extraDays > 0 && ` (includes ${basket.extraDays} free days)`}.{running ? " Your remaining days carry over." : ""}
              </span>
            </p>
            <PayButton
              className="mt-4 w-full"
              size="lg"
              variant="primary"
              input={{ purpose: "plan_renewal", refId: ref, amount: cp.amount, gstPercent: PLAN_GST, description: `Renewal — ${sale.plan_name} plan` }}
              label={basket.total <= 0 ? "Renew — it's covered" : `Pay ${formatINR(basket.total)} & renew`}
            />
            <p className="mt-2 text-center text-[11.5px] text-muted">The price is checked again on our server when you pay.</p>
          </div>
          {[
            { icon: ShieldCheck, t: "Secure checkout", b: "UPI, cards and net banking through Razorpay. No keys yet? We record it and our billing team calls you to collect." },
            { icon: Receipt, t: "Receipt for every payment", b: "Open it from Plan & billing → Payments whenever you need it." },
            { icon: Gift, t: "Your data is safe", b: "Nothing is deleted when a plan ends. Renew and everything switches back on." },
          ].map((r) => (
            <div key={r.t} className="flex gap-3 rounded-2xl border border-line bg-white p-3.5">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand"><r.icon className="size-4.5" /></span>
              <div>
                <p className="text-[13.5px] font-semibold">{r.t}</p>
                <p className="text-[12.5px] text-muted">{r.b}</p>
              </div>
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <CallbackButton topic="billing" context="plan renewal" label="Call me instead" variant="outline" className="h-10" />
            <Link href="/engine/billing" className="inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold text-muted hover:bg-mist hover:text-ink"><Check className="size-4" /> All plans</Link>
          </div>
        </aside>
      </div>
    </>
  );
}

function Row({ k, v, tone }: { k: string; v: string; tone?: "ok" }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className={cn("min-w-0 text-muted", tone === "ok" && "text-ok")}>{k}</dt>
      <dd className={cn("shrink-0 font-medium tabular-nums", tone === "ok" && "text-ok")}>{v}</dd>
    </div>
  );
}
