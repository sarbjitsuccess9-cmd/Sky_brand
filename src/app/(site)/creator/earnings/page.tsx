import { formatDate, formatINR } from "@/lib/format";
import { requireRole } from "@/lib/session";
import { CREATOR_ROLES } from "@/features/influencers/config";
import { creatorLedger, myCreator } from "@/features/influencers/queries";
import { PayoutForm } from "@/features/influencers/components/CreatorForms";
import { cn } from "@/lib/utils";

const TONE: Record<string, string> = { pending: "bg-warn/15 text-warn", approved: "bg-brand/10 text-brand", paid: "bg-ok/12 text-ok", void: "bg-black/5 text-muted" };
const LABEL: Record<string, string> = { pending: "Pending", approved: "Ready to pay", paid: "Paid", void: "Cancelled" };

export default async function Earnings() {
  const s = await requireRole(CREATOR_ROLES, "/creator");
  const c = (await myCreator(s.role, s.uid))!;
  const l = await creatorLedger(c.id);
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
      <section>
        <div className="mb-4 grid grid-cols-3 gap-3">
          {[["Pending", l.pending, "warn"], ["Ready to pay", l.approved, "brand"], ["Paid", l.paid, "ok"]].map(([k, v, t]) => (
            <div key={k as string} className="rounded-2xl border border-line bg-white p-4"><p className="text-[12px] text-muted">{k as string}</p><p className={`font-display text-[22px] font-extrabold tabular-nums text-${t}`}>{formatINR(v)}</p></div>
          ))}
        </div>
        <div className="overflow-hidden rounded-2xl border border-line bg-white">
          {l.rows.length === 0 ? <p className="p-8 text-center text-[14px] text-muted">Earnings appear here as soon as you accept a campaign.</p> : (
            <ul className="divide-y divide-line">
              {l.rows.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-3.5">
                  <div className="min-w-0"><p className="truncate text-[14px] font-semibold">{r.title ?? "Adjustment"} <span className="font-normal capitalize text-muted">· {r.kind}</span></p><p className="text-[12px] text-muted">{r.note ?? ""} {r.status === "paid" && r.payout_ref ? `· ref ${r.payout_ref}` : ""} · {formatDate(r.paid_at ?? r.created_at)}</p></div>
                  <div className="shrink-0 text-right"><p className="font-display text-[16px] font-bold tabular-nums">{formatINR(r.net_amount)}</p><p className="text-[11px] text-muted">{formatINR(r.gross_amount)} − {formatINR(r.fee_amount)} fee</p></div>
                  <span className={cn("shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold", TONE[r.status])}>{LABEL[r.status]}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
      <aside className="h-fit rounded-3xl border border-line bg-white p-5">
        <h2 className="font-display text-[18px] font-bold">Where should we send your money?</h2>
        <p className="mb-4 mt-1 text-[13px] text-muted">Our team pays approved work to this UPI ID or bank account. Details are encrypted; only a masked copy is shown.</p>
        <PayoutForm method={c.payout_method} hint={c.payout_hint} />
      </aside>
    </div>
  );
}
