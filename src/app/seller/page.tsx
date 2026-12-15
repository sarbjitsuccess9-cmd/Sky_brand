import Link from "next/link";
import { AdSlot } from "@/features/ads/components/AdSlot";
import { AlertTriangle, Boxes, IndianRupee, MessageSquareReply, Plus, ShoppingBag, Star, Undo2 } from "lucide-react";
import { formatINR } from "@/lib/format";
import { getSeller } from "@/features/seller/identity";
import {
  inventorySummary,
  listOrders,
  periodTotals,
  productPerformance,
  ratingSummary,
  revenueSeries,
  shellCounts,
} from "@/features/seller/queries";
import { Card, EmptyState, LinkBtn, PageHeader, Stat } from "@/features/seller/ui/kit";
import { AreaChart } from "@/features/seller/ui/AreaChart";
import { BarList } from "@/features/seller/ui/charts";
import { OrdersTable } from "@/features/seller/components/OrderBits";
import { ProductGrid } from "@/features/seller/components/ProductGrid";
import { BecomeInfluencerBanner } from "@/features/influencers/components/BecomeInfluencerBanner";
import { MarketCard } from "@/features/market/components/MarketCard";

export const metadata = { title: "Overview" };

function greeting() {
  const h = Number(new Intl.DateTimeFormat("en-IN", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }).format(new Date()));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export default async function SellerOverview() {
  const seller = await getSeller();
  const [totals, series, inv, rating, recent, perf, counts] = await Promise.all([
    periodTotals(seller, 30),
    revenueSeries(seller, 30),
    inventorySummary(seller),
    ratingSummary(seller),
    listOrders(seller, { limit: 6 }),
    productPerformance(seller, 30, 8),
    shellCounts(seller),
  ]);
  const weekly = Array.from({ length: 6 }, (_, i) => series.slice(i * 5, i * 5 + 5).reduce((s, d) => s + d.value, 0));
  const weeklyOrders = Array.from({ length: 6 }, (_, i) => series.slice(i * 5, i * 5 + 5).reduce((s, d) => s + d.orders, 0));
  const attention = [
    { n: counts.pendingOrders, label: "orders waiting to be confirmed", href: "/seller/orders?status=0", icon: ShoppingBag, tone: "warning" },
    { n: inv.low + inv.out, label: "products low or out of stock", href: "/seller/inventory?filter=low", icon: AlertTriangle, tone: "danger" },
    { n: counts.openReturns, label: "return requests to review", href: "/seller/returns", icon: Undo2, tone: "info" },
    { n: counts.unreplied, label: "reviews without your reply", href: "/seller/reviews?filter=unreplied", icon: MessageSquareReply, tone: "primary" },
  ].filter((a) => a.n > 0);

  return (
    <>
      <PageHeader
        eyebrow={`Seller Hub · ${seller.shop}`}
        title={`${greeting()}, ${seller.name.split(" ")[0]}`}
        subtitle="Here is how your store is doing this month — and what needs you today."
        actions={
          <>
            <LinkBtn href="/seller/orders" variant="phoenix">
              <ShoppingBag className="size-4" /> Orders
            </LinkBtn>
            <LinkBtn href="/seller/products/new">
              <Plus className="size-4" /> Add product
            </LinkBtn>
          </>
        }
      />
      <AdSlot slot="panel_seller" className="mb-5" />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat label="Revenue · 30 days" value={formatINR(totals.rev)} delta={totals.revDelta} hint="vs last 30 days" icon={<IndianRupee className="size-5" />} spark={weekly} />
        <Stat label="Orders · 30 days" value={totals.orders} delta={totals.ordersDelta} hint={`avg ${formatINR(totals.aov)}`} icon={<ShoppingBag className="size-5" />} tone="success" spark={weeklyOrders} />
        <Stat
          label="Inventory"
          value={inv.units.toLocaleString("en-IN")}
          hint={`${inv.live}/${inv.products} live · ${formatINR(inv.value)} value`}
          icon={<Boxes className="size-5" />}
          tone={inv.low + inv.out > 0 ? "warning" : "info"}
        />
        <Stat
          label="Rating"
          value={rating.count ? `${rating.avg.toFixed(1)} ★` : "—"}
          hint={`${rating.count} review${rating.count === 1 ? "" : "s"}`}
          icon={<Star className="size-5" />}
          tone="warning"
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <Card title="Revenue" subtitle="Last 30 days · cancelled and returned orders excluded" action={<LinkBtn href="/seller/analytics" variant="ghost" size="sm">Full analytics</LinkBtn>}>
          <AreaChart data={series} />
        </Card>
        <Card title="Needs you today" subtitle={attention.length ? "Clear these to keep buyers happy" : undefined}>
          {attention.length === 0 ? (
            <EmptyState icon={<Star className="size-6" />} title="All clear" body="No pending orders, stock alerts or returns. Great work." />
          ) : (
            <ul className="space-y-2">
              {attention.map((a) => (
                <li key={a.href}>
                  <Link href={a.href} className="ph-hover flex items-center gap-3 rounded-2xl p-2.5">
                    <span className="grid size-10 shrink-0 place-items-center rounded-2xl" style={{ background: `rgba(var(--phoenix-${a.tone}-rgb), .12)`, color: `var(--phoenix-${a.tone})` }}>
                      <a.icon className="size-5" />
                    </span>
                    <span className="text-[13px]">
                      <span className="ph-strong block text-[18px] font-extrabold leading-none tabular-nums">{a.n}</span>
                      <span className="ph-muted">{a.label}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <MarketCard panel="seller" tone="seller" className="mt-4" />

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-1 2xl:grid-cols-[minmax(0,1fr)_340px]">
        <Card title="Recent orders" action={<LinkBtn href="/seller/orders" variant="ghost" size="sm">See all</LinkBtn>}>
          {recent.length ? <OrdersTable orders={recent} /> : <EmptyState icon={<ShoppingBag className="size-6" />} title="No orders yet" body="Share your products — your first order will show up here." />}
        </Card>
        <Card title="Revenue by product" subtitle="Last 30 days">
          {perf.some((p) => Number(p.revenue) > 0) ? (
            <BarList rows={perf.filter((p) => Number(p.revenue) > 0).slice(0, 6).map((p) => ({ label: p.name, value: Number(p.revenue), hint: `${Number(p.units)} units` }))} />
          ) : (
            <p className="ph-muted text-[13px]">Sales will appear here product by product.</p>
          )}
        </Card>
      </div>

      <Card className="mt-4" title="Your products" subtitle="Best sellers first" action={<LinkBtn href="/seller/products" variant="ghost" size="sm">Manage products</LinkBtn>}>
        {perf.length ? (
          <ProductGrid products={perf} threshold={inv.threshold} />
        ) : (
          <EmptyState
            icon={<Boxes className="size-6" />}
            title="Add your first product"
            body="Photos, price and stock — it takes two minutes."
            action={<LinkBtn href="/seller/products/new"><Plus className="size-4" /> Add product</LinkBtn>}
          />
        )}
      </Card>
      <BecomeInfluencerBanner variant="panel" href="/influencers/apply" className="mt-5" />
    </>
  );
}
