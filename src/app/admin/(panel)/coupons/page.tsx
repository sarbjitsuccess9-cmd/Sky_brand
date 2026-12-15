import Link from "next/link";
import { Download, Plus, Tag, TicketPercent, Users } from "lucide-react";
import { can, requirePermission } from "@/features/admin/access";
import { PageHeader, Pager, StatCard, Table, td, th, filterInput } from "@/features/admin/components/AdminUI";
import { AutoSubmitSelect } from "@/features/admin/components/ActionForm";
import { Badge, EmptyState } from "@/components/ui/Bits";
import { PAGE, listCoupons } from "@/features/coupons/admin/queries";
import { CouponTabs } from "@/features/coupons/admin/CouponTabs";
import { SCOPES, SCOPE_LABEL, describeCoupon, csv } from "@/features/coupons/types";
import { formatINR } from "@/lib/format";
import { one, query } from "@/lib/db";

export const metadata = { title: "Coupons" };
const TONE = { active: "ok", paused: "warn", archived: "muted" } as const;

export default async function CouponsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePermission("coupons", "view");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const [{ rows, total }, canEdit, canExport, stats] = await Promise.all([
    listCoupons({ q: sp.q, status: sp.status, scope: sp.scope, campaign: sp.campaign, batch: Number(sp.batch) || undefined, page }),
    can("coupons", "edit"),
    can("coupons", "export"),
    one<{ active: number; used: number; given: number; auto: number }>("SELECT (SELECT COUNT(*) FROM sky_coupons WHERE deleted_at IS NULL AND status='active') AS active, (SELECT COUNT(*) FROM sky_coupon_redemptions WHERE status='applied') AS used, (SELECT COALESCE(SUM(discount),0) FROM sky_coupon_redemptions WHERE status='applied') AS given, (SELECT COUNT(*) FROM sky_coupons WHERE deleted_at IS NULL AND status='active' AND auto_apply=1) AS auto"),
  ]);
  const batches = await query<{ id: number; label: string; n: number }>("SELECT b.id, b.name AS label, (SELECT COUNT(*) FROM sky_coupons c WHERE c.batch_id = b.id AND c.deleted_at IS NULL) AS n FROM sky_coupon_batches b ORDER BY b.id DESC LIMIT 8");
  const qs = new URLSearchParams(Object.entries({ q: sp.q, status: sp.status, scope: sp.scope, batch: sp.batch }).filter(([, v]) => v) as [string, string][]).toString();
  return (
    <div>
      <PageHeader
        title="Coupons"
        description="Percent, flat, free days and free upgrades — for plans, renewals, shop orders, courses, webinars and ad credit. Every price is checked again on the server."
        actions={
          <>
            {canExport && <Link href={`/admin/coupons/export?${qs}`} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-white px-4 text-[13px] font-semibold hover:border-ink"><Download className="size-3.5" /> Export CSV</Link>}
            {canEdit && <Link href="/admin/coupons/new" className="inline-flex h-9 items-center gap-1.5 rounded-full bg-brand px-4 text-[13px] font-semibold text-white hover:bg-brand-600"><Plus className="size-3.5" /> New coupon</Link>}
          </>
        }
      />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Active coupons" value={stats?.active ?? 0} icon={<Tag className="size-4" />} />
        <StatCard label="Auto-apply campaigns" value={stats?.auto ?? 0} icon={<TicketPercent className="size-4" />} tone="dark" />
        <StatCard label="Redemptions" value={stats?.used ?? 0} icon={<Users className="size-4" />} tone="ok" />
        <StatCard label="Discount given" value={formatINR(stats?.given ?? 0)} tone="warn" />
      </div>
      <CouponTabs active="coupons" />
      {batches.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 text-[13px]">
          <span className="font-semibold text-muted">Bulk batches</span>
          {batches.map((b) => (
            <span key={b.id} className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 ${String(b.id) === sp.batch ? "border-ink bg-ink text-white" : "border-line bg-white"}`}>
              <Link href={`/admin/coupons?batch=${b.id}`} className="font-medium">{b.label} · {b.n}</Link>
              {canExport && <Link href={`/admin/coupons/export?batch=${b.id}`} aria-label={`Download batch ${b.label} as CSV`} className="opacity-70 hover:opacity-100"><Download className="size-3" /></Link>}
            </span>
          ))}
        </div>
      )}
      <form className="mb-3 flex flex-wrap items-center gap-2">
        <input name="q" defaultValue={sp.q} placeholder="Code, name or campaign…" className={`${filterInput} w-full sm:w-64`} />
        <AutoSubmitSelect name="status" defaultValue={sp.status ?? ""} aria-label="Status"><option value="">Any status</option><option value="active">Active</option><option value="paused">Paused</option><option value="archived">Archived</option></AutoSubmitSelect>
        <AutoSubmitSelect name="scope" defaultValue={sp.scope ?? ""} aria-label="Where"><option value="">Anywhere</option>{SCOPES.map((s) => <option key={s} value={s}>{SCOPE_LABEL[s]}</option>)}</AutoSubmitSelect>
        <button className="h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-white">Search</button>
        {(sp.q || sp.status || sp.scope || sp.batch) && <Link href="/admin/coupons" className="text-[13px] font-medium text-muted hover:text-ink">Clear</Link>}
      </form>
      {rows.length === 0 ? (
        <EmptyState title="No coupons yet" body="Make your first one — a code people type, or an auto-apply campaign." />
      ) : (
        <Table head={<><th className={th}>Code</th><th className={th}>What it does</th><th className={th}>Where</th><th className={th}>Used</th><th className={th}>Discount given</th><th className={th}>Ends</th><th className={th}>Status</th></>}>
          {rows.map((c) => (
            <tr key={c.id} className="hover:bg-mist/40">
              <td className={td}>
                <Link href={`/admin/coupons/${c.id}`} className="font-mono text-[13px] font-semibold text-brand hover:underline">{c.code}</Link>
                <p className="max-w-[220px] truncate text-[12px] text-muted">{c.title}</p>
                <div className="mt-0.5 flex flex-wrap gap-1">{c.auto_apply ? <Badge tone="dark">Auto</Badge> : null}{c.claim_required ? <Badge tone="brand">Private</Badge> : null}{c.stackable ? <Badge tone="muted">Stacks</Badge> : null}{c.owner_role ? <Badge tone="brand">Referral</Badge> : null}</div>
              </td>
              <td className={td}>{describeCoupon(c)}{Number(c.min_amount) > 0 && <p className="text-[12px] text-muted">min {formatINR(c.min_amount)}</p>}</td>
              <td className={td}><span className="text-[12px] text-muted">{csv(c.scopes).map((s) => SCOPE_LABEL[s as keyof typeof SCOPE_LABEL] ?? s).join(", ")}</span></td>
              <td className={td}>{c.applied}{c.usage_limit ? ` / ${c.usage_limit}` : ""}</td>
              <td className={td}>{formatINR(c.given)}</td>
              <td className={td}><span className="text-[12px] text-muted">{c.expires_at ? c.expires_at.slice(0, 10) : "—"}</span></td>
              <td className={td}><Badge tone={TONE[c.status]}>{c.status}</Badge></td>
            </tr>
          ))}
        </Table>
      )}
      <Pager page={page} total={total} pageSize={PAGE} basePath="/admin/coupons" params={{ q: sp.q, status: sp.status, scope: sp.scope, batch: sp.batch }} />
    </div>
  );
}
