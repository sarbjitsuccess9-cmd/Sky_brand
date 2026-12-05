import { Ticket } from "lucide-react";
import { requireRole } from "@/lib/session";
import { formatDate } from "@/lib/format";
import { leaderStatus, myCoupons } from "@/features/mlm/coupons";
import { getMemberSummary } from "@/features/mlm/queries";
import { toggleLeaderCouponAction } from "@/features/mlm/catalogActions";
import { LeaderCouponForm } from "@/features/mlm/components/LeaderCouponForm";
import { Glass, PageTitle } from "@/features/mlm/components/ui";

export const metadata = { title: "Team coupons" };

/** Leaders (team size set by staff) can give their own team a discount, within limits set in Admin → MLM → Plan rules. */
export default async function CouponsPage() {
  const s = await requireRole("network", "/network/coupons");
  const [st, mine, m] = await Promise.all([leaderStatus(s.uid), myCoupons(s.uid), getMemberSummary(s.uid)]);
  return (
    <>
      <PageTitle eyebrow="Team coupons" title="Reward your team," accent="your way." />
      {!st.isLeader ? (
        <Glass>
          <Ticket className="size-8 text-glow" />
          <h2 className="mt-3 font-display text-2xl font-bold">{st.enabled ? "Unlock leader coupons" : "Leader coupons are paused"}</h2>
          <p className="mt-1 text-[14px] text-white/65">{st.enabled ? `Grow your team to ${st.needTeam} people to give them coupons (you have ${st.teamSize}). Sky's own coupons already work for everyone at checkout.` : "Staff have switched leader coupons off for now."}</p>
        </Glass>
      ) : (
        <Glass>
          <h2 className="font-display text-xl font-bold">New coupon <span className="text-[13px] font-normal text-white/50">· {st.active}/{st.maxActive} active · up to {st.maxPercent}% off</span></h2>
          <div className="mt-4"><LeaderCouponForm code={m?.code ?? ""} maxPercent={st.maxPercent} /></div>
        </Glass>
      )}
      <Glass className="mt-5">
        <h2 className="font-display text-xl font-bold">Your coupons</h2>
        <ul className="mt-3 divide-y divide-white/10">
          {mine.length === 0 && <li className="py-6 text-center text-[14px] text-white/50">None yet.</li>}
          {mine.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div><p className="font-mono font-bold">{c.code}</p><p className="text-[12.5px] text-white/50">{c.value}% off · {c.applies_to} · used {c.used_count}/{c.usage_limit ?? "∞"}{c.valid_to ? ` · until ${formatDate(c.valid_to)}` : ""}</p></div>
              <form action={toggleLeaderCouponAction}><input type="hidden" name="id" value={c.id} /><button className={`rounded-full px-4 py-1.5 text-[12px] font-bold ${c.is_active ? "bg-emerald-400/20 text-emerald-300" : "bg-white/10 text-white/60"}`}>{c.is_active ? "Active — switch off" : "Off — switch on"}</button></form>
            </li>
          ))}
        </ul>
      </Glass>
    </>
  );
}
