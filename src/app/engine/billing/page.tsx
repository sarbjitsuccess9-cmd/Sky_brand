import Link from "next/link";
import { CalendarClock, Check, Gift, Lock, Receipt, ShieldCheck } from "lucide-react";
import { getEngine } from "@/features/engine/shared/context";
import { PageHeader, ProgressBar } from "@/features/engine/shared/ui";
import { listPlans, planName } from "@/features/engine/billing/queries";
import { FreePlanButton } from "@/features/engine/billing/PlanButton";
import { CYCLES, cyclePrice, freeMonthsAvailable, getSalePlan, inFreePeriod, isCycle, PLAN_GST, type CycleKey } from "@/features/engine/billing/plan";
import { planAtLeast, PLAN_LABEL, type PlanTier } from "@/features/home/planRank";
import { planDaysLeft } from "@/features/accounts/entrepreneurs";
import { PayButton } from "@/features/payments/components/PayButton";
import { myPayments } from "@/features/payments/server";
import { CallbackButton, LiveChatButton } from "@/features/support/components/SupportActions";
import { priceBasket } from "@/features/coupons/core";
import { CouponPanel } from "@/features/coupons/components/CouponPanel";
import { Badge } from "@/components/ui/Bits";
import { formatDate, formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata = { title: "Plan & billing" };

const gstTotal = (price: number) => Math.round(price * (1 + PLAN_GST / 100) * 100) / 100;
const STATUS: Record<string, { label: string; tone: "ok" | "warn" | "muted" | "sale" }> = {
  paid: { label: "Paid", tone: "ok" },
  offline_pending: { label: "We'll call to collect", tone: "warn" },
  created: { label: "Not completed", tone: "muted" },
  failed: { label: "Failed", tone: "sale" },
  refunded: { label: "Refunded", tone: "muted" },
};

// What each plan unlocks (matches sky_plan_details.matrix; change both together).
const UNLOCKS: { label: string; min: PlanTier; note: string }[] = [
  { label: "Lead generator", min: "summit", note: "Free for your first month on any plan; then Summit or above (or buy leads by impressions)." },
  { label: "NICI engine (network builder)", min: "summit", note: "Build and grow your own network." },
  { label: "Supply-chain pipeline builder", min: "ascend", note: "Custom supplier-to-customer chains and automation." },
  { label: "Android + iOS apps", min: "titan", note: "Store-ready apps for your brand (web app on lower plans)." },
  { label: "4 documents filed for you", min: "summit", note: "Titan files 5, Empire 6 or more." },
];

const addMonths = (from: Date, n: number) => {
  const d = new Date(from);
  d.setMonth(d.getMonth() + n);
  return d.toISOString().slice(0, 10);
};

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ cycle?: string; coupon?: string; welcome?: string }> }) {
  const sp = await searchParams;
  const cycle: CycleKey = isCycle(sp.cycle) ? sp.cycle : "monthly";
  const { me } = await getEngine();
  const [plans, currentName, payments] = await Promise.all([listPlans(), planName(me.subscription_plan), myPayments("entrepreneur", me.id, 20)]);
  const free = inFreePeriod(me);
  const days = planDaysLeft(me);
  const totalDays = me.subscription_start_date && me.subscription_end_date ? Math.max(1, Math.round((new Date(me.subscription_end_date).getTime() - new Date(me.subscription_start_date).getTime()) / 86_400_000)) : 60;
  const current = plans.find((p) => p.plan_id === me.subscription_plan);
  const sale = await Promise.all(plans.map((p) => getSalePlan(p.plan_id)));
  const freeAvail = await Promise.all(sale.map((s) => (s ? freeMonthsAvailable(me, s) : Promise.resolve(0))));
  const currentSale = current ? sale[plans.indexOf(current)] : null;
  // PX: coupons the member applied (or auto campaigns) priced server-side for every plan card.
  const baskets = await Promise.all(
    plans.map((p) => priceBasket({ user: { role: "entrepreneur", id: me.id }, scope: "plan_purchase", ref: `${p.plan_id}:${cycle}`, base: cyclePrice(p.plan_price, cycle).amount, planId: p.plan_id, state: me.business_state, gstPercent: PLAN_GST })),
  );

  return (
    <>
      <PageHeader eyebrow="Account · Plan" title="Plan & billing" description="Pay securely online (UPI, cards, net banking) with a GST invoice — or let our team collect it on a call." />
      {sp.welcome && <p role="status" className="mb-4 rounded-2xl border border-ok/30 bg-ok/10 px-4 py-3 text-[14px] font-semibold text-ok" data-welcome>{sp.welcome.slice(0, 200)}</p>}

      <section className="mb-6 grid gap-5 lg:grid-cols-[1.3fr_1fr]">
        <div className="relative overflow-hidden rounded-3xl bg-night p-6 text-white sm:p-8">
          <div className="absolute -right-20 -top-20 size-72 rounded-full bg-brand/40 blur-[90px]" />
          <div className="relative">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="glass">{free ? "Free months" : "Active plan"}</Badge>
              {days !== null && days < 0 && <Badge tone="sale">Ended</Badge>}
            </div>
            <p className="mt-3 font-display text-4xl font-bold capitalize">{current?.plan_name ?? currentName ?? me.subscription_plan}</p>
            <p className="mt-1 text-[14px] text-white/65">
              {formatDate(me.subscription_start_date)} → {formatDate(me.subscription_end_date)}
              {days !== null && (days >= 0 ? ` · ${days} days left` : ` · ended ${-days} days ago`)}
            </p>
            {days !== null && (
              <div className="mt-5 max-w-md">
                <ProgressBar value={Math.max(0, 100 - (Math.max(0, days) / totalDays) * 100)} className="bg-white/10" />
                <p className="mt-2 text-[12px] text-white/50">{free ? "Free months used" : "Billing period used"}</p>
              </div>
            )}
            {currentSale && !currentSale.contact_only && (
              <div className="mt-5 flex flex-wrap items-center gap-3 rounded-2xl bg-white/10 p-4 backdrop-blur">
                <CalendarClock className="size-5 text-glow" />
                <p className="min-w-0 flex-1 text-[13.5px] text-white/85">
                  {free ? "First payment" : "Next payment"} of <b className="text-white">{formatINR(gstTotal(currentSale.plan_price))}</b> (incl. {PLAN_GST}% GST) due on{" "}
                  <b className="text-white">{formatDate(me.subscription_end_date)}</b>. Pay early — your days carry over.
                </p>
                <Link href={`/engine/billing/renew?plan=${currentSale.plan_id}`} className="inline-flex h-10 items-center rounded-full bg-white px-5 text-[13px] font-semibold text-ink transition hover:bg-glow active:scale-[0.97]">
                  {days !== null && days < 0 ? "Renew now" : `Renew · ${formatINR(gstTotal(currentSale.plan_price))}`}
                </Link>
              </div>
            )}
          </div>
        </div>
        <div className="space-y-3">
          {[
            { icon: Gift, title: "Free months, once per plan", body: "Ignite comes with 2 months free and Ascend with your first month free. Start now, pay when they end." },
            { icon: ShieldCheck, title: "Secure payment, GST invoice", body: "Razorpay checkout — UPI, cards and net banking. Nothing disappears if a payment is late; we remind you first." },
            { icon: Receipt, title: "Prefer a call?", body: "Our billing team can collect by UPI or bank transfer and activate your plan while you're on the line." },
          ].map((r) => (
            <div key={r.title} className="flex gap-3 rounded-2xl border border-line bg-white p-4">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand"><r.icon className="size-5" /></span>
              <div>
                <p className="text-[14px] font-semibold">{r.title}</p>
                <p className="text-[12.5px] text-muted">{r.body}</p>
              </div>
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <LiveChatButton topic="billing" context="my plan" label="Chat with billing" variant="outline" className="h-10" />
            <CallbackButton topic="billing" context="my plan" label="Call me" variant="ghost" className="h-10" />
          </div>
        </div>
      </section>

      <div className="mb-5 max-w-xl"><CouponPanel scope="plan_purchase" refId="*" prefill={sp.coupon} /></div>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div role="tablist" aria-label="Billing cycle" className="inline-flex rounded-full bg-white p-1 ring-1 ring-line">
          {(Object.keys(CYCLES) as CycleKey[]).map((k) => (
            <Link key={k} href={k === "monthly" ? "/engine/billing" : `/engine/billing?cycle=${k}`} scroll={false} role="tab" aria-selected={cycle === k} className={cn("rounded-full px-4 py-2 text-[13px] font-semibold transition", cycle === k ? "bg-ink text-white" : "text-muted hover:text-ink")}>
              {CYCLES[k].label}
              {CYCLES[k].freeMonths > 0 && <span className={cn("ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold", cycle === k ? "bg-glow text-ink" : "bg-ok/10 text-ok")}>{CYCLES[k].blurb}</span>}
            </Link>
          ))}
        </div>
        <p className="text-[12.5px] text-muted">Prices below are for the {CYCLES[cycle].label.toLowerCase()} cycle, GST included at checkout.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {plans.map((p, i) => {
          const s = sale[i];
          const isCurrent = p.plan_id === me.subscription_plan;
          const freeN = freeAvail[i] ?? 0;
          const cp = cyclePrice(p.plan_price, cycle);
          const bk = baskets[i]!;
          const total = bk.lines.length ? bk.total : cp.total;
          const sameActive = isCurrent && !free && days !== null && days >= 0;
          const renews = addMonths(sameActive && me.subscription_end_date ? new Date(`${me.subscription_end_date}T00:00:00`) : new Date(), cp.months);
          const payInput = { purpose: "subscription_cycle" as const, refId: `${p.plan_id}:${cycle}`, amount: cp.amount, gstPercent: PLAN_GST, description: `${p.plan_name} plan — ${cp.months === 1 ? "1 month" : `${cp.months} months`}` };
          return (
            <article
              key={p.plan_id}
              className={cn(
                "relative flex flex-col rounded-3xl border p-6 transition hover:-translate-y-1 hover:shadow-lift",
                p.is_featured ? "border-brand bg-gradient-to-b from-brand-50 to-white shadow-glow" : "border-line bg-white",
                isCurrent && "ring-2 ring-ok/50",
              )}
            >
              {(isCurrent || p.free_months > 0 || p.badge) && (
                <Badge tone={isCurrent ? "ok" : p.is_featured ? "dark" : "brand"} className="absolute -top-2.5 left-6">
                  {isCurrent ? "Your plan" : p.free_months > 0 ? `${p.free_months} ${p.free_months === 1 ? "month" : "months"} free` : p.badge}
                </Badge>
              )}
              <p className="font-display text-xl font-bold">{p.plan_name}</p>
              <p className="mt-1 text-[13px] text-muted">{p.tagline}</p>
              <p className="mt-3 flex items-baseline gap-1">
                <span className="font-display text-3xl font-bold tabular-nums">{p.contact_only ? "Let's talk" : formatINR(cp.perMonth)}</span>
                {!p.contact_only && <span className="text-[13px] text-muted">/ month + GST</span>}
              </p>
              {!p.contact_only && (
                <div className="mt-1 space-y-0.5 text-[12px] text-faint">
                  {cp.months > 1 && (
                    <p>
                      <b className="text-ink">{formatINR(cp.amount)}</b> for {cp.months} months{cp.saves > 0 && <span className="font-semibold text-ok"> · you save {formatINR(cp.saves)}</span>}
                    </p>
                  )}
                  {bk.lines.length > 0 && (
                    <p className="font-semibold text-ok" data-plan-coupon>
                      {bk.lines.map((l) => l.code).join(" + ")}: {bk.discount > 0 ? `− ${formatINR(bk.discount)}` : ""}{bk.extraDays ? ` +${bk.extraDays} free days` : ""}{bk.upgradePlan ? ` free ${bk.upgradePlan} upgrade` : ""}
                    </p>
                  )}
                  <p>{formatINR(total)} incl. {PLAN_GST}% GST (GST {formatINR(bk.lines.length ? bk.gst : cp.gst)})</p>
                  <p>{freeN > 0 && cycle === "monthly" ? "After your free months" : sameActive ? "Renews" : "Active until"} {formatDate(renews)}</p>
                </div>
              )}
              <ul className="mt-4 flex-1 space-y-2 text-[13px]">
                {p.features.map((f) => (
                  <li key={f} className="flex items-start gap-2"><Check className="mt-0.5 size-4 shrink-0 text-ok" /> {f}</li>
                ))}
              </ul>
              <div className="mt-5 space-y-2">
                {p.contact_only || !s ? (
                  <CallbackButton topic={`plan:${p.plan_id}`} context={`the ${p.plan_name} plan`} label="Give me a call" variant="solid" className="w-full" />
                ) : isCurrent ? (
                  <p className="rounded-full bg-mist py-2.5 text-center text-[13px] font-semibold text-muted">
                    {free ? `Free until ${formatDate(me.subscription_end_date)}` : "Your current plan"}
                  </p>
                ) : freeN > 0 && cycle === "monthly" ? (
                  <>
                    <FreePlanButton planId={p.plan_id} label={`Start ${p.plan_name} — ${freeN} ${freeN === 1 ? "month" : "months"} free`} variant={p.is_featured ? "primary" : "outline"} />
                    <p className="text-center text-[11.5px] text-muted">Then {formatINR(total)}/month incl. GST, paid when the free months end.</p>
                  </>
                ) : (
                  <PayButton input={payInput} label={`Pay ${formatINR(total)} & ${sameActive ? "renew" : "activate"}`} variant={p.is_featured ? "primary" : "dark"} className="w-full" />
                )}
              </div>
            </article>
          );
        })}
      </div>

      <section className="mt-8 rounded-3xl border border-line bg-white p-5 sm:p-6">
        <h2 className="font-display text-lg font-bold">What your plan unlocks</h2>
        <ul className="mt-3 grid gap-2 md:grid-cols-2">
          {UNLOCKS.map((u) => {
            const on = planAtLeast(me.subscription_plan, u.min);
            return (
              <li key={u.label} className={cn("flex items-start gap-3 rounded-2xl p-3 text-[13.5px]", on ? "bg-ok/5" : "bg-mist")}>
                <span className={cn("mt-0.5 grid size-6 shrink-0 place-items-center rounded-full", on ? "bg-ok text-white" : "bg-white text-faint ring-1 ring-line")}>{on ? <Check className="size-3.5" /> : <Lock className="size-3" />}</span>
                <span>
                  <b>{u.label}</b> <span className="text-muted">· {on ? "included in your plan" : `from ${PLAN_LABEL[u.min]}`}</span>
                  <span className="block text-[12.5px] text-muted">{u.note}</span>
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      {payments.length > 0 && (
        <section className="mt-8 rounded-3xl border border-line bg-white p-5 sm:p-6">
          <h2 className="font-display text-lg font-bold">Payments</h2>
          <ul className="mt-3 divide-y divide-line">
            {payments.map((pay) => (
              <li key={pay.id} className="flex flex-wrap items-center gap-3 py-3 text-[13.5px]">
                <span className="min-w-0 flex-1">
                  <span className="font-medium">{pay.description}</span>
                  <span className="block text-[12px] text-muted">#{pay.id} · {formatDate(pay.paid_at ?? pay.created_at)}</span>
                </span>
                <span className="font-semibold tabular-nums">{formatINR(pay.total)}</span>
                <Badge tone={STATUS[pay.status]?.tone ?? "muted"}>{STATUS[pay.status]?.label ?? pay.status}</Badge>
                {pay.status === "paid" && ["subscription_cycle", "plan", "plan_renewal"].includes(pay.purpose) && (
                  <Link href={`/engine/billing/receipt/${pay.id}`} className="text-[12.5px] font-semibold text-brand hover:underline">Receipt</Link>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
