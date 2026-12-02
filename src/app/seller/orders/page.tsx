import Link from "next/link";
import { Search, ShoppingBag } from "lucide-react";
import { cn } from "@/lib/utils";
import { ORDER_STATUS } from "@/features/orders/status";
import { getSeller } from "@/features/seller/identity";
import { listOrders, orderStatusCounts } from "@/features/seller/queries";
import { Card, EmptyState, PageHeader } from "@/features/seller/ui/kit";
import { OrdersTable } from "@/features/seller/components/OrderBits";

export const metadata = { title: "Orders" };

export default async function SellerOrders({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; page?: string }> }) {
  const sp = await searchParams;
  const seller = await getSeller();
  const status = sp.status !== undefined && sp.status !== "" && !Number.isNaN(Number(sp.status)) ? Number(sp.status) : null;
  const q = (sp.q ?? "").slice(0, 80);
  const page = Math.max(1, Number(sp.page) || 1);
  const [orders, counts] = await Promise.all([listOrders(seller, { status, q, limit: 30, offset: (page - 1) * 30 }), orderStatusCounts(seller)]);
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const href = (s: number | null, p = 1) => `/seller/orders?${new URLSearchParams({ ...(s !== null ? { status: String(s) } : {}), ...(q ? { q } : {}), ...(p > 1 ? { page: String(p) } : {}) })}`;

  return (
    <>
      <PageHeader eyebrow="Sales" title="Orders" subtitle="Confirm, pack and ship — buyers see every step in their order timeline." />
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav className="flex flex-wrap gap-1.5" aria-label="Filter by status">
            <Link href={href(null)} className={cn("ph-btn ph-btn-sm", status === null ? "ph-btn-primary" : "ph-btn-phoenix")}>
              All <span className="opacity-70">{total}</span>
            </Link>
            {Object.entries(ORDER_STATUS).map(([k, v]) => (
              <Link key={k} href={href(Number(k))} className={cn("ph-btn ph-btn-sm", status === Number(k) ? "ph-btn-primary" : "ph-btn-phoenix")}>
                {v.label} <span className="opacity-70">{counts[Number(k)] ?? 0}</span>
              </Link>
            ))}
          </nav>
          <form className="relative w-full sm:w-72">
            {status !== null && <input type="hidden" name="status" value={status} />}
            <Search className="ph-faint pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2" />
            <input name="q" defaultValue={q} className="ph-input !pl-9" placeholder="Order code, buyer or product" aria-label="Search orders" />
          </form>
        </div>
        <div className="mt-4">
          {orders.length ? (
            <OrdersTable orders={orders} />
          ) : (
            <EmptyState icon={<ShoppingBag className="size-6" />} title="No orders here" body={q || status !== null ? "Try another filter." : "When buyers order your products they'll appear here."} />
          )}
        </div>
        {(page > 1 || orders.length === 30) && (
          <div className="mt-4 flex justify-between">
            {page > 1 ? <Link href={href(status, page - 1)} className="ph-btn ph-btn-phoenix ph-btn-sm">← Newer</Link> : <span />}
            {orders.length === 30 && <Link href={href(status, page + 1)} className="ph-btn ph-btn-phoenix ph-btn-sm">Older →</Link>}
          </div>
        )}
      </Card>
    </>
  );
}
