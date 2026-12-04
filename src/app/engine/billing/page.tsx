import { CalendarClock, Check, Gift, Receipt, ShieldCheck } from "lucide-react";
import { getEngine } from "@/features/engine/shared/context";
import { PageHeader, ProgressBar } from "@/features/engine/shared/ui";
import { listPlans, planName } from "@/features/engine/billing/queries";
import { FreePlanButton } from "@/features/engine/billing/PlanButton";
import { freeMonthsAvailable, getSalePlan, inFreePeriod, PLAN_GST } from "@/features/engine/billing/plan";
import { planDaysLeft } from "@/features/accounts/entrepreneurs";
import { PayButton } from "@/features/payments/components/PayButton";
import { myPayments } from "@/features/payments/server";
import { CallbackButton, LiveChatButton } from "@/features/support/components/SupportActions";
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

export default async function BillingPage() {
  const { me } = await getEngine();
  const [plans, currentName, payments] = await Promise.all([listPlans(), planName(me.subscription_plan), myPayments("entrepreneur", me.id, 20)]);
  const free = inFreePeriod(me);
  const days = planDaysLeft(me);
  const totalDays = me.subscription_start_date && me.subscription_end_date ? Math.max(1, Math.round((new Date(me.subscription_end_date).getTime() - new Date(me.subscription_start_date).getTime()) / 86_400_000)) : 60;
  const current = plans.find((p) => p.plan_id === me.subscription_plan);
  const sale = await Promise.all(plans.map((p) => getSalePlan(p.plan_id)));
  const freeAvail = await Promise.all(sale.map((s) => (s ? freeMonthsAvailable(me, s) : Promise.resolve(0))));
  const currentSale = current ? sale[plans.indexOf(current)] : null;

  return (
    <>
      <PageHeader eyebrow="Account · Plan" title="Plan & billing" description="Pay securely online (UPI, cards, net banking) with a GST invoice — or let our team collect it on a call." />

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
                <PayButton
                  input={{ purpose: "plan", refId: currentSale.plan_id, amount: currentSale.plan_price, gstPercent: PLAN_GST, description: `${currentSale.plan_name} plan — 1 month` }}
                  label={`Pay ${formatINR(gstTotal(currentSale.plan_price))}`}
                  variant="light"
                  size="sm"
                />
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

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {plans.map((p, i) => {
          const s = sale[i];
          const isCurrent = p.plan_id === me.subscription_plan;
          const freeN = freeAvail[i] ?? 0;
          const total = gstTotal(p.plan_price);
          const payInput = { purpose: "plan" as const, refId: p.plan_id, amount: p.plan_price, gstPercent: PLAN_GST, description: `${p.plan_name} plan — 1 month` };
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
                <span className="font-display text-3xl font-bold tabular-nums">{p.contact_only ? "Let's talk" : formatINR(p.plan_price)}</span>
                {!p.contact_only && <span className="text-[13px] text-muted">/ month + GST</span>}
              </p>
              {!p.contact_only && <p className="text-[12px] text-faint">{formatINR(total)} incl. {PLAN_GST}% GST</p>}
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
                ) : freeN > 0 ? (
                  <>
                    <FreePlanButton planId={p.plan_id} label={`Start ${p.plan_name} — ${freeN} ${freeN === 1 ? "month" : "months"} free`} variant={p.is_featured ? "primary" : "outline"} />
                    <p className="text-center text-[11.5px] text-muted">Then {formatINR(total)}/month incl. GST, paid when the free months end.</p>
                  </>
                ) : (
                  <PayButton input={payInput} label={`Pay ${formatINR(total)} & activate`} variant={p.is_featured ? "primary" : "dark"} className="w-full" />
                )}
              </div>
            </article>
          );
        })}
      </div>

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
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
