import { CheckCircle2, Layers, XCircle } from "lucide-react";
import { formatINR } from "@/lib/format";
import { firstPairFactor, workedExample } from "../payout";
import type { MlmPlan } from "../plan";
import type { MemberSummary } from "../queries";
import { Glass } from "./ui";

const TYPE_LABEL = { binary: "Binary", unilevel: "Unilevel", matrix: "Matrix", hybrid: "Hybrid" } as const;

/** "Your plan" card: type, money legs, matched, carry, wallet, eligibility, caps and the worked example — values from mlm_plan_settings + payout.ts. */
export function PlanCard({ plan, m }: { plan: MlmPlan; m: MemberSummary }) {
  const factor = firstPairFactor(plan.first_pair_ratio);
  const ex = workedExample(undefined, undefined, factor, plan.spill_after_directs, plan.pay_on);
  const yes = (ok: boolean, text: string) => (
    <li className="flex items-start gap-2 text-[13.5px]">
      {ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-300" /> : <XCircle className="mt-0.5 size-4 shrink-0 text-white/35" />}
      <span className={ok ? "" : "text-white/50"}>{text}</span>
    </li>
  );
  const f = (n: number) => formatINR(n);
  return (
    <Glass>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-display text-xl font-bold"><Layers className="size-5 text-glow" /> Your plan: {plan.label}</h2>
        <span className="rounded-full bg-gradient-to-r from-brand to-glow px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em]">{TYPE_LABEL[plan.plan_type]} · money legs</span>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {[
          ["Left volume", f(m.legs.leftTotal)],
          ["Right volume", f(m.legs.rightTotal)],
          ["Matched", f(m.legs.matched)],
          ["Carry L / R", `${f(m.legs.leftCarry)} / ${f(m.legs.rightCarry)}`],
          ["Wallet", f(m.wallet.balance)],
          ["First pair", m.legs.firstPairDone ? "Done ✓" : `Waiting (${plan.first_pair_ratio})`],
        ].map(([l, v]) => (
          <div key={l} className="rounded-xl bg-white/5 p-3">
            <p className="text-[10px] uppercase tracking-wider text-white/45">{l}</p>
            <p className="mt-0.5 font-display text-[15px] font-bold tabular-nums">{v}</p>
          </div>
        ))}
      </div>
      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {yes(true, `Legs count money, not people: every product adds its binary value to the leg it sits on.`)}
        {yes(true, `First pair is ${plan.first_pair_ratio} by money (one leg double the other); after that every pair is 1:1. Leftover carries.`)}
        {yes(plan.direct_eligible, plan.direct_eligible ? "Direct income: the product's direct amount for everyone you recruit — wherever they're placed." : "Direct income: not part of this plan")}
        {yes(plan.spill_eligible, plan.spill_eligible ? `Spill income: the product's spill amount for IDs you recruit after your first ${plan.spill_after_directs} directs — once your first pair exists. IDs recruited by others pay no spill.` : "Spill income: not part of this plan")}
        {yes(true, plan.daily_cap == null ? "No income cap — matching is unlimited" : `Cap ${f(plan.daily_cap)} per day — anything over ${plan.cap_rule === "carry" ? "carries over to the next day" : "is flushed (lost)"}`)}
        {yes(!plan.personal_counts, plan.personal_counts ? "Buying for yourself also counts for the team" : "Buying for yourself is a personal purchase — no team volume, no commission")}
      </ul>
      <div className="mt-4 rounded-2xl bg-white/5 p-4 text-[13.5px] leading-relaxed text-white/75">
        <p className="font-semibold text-white">Example</p>
        <p className="mt-1">
          Product 1 costs {f(2800)}: binary 500, direct 100, spill 100. Product 2 costs {f(4800)}: binary 800, direct 200, spill 200.
          You recruit two Product 1 IDs on your left and one Product 2 ID on your right; their teams add one more Product 2 and one more Product 1 on the right.
        </p>
        <p className="mt-2">
          Left <b className="text-white">{f(ex.left)}</b> · Right <b className="text-white">{f(ex.right)}</b> → first pair {plan.first_pair_ratio} (paid on the {plan.pay_on} leg's money): pays <b className="text-white">{f(ex.result.pair)}</b>, {f(ex.result.legs.right)} carries right.
          Direct income <b className="text-white">{f(ex.result.direct)}</b> (100 + 100 + 200). Spill <b className="text-white">{f(ex.result.spill)}</b> (your third direct, once the pair exists).
          Total <b className="text-glow">{f(ex.result.total)}</b>.
        </p>
      </div>
    </Glass>
  );
}
