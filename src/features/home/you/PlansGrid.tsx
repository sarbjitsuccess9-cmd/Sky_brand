import Link from "next/link";
import { Check, Sparkles } from "lucide-react";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Plan } from "../queries";

const BLURB: Record<string, string> = {
  starter: "Say hello to the market. Free forever.",
  growth: "Everything to register, sell and grow. Free for your first months.",
  accelerator: "A dedicated advisor, ads and funding desk.",
  enterprise: "Multi-brand, B2B and export at scale.",
};

/** Pricing cards from subscription_plans. The trial plan gets the "free for N months" treatment. */
export function PlansGrid({ plans, trialPlan, trialMonths }: { plans: Plan[]; trialPlan: string; trialMonths: number }) {
  return (
    <div className="no-scrollbar -mx-4 flex snap-x gap-4 overflow-x-auto px-4 pt-3 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 xl:grid-cols-4">
      {plans.map((p) => {
        const hot = p.plan_id === trialPlan;
        const yearly = p.plan_duration_months >= 12;
        return (
          <div
            key={p.id}
            className={cn(
              "group relative flex w-[84%] shrink-0 snap-center flex-col rounded-3xl p-6 transition-all duration-500 hover:-translate-y-1 sm:w-auto",
              hot ? "bg-night text-white shadow-[0_30px_80px_-30px_rgb(20_99_255/0.8)] ring-2 ring-brand" : "border border-line bg-white hover:shadow-lift",
            )}
          >
            {hot && (
              <span className="absolute -top-3 left-6 inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-brand to-glow px-3 py-1 text-[11px] font-bold text-white shadow-glow">
                <Sparkles className="size-3.5" /> {trialMonths} months free · most chosen
              </span>
            )}
            <p className={cn("eyebrow", hot ? "text-glow" : "text-brand")}>{p.plan_name}</p>
            <p className={cn("mt-1 text-[14px]", hot ? "text-white/70" : "text-muted")}>{BLURB[p.plan_id]}</p>
            <div className="mt-5">
              {hot ? (
                <>
                  <p className="font-display text-4xl font-extrabold tracking-tight">₹0</p>
                  <p className="text-[13px] text-white/60">
                    for {trialMonths} months, then {formatINR(p.plan_price)}/month
                  </p>
                </>
              ) : (
                <>
                  <p className="font-display text-4xl font-extrabold tracking-tight">
                    {Number(p.plan_price) === 0 ? "₹0" : formatINR(p.plan_price)}
                    <span className={cn("ml-1 text-base font-medium", hot ? "text-white/60" : "text-muted")}>
                      {Number(p.plan_price) === 0 ? "forever" : yearly ? "/year" : "/month"}
                    </span>
                  </p>
                  <p className="text-[13px] text-faint">{yearly ? "Billed annually" : "Cancel anytime"}</p>
                </>
              )}
            </div>
            <ul className="mt-5 flex-1 space-y-2.5">
              {p.features.map((f) => (
                <li key={f} className="flex gap-2 text-[13.5px]">
                  <Check className={cn("mt-0.5 size-4 shrink-0", hot ? "text-glow" : "text-brand")} /> <span className={hot ? "text-white/85" : ""}>{f}</span>
                </li>
              ))}
            </ul>
            <Link
              href={p.plan_id === "enterprise" ? "/partner" : `/start?plan=${p.plan_id}`}
              className={cn(
                "mt-6 inline-flex h-12 items-center justify-center rounded-full text-sm font-semibold transition active:scale-95",
                hot ? "bg-brand text-white shadow-glow hover:bg-brand-600" : "bg-ink text-white hover:bg-brand",
              )}
            >
              {p.plan_id === "enterprise" ? "Talk to sales" : hot ? `Start free for ${trialMonths} months` : "Choose " + p.plan_name}
            </Link>
          </div>
        );
      })}
    </div>
  );
}
