import Link from "next/link";
import { ChevronRight, Package } from "lucide-react";
import { requireRole } from "@/lib/session";
import { formatDate, formatINR } from "@/lib/format";
import { statusLabel } from "@/features/orders/status";
import { myOrders } from "@/features/mlm/queries";
import { Glass, PageTitle } from "@/features/mlm/components/ui";

export const metadata = { title: "My orders" };

export default async function NetworkOrders() {
  const s = await requireRole("network", "/network/orders");
  const orders = await myOrders(s.uid, "team");
  return (
    <>
      <PageTitle eyebrow="Orders" title="Joins and team" accent="orders.">
        <Link href="/network/purchases" className="rounded-full bg-white/10 px-4 py-2 text-[13px] font-semibold hover:bg-white/15">My purchases (personal use)</Link>
      </PageTitle>
      <Glass className="p-2 sm:p-3">
        {orders.length === 0 && (
          <div className="p-10 text-center">
            <Package className="mx-auto size-10 text-white/30" />
            <p className="mt-3 text-white/60">No orders yet.</p>
            <Link href="/network/shop" className="mt-4 inline-flex h-11 items-center rounded-full bg-white px-5 text-[14px] font-bold text-ink">Open the shop</Link>
          </div>
        )}
        <ul className="divide-y divide-white/10">
          {orders.map((o) => (
            <li key={o.id}>
              <Link href={`/network/orders/${o.id}`} className="flex items-center gap-3 rounded-2xl p-3 transition hover:bg-white/5">
                <span className="grid size-11 place-items-center rounded-2xl bg-white/10"><Package className="size-5" /></span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    {o.code} <span className="ml-1 rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-white/70">{o.kind === "mlm" ? "MLM" : "Repurchase"}</span>
                  </p>
                  <p className="text-[12.5px] text-white/50">
                    {formatDate(o.createdAt)} · {o.deliverTo === "other" ? `for ${o.recipient}` : "for me"} · {statusLabel(o.status)} · {o.paymentStatus === "paid" ? "paid" : "payment pending"}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-display font-bold tabular-nums">{formatINR(o.total)}</p>
                  {o.commission > 0 && <p className={`text-[11.5px] ${o.commissioned ? "text-emerald-300" : "text-white/45"}`}>{o.commissioned ? "Commission credited" : `₹${o.commission} on payment`}</p>}
                </div>
                <ChevronRight className="size-4 text-white/40" />
              </Link>
            </li>
          ))}
        </ul>
      </Glass>
    </>
  );
}
