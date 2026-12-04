import { requireRole } from "@/lib/session";
import { getSetting } from "@/lib/settings";
import { formatDate, formatINR } from "@/lib/format";
import { getMemberSummary, myLedger, myWithdrawals } from "@/features/mlm/queries";
import { WithdrawForm } from "@/features/mlm/components/WithdrawForm";
import { Glass, GlassStat, PageTitle } from "@/features/mlm/components/ui";

export const metadata = { title: "Wallet" };

const KIND: Record<string, string> = {
  leg_credit: "Leg volume",
  match_payout: "1:1 match",
  direct_bonus: "Direct bonus",
  withdrawal: "Withdrawal",
  withdrawal_refund: "Withdrawal returned",
  adjustment: "Adjustment",
};

export default async function WalletPage() {
  const s = await requireRole("network", "/network/wallet");
  const [m, ledger, withdrawals, min] = await Promise.all([getMemberSummary(s.uid), myLedger(s.uid), myWithdrawals(s.uid), getSetting("mlm_min_withdrawal", "500")]);
  if (!m) return null;
  return (
    <>
      <PageTitle eyebrow="Wallet" title="Matched and" accent="ready to withdraw." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <GlassStat accent="brand" label="Available" value={formatINR(m.wallet.balance)} />
        <GlassStat accent="glow" label="Total earned" value={formatINR(m.wallet.earned)} />
        <GlassStat accent="violet" label="Withdrawn" value={formatINR(m.wallet.withdrawn)} />
        <GlassStat accent="gold" label="Waiting to match" value={formatINR(m.legs.leftCarry + m.legs.rightCarry)} hint={`L ${formatINR(m.legs.leftCarry)} · R ${formatINR(m.legs.rightCarry)}`} />
      </div>
      <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_1.4fr]">
        <div className="space-y-5">
          <Glass>
            <h2 className="font-display text-xl font-bold">Withdraw</h2>
            <div className="mt-4">
              <WithdrawForm balance={m.wallet.balance} min={Number(min) || 500} payoutTo={m.payout.upi ?? m.payout.bank} />
            </div>
          </Glass>
          <Glass>
            <h2 className="font-display text-lg font-bold">Withdrawal requests</h2>
            <ul className="mt-3 space-y-2">
              {withdrawals.length === 0 && <li className="text-[13px] text-white/50">None yet.</li>}
              {withdrawals.map((w) => (
                <li key={w.id} className="flex items-center justify-between rounded-2xl bg-white/5 p-3 text-[13px]">
                  <span>
                    #{w.id} · {formatDate(w.requested_at)}
                    {w.reference && <span className="block font-mono text-[11px] text-white/45">UTR {w.reference}</span>}
                    {w.note && w.status === "rejected" && <span className="block text-[11px] text-red-300">{w.note}</span>}
                  </span>
                  <span className="text-right">
                    <b className="tabular-nums">{formatINR(w.amount)}</b>
                    <span className={`block text-[11px] font-bold capitalize ${w.status === "paid" ? "text-emerald-300" : w.status === "rejected" ? "text-red-300" : "text-amber-200"}`}>{w.status}</span>
                  </span>
                </li>
              ))}
            </ul>
          </Glass>
        </div>
        <Glass>
          <h2 className="font-display text-xl font-bold">Every rupee, explained</h2>
          <div className="no-scrollbar mt-3 max-h-[640px] overflow-auto">
            <table className="w-full min-w-[520px] text-left text-[13px]">
              <thead className="sticky top-0 bg-[#0a1020] text-[11px] uppercase tracking-wider text-white/45">
                <tr>
                  <th className="py-2">When</th>
                  <th>What</th>
                  <th>Order</th>
                  <th className="text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {ledger.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-white/50">Your first commission will show up here.</td>
                  </tr>
                )}
                {ledger.map((l) => (
                  <tr key={l.id}>
                    <td className="py-2.5 text-white/55">{formatDate(l.created_at)}</td>
                    <td>
                      <p className="font-semibold">
                        {KIND[l.kind] ?? l.kind}
                        {l.leg && <span className={l.leg === "L" ? "ml-1 text-glow" : "ml-1 text-[#c4b5fd]"}>{l.leg === "L" ? "· left" : "· right"}</span>}
                      </p>
                      {l.note && <p className="text-[11.5px] text-white/45">{l.note}</p>}
                    </td>
                    <td className="font-mono text-[11.5px] text-white/50">{l.order_code ?? "—"}</td>
                    <td className={`text-right font-semibold tabular-nums ${l.kind === "leg_credit" ? "text-white/45" : l.amount < 0 ? "text-red-300" : "text-emerald-300"}`}>
                      {l.kind === "leg_credit" ? "" : l.amount > 0 ? "+" : ""}
                      {formatINR(l.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-[12px] text-white/45">Leg volume rows (grey) build up your legs; only matches, bonuses and adjustments change your wallet.</p>
        </Glass>
      </div>
    </>
  );
}
