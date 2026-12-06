import Link from "next/link";
import { Search, ShoppingBag } from "lucide-react";
import { getEngine } from "@/features/engine/shared/context";
import { OrderStatusBadge, PageHeader, Panel, td, th } from "@/features/engine/shared/ui";
import { listMyOrders, orderStatusCounts } from "@/features/engine/orders/queries";
import { ORDER_STATUS } from "@/features/orders/status";
import { EmptyState, Img } from "@/components/ui/Bits";
import { formatDate, formatINR, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { billedMap } from "@/features/invoicing/orders";

export const metadata = { title: "Orders" };

const TABS: { v: string; label: string; statuses: number[] | null }[] = [
  { v: "all", label: "All", statuses: null },
  { v: "0", label: "New", statuses: [0] },
  { v: "1", label: "Confirmed", statuses: [1] },
  { v: "2", label: "Packed", statuses: [2] },
  { v: "3", label: "Shipped", statuses: [3] },
  { v: "4", label: "Delivered", statuses: [4] },
  { v: "5", label: "Cancelled", statuses: [5] },
  { v: "6", label: "Returned", statuses: [6] },
];

export default async function OrdersPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { me } = await getEngine();
  const tab = TABS.find((t) => t.v === sp.status) ?? TABS[0]!;
  const [orders, counts] = await Promise.all([
    listMyOrders(me.id, { status: tab.statuses ? tab.statuses[0] : null, search: sp.q, limit: 100 }),
    orderStatusCounts(me.id),
  ]);
  const billed = await billedMap({ role: "entrepreneur", id: me.id }, orders.map((o) => o.id));
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const href = (v: string) => `/engine/orders?${new URLSearchParams({ ...(v !== "all" ? { status: v } : {}), ...(sp.q ? { q: sp.q } : {}) })}`;

  return (
    <>
      <PageHeader eyebrow="Run · Orders" title="Orders" description="Every order that includes your products — from your storefront and the Sky marketplace." />
      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "To confirm", n: counts[0] ?? 0, tone: "text-warn" },
          { label: "To pack & ship", n: (counts[1] ?? 0) + (counts[2] ?? 0), tone: "text-brand" },
          { label: "On the way", n: counts[3] ?? 0, tone: "text-glow" },
          { label: "Delivered", n: counts[4] ?? 0, tone: "text-ok" },
        ].map((k) => (
          <div key={k.label} className="rounded-2xl border border-line bg-white p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-faint">{k.label}</p>
            <p className={cn("mt-1 font-display text-2xl font-bold tabular-nums", k.tone)}>{k.n}</p>
          </div>
        ))}
      </div>
      <Panel bodyClass="p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4">
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
            {TABS.map((t) => {
              const n = t.statuses ? (counts[t.statuses[0]!] ?? 0) : total;
              return (
                <Link key={t.v} href={href(t.v)} className={cn("flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition", tab.v === t.v ? "bg-ink text-white" : "bg-mist text-muted hover:text-ink")}>
                  {t.label} <span className={cn("rounded-full px-1.5 text-[11px]", tab.v === t.v ? "bg-white/20" : "bg-white")}>{n}</span>
                </Link>
              );
            })}
          </div>
          <form className="flex h-10 w-full items-center gap-2 rounded-full border border-line bg-mist px-3.5 sm:w-72">
            {tab.v !== "all" && <input type="hidden" name="status" value={tab.v} />}
            <Search className="size-4 text-faint" />
            <input name="q" defaultValue={sp.q} placeholder="Order code or customer" className="h-full flex-1 bg-transparent text-sm outline-none" />
          </form>
        </div>
        {orders.length === 0 ? (
          <div className="p-5">
            <EmptyState icon={<ShoppingBag className="size-5" />} title={sp.q ? "No orders match that search" : `No ${tab.label.toLowerCase()} orders`} body="When customers buy your products, their orders show up here instantly." />
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto px-5 md:block">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-line">
                    <th className={th}>Order</th>
                    <th className={th}>Items</th>
                    <th className={th}>Customer</th>
                    <th className={th}>Payment</th>
                    <th className={th}>Status</th>
                    <th className={cn(th, "text-right")}>Your amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {orders.map((o) => (
                    <tr key={o.id} className="group transition hover:bg-mist/50">
                      <td className={td}>
                        <Link href={`/engine/orders/${o.code}`} className="font-mono text-[13px] font-semibold group-hover:text-brand">{o.code}</Link>
                        <p className="text-[12px] text-faint">{formatDate(o.date_created, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</p>
                        {billed.get(o.id) ? <Link href={`/engine/invoices/${billed.get(o.id)!.invoiceId}`} className="mt-1 inline-block rounded-full bg-brand/10 px-2 py-0.5 text-[11px] font-semibold text-brand">{billed.get(o.id)!.status === "issued" ? "Billed" : "Bill draft"}</Link> : null}
                      </td>
                      <td className={cn(td, "max-w-[280px]")}>
                        <Link href={`/engine/orders/${o.code}`} className="flex items-center gap-2.5">
                          <Img src={o.image ?? ""} alt="" className="size-10 shrink-0 rounded-lg bg-mist" />
                          <span className="truncate">{o.first_item}{o.my_items > 1 ? ` +${o.my_items - 1} more` : ""}</span>
                        </Link>
                      </td>
                      <td className={td}>{o.customer_name}</td>
                      <td className={cn(td, "uppercase text-muted")}>
                        {o.payment_method} · <span className={o.payment_status === "paid" ? "text-ok" : "text-warn"}>{o.payment_status}</span>
                      </td>
                      <td className={td}><OrderStatusBadge status={o.status} /></td>
                      <td className={cn(td, "text-right font-semibold tabular-nums")}>{formatINR(o.my_total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="divide-y divide-line md:hidden">
              {orders.map((o) => (
                <li key={o.id}>
                  <Link href={`/engine/orders/${o.code}`} className="flex items-center gap-3 p-4">
                    <Img src={o.image ?? ""} alt="" className="size-12 shrink-0 rounded-xl bg-mist" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-semibold">{o.first_item}</p>
                      <p className="truncate text-[12px] text-muted">{o.code} · {o.customer_name} · {timeAgo(o.date_created)}{billed.get(o.id)?.status === "issued" ? " · Billed" : ""}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-[14px] font-semibold tabular-nums">{formatINR(o.my_total)}</p>
                      <OrderStatusBadge status={o.status} />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </Panel>
      <p className="mt-3 text-[12px] text-faint">Status codes: {Object.values(ORDER_STATUS).map((s) => s.label).join(" → ")}</p>
    </>
  );
}
