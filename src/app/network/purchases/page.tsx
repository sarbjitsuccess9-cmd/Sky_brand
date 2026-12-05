import Link from "next/link";
import { ChevronRight, ShoppingBag } from "lucide-react";
import { requireRole } from "@/lib/session";
import { formatDate, formatINR } from "@/lib/format";
import { statusLabel } from "@/features/orders/status";
import { myOrders } from "@/features/mlm/queries";
import { Glass, PageTitle } from "@/features/mlm/components/ui";

export const metadata = { title: "My purchases" };

/** "Buy for myself": personal-use orders. They have tracking like any order but add no team volume and pay no commission. */
export default async function MyPurchases() {
  const s = await requireRole("network", "/network/purchases");
  const orders = await myOrders(s.uid, "personal");
  return (
    <>
      <PageTitle eyebrow="My purchases" title="Things you bought" accent="for yourself.">
        <Link href="/network/shop" className="rounded-full bg-white px-5 py-2.5 text-[13px] font-bold text-ink hover:bg-glow">Shop</Link>
      </PageTitle>
      <p className="mb-4 text-[13.5px] text-white/60">Personal purchases are kept apart from your team: you get the order and tracking, but they add no volume to anyone&apos;s legs and pay no commission.</p>
      <Glass className="p-2 sm:p-3">
        {orders.length === 0 && (
          <div className="p-10 text-center">
            <ShoppingBag className="mx-auto size-10 text-white/30" />
            <p className="mt-3 text-white/60">Nothing yet.</p>
          </div>
        )}
        <ul className="divide-y divide-white/10">
          {orders.map((o) => (
            <li key={o.id}>
              <Link href={`/network/orders/${o.id}`} className="flex items-center gap-3 rounded-2xl p-3 transition hover:bg-white/5">
                <span className="grid size-11 place-items-center rounded-2xl bg-white/10"><ShoppingBag className="size-5" /></span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{o.code}</p>
                  <p className="text-[12.5px] text-white/50">{formatDate(o.createdAt)} · {statusLabel(o.status)} · {o.paymentStatus === "paid" ? "paid" : "payment pending"}</p>
                </div>
                <p className="font-display font-bold tabular-nums">{formatINR(o.total)}</p>
                <ChevronRight className="size-4 text-white/40" />
              </Link>
            </li>
          ))}
        </ul>
      </Glass>
    </>
  );
}
