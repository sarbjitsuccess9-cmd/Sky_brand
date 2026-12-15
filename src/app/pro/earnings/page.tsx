import { StatTile } from "@/features/partners/components/PartnerShell";
import { currentPro } from "@/features/pros/session";
import { Card, Empty, Heading, Pill, inr, when } from "@/features/pros/components/ui";
import { balanceOf, commissionPct, ledgerFor } from "@/features/pros/money";
import { proNumber } from "@/features/pros/settings";
import { PayoutForm } from "@/features/pros/components/Forms";
import { query } from "@/lib/db";

export const metadata = { title: "Earnings" };

export default async function ProEarnings() {
  const { pro } = await currentPro("/pro/earnings");
  const [b, ledger, pct, min, payouts] = await Promise.all([
    balanceOf(pro.id), ledgerFor(pro.id, 60), commissionPct(pro.id), proNumber("min_payout", 500),
    query<{ id: number; amount: number; status: string; reference: string | null; note: string | null; requested_at: string }>("SELECT id, amount, status, reference, note, requested_at FROM sky_pro_payouts WHERE pro_id = ? ORDER BY id DESC LIMIT 20", [pro.id]),
  ]);
  return (
    <div className="space-y-5">
      <Heading title="Earnings & payouts" sub={`Clients pay Sky for accepted quotes; Sky keeps ${pct}% and pays you the rest.`} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Ready to withdraw" value={inr(b.available)} tone="brand" />
        <StatTile label="Earned in total" value={inr(b.earned)} />
        <StatTile label="Sky's share" value={inr(b.commission)} hint={`${pct}% of each fee`} />
        <StatTile label="Paid out" value={inr(b.paidOut)} hint={b.pending ? `${inr(b.pending)} on its way` : undefined} />
      </div>
      <Card title="Ask for a payout">{pro.status === "verified" ? <PayoutForm available={b.available} min={min} /> : <p className="text-[14px] text-muted">Payouts open once you&apos;re verified.</p>}</Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Payouts">
          {payouts.length === 0 ? <p className="text-[14px] text-muted">No payouts yet.</p> : <ul className="divide-y divide-line">{payouts.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 py-2.5 text-[14px]"><span><span className="font-semibold">{inr(p.amount)}</span><span className="ml-2 text-[12.5px] text-faint">{when(p.requested_at)}{p.reference ? ` · ref ${p.reference}` : ""}</span></span>
              <Pill tone={p.status === "paid" ? "ok" : p.status === "rejected" ? "sale" : "warn"}>{p.status}</Pill></li>))}</ul>}
        </Card>
        <Card title="Money in and out">
          {ledger.length === 0 ? <Empty title="No earnings yet" body="Once a client pays for an accepted quote, it shows here." /> : <ul className="divide-y divide-line">{ledger.map((l) => (
            <li key={l.id} className="flex items-center justify-between gap-3 py-2.5 text-[14px]"><span className="min-w-0"><span className="block truncate">{l.note ?? l.kind}</span><span className="text-[12px] text-faint">{when(l.created_at)} · {l.kind}</span></span>
              <span className={`shrink-0 font-semibold tabular-nums ${l.amount < 0 ? "text-sale" : "text-ok"}`}>{l.amount < 0 ? "−" : "+"}{inr(Math.abs(l.amount))}</span></li>))}</ul>}
        </Card>
      </div>
    </div>
  );
}
