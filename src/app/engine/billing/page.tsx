import { Check, Gift, PhoneCall, ShieldCheck } from "lucide-react";
import { getEngine } from "@/features/engine/shared/context";
import { PageHeader, ProgressBar } from "@/features/engine/shared/ui";
import { listPlans, planName, recentPlanRequests } from "@/features/engine/billing/queries";
import { PlanButton } from "@/features/engine/billing/PlanButton";
import { isOnTrial, planDaysLeft } from "@/features/accounts/entrepreneurs";
import { freeTrialMonths } from "@/lib/settings";
import { Badge } from "@/components/ui/Bits";
import { formatDate, formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata = { title: "Plan & billing" };

export default async function BillingPage() {
  const { me } = await getEngine();
  const [plans, requested, months, currentName] = await Promise.all([listPlans(), recentPlanRequests(me.id), freeTrialMonths(), planName(me.subscription_plan)]);
  const trial = isOnTrial(me);
  const days = planDaysLeft(me);
  const totalDays = me.subscription_start_date && me.subscription_end_date ? Math.max(1, Math.round((new Date(me.subscription_end_date).getTime() - new Date(me.subscription_start_date).getTime()) / 86_400_000)) : 90;
  const current = plans.find((p) => p.plan_id === me.subscription_plan);

  return (
    <>
      <PageHeader eyebrow="Account · Plan" title="Plan & billing" description="Every new business gets the full Engine free to start. Pick a plan only when you're ready." />

      <section className="mb-6 grid gap-5 lg:grid-cols-[1.3fr_1fr]">
        <div className="relative overflow-hidden rounded-3xl bg-night p-6 text-white sm:p-8">
          <div className="absolute -right-20 -top-20 size-72 rounded-full bg-brand/40 blur-[90px]" />
          <div className="relative">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="glass">{trial ? "Free trial" : "Active plan"}</Badge>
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
                <p className="mt-2 text-[12px] text-white/50">{trial ? "Trial used" : "Billing period used"}</p>
              </div>
            )}
            {current && current.features.length > 0 && (
              <ul className="mt-5 grid gap-1.5 text-[13px] text-white/80 sm:grid-cols-2">
                {current.features.slice(0, 6).map((f) => (
                  <li key={f} className="flex items-start gap-2"><Check className="mt-0.5 size-4 shrink-0 text-glow" /> {f}</li>
                ))}
              </ul>
            )}
          </div>
        </div>
        <div className="space-y-3">
          {[
            { icon: Gift, title: `${months} ${months === 1 ? "month" : "months"} free for every new business`, body: "Ignite comes with 2 months free and Ascend with your first month free. No card is taken." },
            { icon: ShieldCheck, title: "Nothing disappears when the trial ends", body: "Your store, products and orders stay exactly where they are. Pick a plan whenever you're ready." },
            { icon: PhoneCall, title: "A human activates paid plans", body: "Pick a plan below and your advisor calls to confirm billing — UPI, card or bank transfer with a GST invoice." },
          ].map((r) => (
            <div key={r.title} className="flex gap-3 rounded-2xl border border-line bg-white p-4">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand"><r.icon className="size-5" /></span>
              <div>
                <p className="text-[14px] font-semibold">{r.title}</p>
                <p className="text-[12.5px] text-muted">{r.body}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {plans.map((p) => {
          const isCurrent = p.plan_id === me.subscription_plan;
          const featured = p.is_featured;
          const asked = requested.includes(p.plan_id);
          return (
            <article key={p.plan_id} className={cn("relative flex flex-col rounded-3xl border p-6 transition hover:-translate-y-1 hover:shadow-lift", featured ? "border-brand bg-gradient-to-b from-brand-50 to-white shadow-glow" : "border-line bg-white")}>
              {(p.free_months > 0 || p.badge) && (
                <Badge tone={featured ? "dark" : "brand"} className="absolute -top-2.5 left-6">
                  {p.free_months > 0 ? `${p.free_months} ${p.free_months === 1 ? "month" : "months"} free` : p.badge}
                </Badge>
              )}
              <p className="font-display text-xl font-bold">{p.plan_name}</p>
              <p className="mt-1 text-[13px] text-muted">{p.tagline}</p>
              <p className="mt-3 flex items-baseline gap-1">
                <span className="font-display text-3xl font-bold tabular-nums">{p.contact_only ? "Let's talk" : formatINR(p.plan_price)}</span>
                {!p.contact_only && <span className="text-[13px] text-muted">/ month</span>}
              </p>
              <ul className="mt-4 flex-1 space-y-2 text-[13px]">
                {p.features.map((f) => (
                  <li key={f} className="flex items-start gap-2"><Check className="mt-0.5 size-4 shrink-0 text-ok" /> {f}</li>
                ))}
              </ul>
              <div className="mt-5">
                {isCurrent && !trial ? (
                  <p className="rounded-full bg-mist py-2.5 text-center text-[13px] font-semibold text-muted">Your current plan</p>
                ) : asked ? (
                  <p className="rounded-full bg-ok/10 py-2.5 text-center text-[13px] font-semibold text-ok">Requested — we&apos;ll call you</p>
                ) : (
                  <PlanButton
                    planId={p.plan_id}
                    label={p.contact_only ? "Ask for a call" : isCurrent && trial ? `Keep ${p.plan_name} after trial` : `Choose ${p.plan_name}`}
                    variant={featured ? "primary" : "outline"}
                  />
                )}
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
