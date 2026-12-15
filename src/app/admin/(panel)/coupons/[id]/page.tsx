import Link from "next/link";
import { notFound } from "next/navigation";
import { Download } from "lucide-react";
import { can, requirePermission } from "@/features/admin/access";
import { PageHeader, Panel, Table, td, th } from "@/features/admin/components/AdminUI";
import { Badge } from "@/components/ui/Bits";
import { AssignForm, CouponForm, CouponStatusButtons, RemoveClaim } from "@/features/coupons/admin/Forms";
import { couponClaims, couponRedemptions, getCouponFull, qualifyPreview, salePlans } from "@/features/coupons/admin/queries";
import { describeCoupon } from "@/features/coupons/types";
import { formatINR } from "@/lib/format";

export const metadata = { title: "Coupon" };

export default async function CouponPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("coupons", "view");
  const { id } = await params;
  const c = await getCouponFull(Number(id));
  if (!c) notFound();
  const [plans, reds, claims, who, canEdit, canDelete, canExport] = await Promise.all([salePlans(), couponRedemptions(c.id), couponClaims(c.id), qualifyPreview(c), can("coupons", "edit"), can("coupons", "delete"), can("coupons", "export")]);
  return (
    <div>
      <PageHeader
        eyebrow="Coupon"
        title={c.code}
        description={`${c.title} — ${describeCoupon(c)}`}
        actions={
          <>
            <Badge tone={c.status === "active" ? "ok" : c.status === "paused" ? "warn" : "muted"}>{c.status}</Badge>
            {canEdit && <CouponStatusButtons c={c} canDelete={canDelete} />}
            <Link href="/admin/coupons" className="text-[13px] font-semibold text-muted hover:text-ink">← All coupons</Link>
          </>
        }
      />
      <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <div className="space-y-5">
          <Panel title="Settings">{canEdit ? <CouponForm c={c} plans={plans} /> : <p className="text-[13px] text-muted">You can view this coupon but not change it.</p>}</Panel>
        </div>
        <div className="space-y-5">
          <Panel title="Who would qualify">
            <ul className="space-y-3 text-[13px]" data-qualify>
              {who.map((w) => (
                <li key={w.role}>
                  <p className="font-semibold">{w.count.toLocaleString("en-IN")} {w.label}</p>
                  {w.sample.length > 0 && <p className="text-[12px] text-muted">e.g. {w.sample.join(", ")}</p>}
                </li>
              ))}
              {who.length === 0 && <li className="text-muted">Nobody matches yet — check the account types and where it works.</li>}
            </ul>
            <p className="mt-2 text-[11.5px] text-faint">Counts apply the account type, plan, state, first-purchase, private-list and per-person rules. Dates and minimum amounts are checked at checkout.</p>
          </Panel>
          {Number(c.claim_required) === 1 || canEdit ? (
            <Panel title={`Given to ${claims.length} ${claims.length === 1 ? "person" : "people"}`}>
              {canEdit && <AssignForm id={c.id} />}
              <ul className="mt-3 divide-y divide-line text-[13px]">
                {claims.map((k) => (
                  <li key={k.id} className="flex items-center justify-between gap-2 py-1.5">
                    <span>{k.who ?? `${k.user_role} #${k.user_id}`} <span className="text-[11.5px] text-faint">· {k.source} · {k.created_at.slice(0, 10)}</span></span>
                    {canEdit && <RemoveClaim id={k.id} couponId={c.id} />}
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}
        </div>
      </div>
      <h2 className="mb-2 mt-6 flex items-center gap-3 text-sm font-semibold">
        Recent redemptions ({c.used_count} used)
        {canExport && <Link href="/admin/coupons/export?what=redemptions" className="inline-flex items-center gap-1 text-[12px] font-semibold text-brand"><Download className="size-3" /> CSV</Link>}
      </h2>
      <Table head={<><th className={th}>Who</th><th className={th}>Where</th><th className={th}>Price</th><th className={th}>Discount</th><th className={th}>Status</th><th className={th}>When</th></>}>
        {reds.map((r) => (
          <tr key={r.id}>
            <td className={td}>{r.who ?? `${r.user_role} #${r.user_id}`}</td>
            <td className={td}><span className="text-[12px] text-muted">{r.scope} · {r.ref}</span></td>
            <td className={td}>{formatINR(r.base_amount)}</td>
            <td className={td}>{formatINR(r.discount)}</td>
            <td className={td}><Badge tone={r.status === "applied" ? "ok" : "warn"}>{r.status === "reserved" ? "in cart" : r.status}</Badge></td>
            <td className={td}><span className="text-[12px] text-muted">{(r.applied_at ?? r.created_at).slice(0, 16)}</span></td>
          </tr>
        ))}
        {reds.length === 0 && <tr><td className={`${td} text-muted`} colSpan={6}>Not used yet.</td></tr>}
      </Table>
    </div>
  );
}
