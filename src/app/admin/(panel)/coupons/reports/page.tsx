import { Download } from "lucide-react";
import Link from "next/link";
import { can, requirePermission } from "@/features/admin/access";
import { PageHeader, Panel, StatCard, Table, td, th } from "@/features/admin/components/AdminUI";
import { HBarList, LineSeriesChart } from "@/features/admin/components/Charts";
import { CouponTabs } from "@/features/coupons/admin/CouponTabs";
import { reportData } from "@/features/coupons/admin/queries";
import { SCOPE_LABEL } from "@/features/coupons/types";
import { formatINR } from "@/lib/format";

export const metadata = { title: "Coupon reports" };
const RANGES = [7, 30, 90, 365];

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  await requirePermission("coupons", "view");
  const sp = await searchParams;
  const days = RANGES.includes(Number(sp.days)) ? Number(sp.days) : 30;
  const [r, canExport] = await Promise.all([reportData(days), can("coupons", "export")]);
  const t = r.totals ?? { n: 0, discount: 0, net: 0, base: 0 };
  const a = r.attempts ?? { n: 0, ok: 0 };
  return (
    <div>
      <PageHeader title="Coupon reports" description="Redemptions, revenue, discount given, A/B campaigns, referral earnings and fraud signals." actions={canExport ? <Link href="/admin/coupons/export?what=redemptions" className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-white px-4 text-[13px] font-semibold hover:border-ink"><Download className="size-3.5" /> Redemptions CSV</Link> : undefined} />
      <CouponTabs active="reports" />
      <div className="mb-4 flex gap-1.5 text-[13px]">
        {RANGES.map((d) => <Link key={d} href={`/admin/coupons/reports?days=${d}`} className={`rounded-full px-3 py-1 font-semibold ${d === days ? "bg-ink text-white" : "bg-white text-muted ring-1 ring-line"}`}>{d === 365 ? "1 year" : `${d} days`}</Link>)}
      </div>
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Redemptions" value={t.n} hint={`${r.active} coupons active`} tone="ok" />
        <StatCard label="Revenue after discount" value={formatINR(t.net)} hint={`before GST · list price ${formatINR(t.base)}`} tone="brand" />
        <StatCard label="Discount given" value={formatINR(t.discount)} hint={t.base > 0 ? `${((t.discount / t.base) * 100).toFixed(1)}% of list price` : undefined} tone="warn" />
        <StatCard label="Tries that worked" value={a.n ? `${Math.round((Number(a.ok) / a.n) * 100)}%` : "—"} hint={`${a.n} code entries`} tone="dark" />
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Redemptions per day">
          {r.daily.length ? <LineSeriesChart labels={r.daily.map((d) => d.d.slice(5))} series={[{ name: "Redemptions", values: r.daily.map((d) => Number(d.n)) }]} /> : <p className="text-[13px] text-muted">No redemptions in this range.</p>}
        </Panel>
        <Panel title="Top coupons">
          <HBarList items={r.byCoupon.map((c) => ({ label: c.code, value: Number(c.n), sub: `${formatINR(c.discount)} off · ${formatINR(c.net)} revenue` }))} />
        </Panel>
        <Panel title="By where it was used">
          <HBarList items={r.byScope.map((c) => ({ label: SCOPE_LABEL[c.scope as keyof typeof SCOPE_LABEL] ?? c.scope, value: Number(c.n), sub: formatINR(c.discount) }))} />
        </Panel>
        <Panel title="Fraud watch (3+ failed tries)">
          {r.fraud.length ? <ul className="space-y-1 text-[13px]">{r.fraud.map((f) => <li key={f.who} className="flex justify-between"><span>{f.who}</span><span className="text-sale">{f.failed} failed of {f.n}</span></li>)}</ul> : <p className="text-[13px] text-muted">Nothing suspicious.</p>}
        </Panel>
      </div>
      <h2 className="mb-2 mt-6 text-sm font-semibold">A/B campaigns</h2>
      <Table head={<><th className={th}>Campaign</th><th className={th}>Variant</th><th className={th}>Coupons</th><th className={th}>Codes accepted</th><th className={th}>Redeemed</th><th className={th}>Discount</th><th className={th}>Revenue</th></>}>
        {r.ab.map((x, i) => (
          <tr key={i}><td className={td}>{x.campaign}</td><td className={td}>{x.variant ?? "—"}</td><td className={td}>{x.coupons}</td><td className={td}>{x.tried}</td><td className={td}>{x.redeemed}{Number(x.tried) > 0 && <span className="text-[12px] text-muted"> ({Math.round((Number(x.redeemed) / Number(x.tried)) * 100)}%)</span>}</td><td className={td}>{formatINR(x.discount)}</td><td className={td}>{formatINR(x.net)}</td></tr>
        ))}
        {r.ab.length === 0 && <tr><td className={`${td} text-muted`} colSpan={7}>Give coupons a campaign and variant (A / B) to compare them here.</td></tr>}
      </Table>
      <h2 className="mb-2 mt-6 text-sm font-semibold">Referral &amp; affiliate coupons</h2>
      <Table head={<><th className={th}>Owner</th><th className={th}>Coupon</th><th className={th}>Redemptions</th><th className={th}>Commission earned</th></>}>
        {r.owners.map((o) => <tr key={`${o.owner_role}${o.owner_id}`}><td className={td}>{o.owner_role} #{o.owner_id}</td><td className={td}>{o.code}</td><td className={td}>{o.n}</td><td className={td}>{formatINR(o.commission)}</td></tr>)}
        {r.owners.length === 0 && <tr><td className={`${td} text-muted`} colSpan={4}>No referral coupons used yet. Set an owner and commission % on a coupon to track earnings.</td></tr>}
      </Table>
    </div>
  );
}
