import Link from "next/link";
import { Check, Crown, Flame, Gem, Mountain, PhoneCall, Rocket, Sparkles, Zap } from "lucide-react";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Plan } from "../queries";
import { PlanCompare } from "./PlanCompare";

const ICONS: Record<string, typeof Zap> = { spark: Zap, ignite: Flame, ascend: Rocket, summit: Mountain, titan: Gem, empire: Crown };

/** Pricing cards from subscription_plans + sky_plan_details, then a full comparison table. */
export function PlansGrid({ plans, trialPlan, trialMonths }: { plans: Plan[]; trialPlan: string; trialMonths: number }) {
  return (
    <>
      <div className="no-scrollbar -mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-2 pt-4 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 xl:grid-cols-3">
        {plans.map((p, k) => {
          const hot = p.is_featured || (!plans.some((x) => x.is_featured) && p.plan_id === trialPlan);
          const free = p.free_months || (p.plan_id === trialPlan ? trialMonths : 0);
          const Icon = ICONS[p.plan_id] ?? Sparkles;
          return (
            <article
              key={p.plan_id}
              className={cn(
                "group relative flex w-[84%] shrink-0 snap-center flex-col overflow-hidden rounded-3xl p-6 transition-all duration-500 hover:-translate-y-1 sm:w-auto",
                hot
                  ? "bg-night text-white shadow-[0_30px_80px_-30px_rgb(20_99_255/0.8)] ring-2 ring-brand"
                  : p.contact_only
                    ? "bg-gradient-to-br from-ink to-night-2 text-white"
                    : "border border-line bg-white hover:shadow-lift",
              )}
            >
              {(hot || p.contact_only) && <div className="pointer-events-none absolute -right-16 -top-16 size-48 rounded-full bg-brand/40 blur-[70px]" />}
              <div className="relative flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className={cn("grid size-11 place-items-center rounded-2xl", hot || p.contact_only ? "bg-white/10 text-glow" : "bg-brand-50 text-brand")}>
                    <Icon className="size-5" />
                  </span>
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.18em] opacity-60">Plan 0{k + 1}</p>
                    <p className="font-display text-2xl font-extrabold tracking-tight">{p.plan_name}</p>
                  </div>
                </div>
                {free > 0 ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-gradient-to-r from-brand to-glow px-3 py-1 text-[11px] font-bold text-white shadow-glow">
                    <Sparkles className="size-3.5" /> {free} {free === 1 ? "month" : "months"} free
                  </span>
                ) : p.badge ? (
                  <span className="shrink-0 rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold">{p.badge}</span>
                ) : null}
              </div>
              <p className={cn("relative mt-3 min-h-[40px] text-[14px] leading-snug", hot || p.contact_only ? "text-white/70" : "text-muted")}>{p.tagline}</p>

              <div className="relative mt-4">
                {p.contact_only ? (
                  <>
                    <p className="font-display text-4xl font-extrabold tracking-tight">Let&apos;s talk</p>
                    <p className="text-[13px] text-white/60">Pricing built around your group</p>
                  </>
                ) : (
                  <>
                    <p className="font-display text-4xl font-extrabold tracking-tight tabular-nums">
                      {formatINR(p.plan_price)}
                      <span className={cn("ml-1 text-base font-medium", hot ? "text-white/60" : "text-muted")}>/month</span>
                    </p>
                    <p className={cn("text-[13px]", hot ? "text-glow" : free ? "font-semibold text-brand" : "text-faint")}>
                      {free ? `First ${free === 1 ? "month" : `${free} months`} ₹0 — then ${formatINR(p.plan_price)}/month` : "Cancel anytime · GST invoice"}
                    </p>
                  </>
                )}
              </div>

              <ul className="relative mt-5 flex-1 space-y-2.5">
                {p.features.map((f) => (
                  <li key={f} className="flex gap-2 text-[13.5px]">
                    <Check className={cn("mt-0.5 size-4 shrink-0", hot || p.contact_only ? "text-glow" : "text-brand")} />
                    <span className={hot || p.contact_only ? "text-white/85" : ""}>{f}</span>
                  </li>
                ))}
              </ul>
              <Link
                href={p.contact_only ? "/partner" : `/start?plan=${p.plan_id}`}
                className={cn(
                  "relative mt-6 inline-flex h-12 items-center justify-center gap-2 rounded-full text-sm font-semibold transition active:scale-95",
                  hot ? "bg-brand text-white shadow-glow hover:bg-brand-600" : p.contact_only ? "bg-white text-ink hover:bg-glow" : "bg-ink text-white hover:bg-brand",
                )}
              >
                {p.contact_only ? (
                  <>
                    <PhoneCall className="size-4" /> Give us a call
                  </>
                ) : free ? (
                  `Start ${p.plan_name} — ${free} ${free === 1 ? "month" : "months"} free`
                ) : (
                  `Choose ${p.plan_name}`
                )}
              </Link>
            </article>
          );
        })}
      </div>
      <PlanCompare plans={plans.map((p) => ({ plan_id: p.plan_id, plan_name: p.plan_name, matrix: p.matrix, hot: p.is_featured }))} />
    </>
  );
}
