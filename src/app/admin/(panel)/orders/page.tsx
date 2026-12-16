import Link from "next/link";
import { ShoppingCart } from "lucide-react";
import { listAdminOrders, orderStatusCounts, pageOf, PAGE_SIZE } from "@/features/admin/queries";
import { LinkTabs, PageHeader, Pager, Table, filterInput, td, th } from "@/features/admin/components/AdminUI";
import { AutoSubmitSelect } from "@/features/admin/components/ActionForm";
import { Badge, EmptyState } from "@/components/ui/Bits";
import { ORDER_STATUS, statusLabel, statusTone } from "@/features/orders/status";
import { formatDate, formatINR, timeAgo } from "@/lib/format";

export const metadata = { title: "Orders" };

export default async function OrdersPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const page = pageOf(sp.page);
  const [{ rows, total }, counts] = await Promise.all([listAdminOrders({ q: sp.q, status: sp.status, source: sp.source, page }), orderStatusCounts()]);
  const all = Object.values(counts).reduce((a, b) => a + b, 0);
  const keep = (extra: Record<string, string>) => {
    const p = new URLSearchParams();
    if (sp.q) p.set("q", sp.q);
    if (sp.source) p.set("source", sp.source);
    for (const [k, v] of Object.entries(extra)) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `/admin/orders?${s}` : "/admin/orders";
  };

  return (
    <div>
      <PageHeader title="Orders" description="Every order across Sky house stock and entrepreneur storefronts." />
      <LinkTabs
        active={sp.status ?? "all"}
        items={[
          { key: "all", label: "All", href: keep({}), count: all },
          ...Object.entries(ORDER_STATUS).map(([code, s]) => ({ key: code, label: s.label, href: keep({ status: code }), count: counts[code] ?? 0 })),
        ]}
      />
      <form className="mb-3 flex flex-wrap items-center gap-2">
        {sp.status && <input type="hidden" name="status" value={sp.status} />}
        <input name="q" defaultValue={sp.q} placeholder="Order code, customer, email, phone, tracking…" className={`${filterInput} w-full sm:w-80`} />
        <AutoSubmitSelect name="source" defaultValue={sp.source ?? ""} aria-label="Source">
          <option value="">All sources</option>
          <option value="storefront">Entrepreneur storefronts</option>
          <option value="marketplace">Sky marketplace</option>
        </AutoSubmitSelect>
        <button className="h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-white">Search</button>
      </form>

      {rows.length === 0 ? (
        <EmptyState character="think" icon={<ShoppingCart className="size-5" />} title="No orders match" body="Try another status or search." />
      ) : (
        <Table
          head={
            <>
              <th className={th}>Order</th>
              <th className={th}>Customer</th>
              <th className={th}>Store</th>
              <th className={`${th} text-right`}>Items</th>
              <th className={`${th} text-right`}>Total</th>
              <th className={th}>Payment</th>
              <th className={th}>Status</th>
              <th className={th}>Placed</th>
            </>
          }
        >
          {rows.map((o) => (
            <tr key={o.id} className="hover:bg-mist/50">
              <td className={td}>
                <Link href={`/admin/orders/${o.id}`} className="font-mono font-semibold text-brand hover:underline">
                  {o.code}
                </Link>
              </td>
              <td className={td}>
                <p className="font-medium">{o.customer_name ?? "Guest"}</p>
                <p className="text-[12px] text-muted">{o.customer_mobile ?? o.customer_email ?? ""}</p>
              </td>
              <td className={td}>{o.store_name ?? <span className="text-brand">Sky marketplace</span>}</td>
              <td className={`${td} text-right tabular-nums`}>{o.items}</td>
              <td className={`${td} text-right font-semibold tabular-nums`}>{formatINR(o.total_amount)}</td>
              <td className={td}>
                <span className="uppercase text-[11px] font-semibold text-muted">{o.payment_method ?? "—"}</span>
                <span className={`ml-1.5 text-[11px] font-semibold ${o.payment_status === "paid" ? "text-ok" : "text-warn"}`}>{o.payment_status}</span>
              </td>
              <td className={td}>
                <Badge tone={statusTone(o.status)}>{statusLabel(o.status)}</Badge>
              </td>
              <td className={`${td} whitespace-nowrap text-muted`} title={formatDate(o.date_created)}>
                {timeAgo(o.date_created)}
              </td>
            </tr>
          ))}
        </Table>
      )}
      <Pager page={page} total={total} pageSize={PAGE_SIZE} basePath="/admin/orders" params={sp} />
    </div>
  );
}
