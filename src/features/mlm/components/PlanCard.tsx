import { CheckCircle2, Layers, XCircle } from "lucide-react";
import { formatINR } from "@/lib/format";
import { applyLegCredit } from "../matching";
import type { MlmPlan } from "../plan";
import type { MemberSummary } from "../queries";
import { Glass } from "./ui";

const TYPE_LABEL = { binary: "Binary", unilevel: "Unilevel", matrix: "Matrix", hybrid: "Hybrid" } as const;

/** "Your plan" card: type, volumes, matched, carry, wallet, eligibility, cap/flush and a worked example — all from mlm_plan_settings. */
export function PlanCard({ plan, m }: { plan: MlmPlan; m: MemberSummary }) {
  const ex = applyLegCredit({ left: plan.example_left, right: 0 }, "R", plan.example_right); // left already there, right arrives
  const stronger = plan.example_left > plan.example_right ? "left" : "right";
  const rest = Math.abs(plan.example_left - plan.example_right);
  const yes = (ok: boolean, text: string) => (
    <li className="flex items-center gap-2 text-[13.5px]">
      {ok ? <CheckCircle2 className="size-4 shrink-0 text-emerald-300" /> : <XCircle className="size-4 shrink-0 text-white/35" />}
      <span className={ok ? "" : "text-white/50"}>{text}</span>
    </li>
  );
  return (
    <Glass>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-display text-xl font-bold"><Layers className="size-5 text-glow" /> Your plan: {plan.label}</h2>
        <span className="rounded-full bg-gradient-to-r from-brand to-glow px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em]">{TYPE_LABEL[plan.plan_type]} · {plan.ratio}</span>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {[
          ["Left volume", formatINR(m.legs.leftTotal)],
          ["Right volume", formatINR(m.legs.rightTotal)],
          ["Matched", formatINR(m.legs.matched)],
          ["Carry L / R", `${formatINR(m.legs.leftCarry)} / ${formatINR(m.legs.rightCarry)}`],
          ["Wallet", formatINR(m.wallet.balance)],
          ["Earned", formatINR(m.wallet.earned)],
        ].map(([l, v]) => (
          <div key={l} className="rounded-xl bg-white/5 p-3">
            <p className="text-[10px] uppercase tracking-wider text-white/45">{l}</p>
            <p className="mt-0.5 font-display text-[15px] font-bold tabular-nums">{v}</p>
          </div>
        ))}
      </div>
      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {yes(plan.direct_eligible, plan.direct_eligible ? "Direct payout eligible — sponsors earn the product's direct bonus (where it has one)" : "Direct payout: not part of this plan")}
        {yes(plan.spill_eligible, plan.spill_eligible ? "Spill income eligible — you also earn from people your upline placed under you" : "Spill income: not part of this plan")}
        {yes(true, plan.daily_cap == null ? "No income cap — matching is unlimited" : `Cap ${formatINR(plan.daily_cap)} per day — anything over ${plan.cap_rule === "carry" ? "carries over to the next day" : "is flushed (lost)"}`)}
        {yes(true, plan.placement === "manual" ? "You place your own directs — drag them onto an open seat" : "New directs are placed automatically on your chosen side")}
      </ul>
      <p className="mt-4 rounded-2xl bg-white/5 p-4 text-[13.5px] leading-relaxed text-white/75">
        <b className="text-white">Example:</b> Left {formatINR(plan.example_left)} · Right {formatINR(plan.example_right)} → pays <b className="text-white">{formatINR(ex.payout)}</b>
        {rest > 0 ? <>, {formatINR(rest)} carries {stronger}. When the {stronger === "left" ? "right" : "left"} brings {formatINR(rest)} more, that matches too.</> : <>, nothing carries.</>}
      </p>
    </Glass>
  );
}
