import Link from "next/link";
import { cn } from "@/lib/utils";
import { formatINR } from "@/lib/format";
import { getSeller } from "@/features/seller/identity";
import { categorySplit, orderStatusCounts, paymentSplit, periodTotals, productPerformance, repeatCustomers, revenueSeries, weekdaySales } from "@/features/seller/queries";
import { statusLabel } from "@/features/orders/status";
import { Card, PageHeader, Stat, Table, Thumb } from "@/features/seller/ui/kit";
import { AreaChart } from "@/features/seller/ui/AreaChart";
import { BarList, Columns, Donut } from "@/features/seller/ui/charts";

export const metadata = { title: "Analytics" };

export default async function SellerAnalytics({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const sp = await searchParams;
  const days = [7, 30, 90].includes(Number(sp.days)) ? Number(sp.days) : 30;
  const seller = await getSeller();
  const [t, series, wd, cats, pay, status, perf, rep] = await Promise.all([
    periodTotals(seller, days),
    revenueSeries(seller, days),
    weekdaySales(seller, 90),
    categorySplit(seller, days),
    paymentSplit(seller, days),
    orderStatusCounts(seller),
    productPerformance(seller, days, 10),
    repeatCustomers(seller),
  ]);
  return (
    <>
      <PageHeader
        eyebrow="Reports"
        title="Analytics"
        subtitle="Where your money comes from, what sells, and when."
        actions={
          <nav className="flex gap-1.5">
            {[7, 30, 90].map((d) => (
              <Link key={d} href={`/seller/analytics?days=${d}`} className={cn("ph-btn ph-btn-sm", d === days ? "ph-btn-primary" : "ph-btn-phoenix")}>{d} days</Link>
            ))}
          </nav>
        }
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Revenue" value={formatINR(t.rev)} delta={t.revDelta} hint={`vs previous ${days} days`} />
        <Stat label="Orders" value={t.orders} delta={t.ordersDelta} tone="success" />
        <Stat label="Avg order value" value={formatINR(t.aov)} tone="info" />
        <Stat label="Repeat buyers" value={`${rep.customers ? Math.round((rep.repeat / rep.customers) * 100) : 0}%`} hint={`${rep.repeat} of ${rep.customers}`} tone="warning" />
      </div>
      <Card className="mt-4" title="Revenue over time" subtitle={`Last ${days} days`}><AreaChart data={series} /></Card>
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card title="Best days to sell" subtitle="Revenue by weekday · 90 days"><Columns rows={wd} /></Card>
        <Card title="By category">{cats.length ? <Donut parts={cats} center={<span className="ph-strong text-[13px] font-extrabold">{cats.length}<br /><span className="ph-muted text-[10px] font-bold">categories</span></span>} /> : <p className="ph-muted text-[13px]">No sales yet.</p>}</Card>
        <Card title="How buyers pay">{pay.length ? <Donut parts={pay} /> : <p className="ph-muted text-[13px]">No orders yet.</p>}</Card>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card title="Product performance" subtitle="Views, units and revenue per product">
          <Table>
            <thead><tr><th>Product</th><th>Views</th><th>Units</th><th>Conversion</th><th className="text-right">Revenue</th></tr></thead>
            <tbody>
              {perf.map((p) => (
                <tr key={p.id}>
                  <td><Link href={`/seller/products/${p.id}`} className="flex items-center gap-2.5"><Thumb src={p.image_path} size={36} /><span className="ph-strong max-w-[14rem] truncate font-bold">{p.name}</span></Link></td>
                  <td className="tabular-nums">{Number(p.total_views).toLocaleString("en-IN")}</td>
                  <td className="tabular-nums">{Number(p.units)}</td>
                  <td className="tabular-nums">{Number(p.total_views) ? ((Number(p.units) / Number(p.total_views)) * 100).toFixed(1) : "0.0"}%</td>
                  <td className="ph-strong text-right font-extrabold tabular-nums">{formatINR(p.revenue)}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
        <Card title="Orders by status" subtitle="All time">
          <BarList money={false} rows={Object.entries(status).map(([k, n]) => ({ label: statusLabel(Number(k)), value: n }))} />
        </Card>
      </div>
    </>
  );
}
