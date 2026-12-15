import Link from "next/link";
import { can, requirePermission } from "@/features/admin/access";
import { PageHeader, Pager, Panel, Table, td, th } from "@/features/admin/components/AdminUI";
import { Badge } from "@/components/ui/Bits";
import { CouponTabs } from "@/features/coupons/admin/CouponTabs";
import { GrantForm, GrantRowActions } from "@/features/coupons/admin/Forms";
import { PAGE, listGrants, salePlans, trialAccounts } from "@/features/coupons/admin/queries";

export const metadata = { title: "Grants & trials" };
const TONE = { active: "ok", ended: "muted", revoked: "sale", converted: "brand" } as const;

export default async function GrantsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePermission("coupons", "view");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const [{ rows, total }, plans, trials, canEdit, canDelete] = await Promise.all([listGrants({ status: sp.status, page }), salePlans(), trialAccounts(), can("coupons", "edit"), can("coupons", "delete")]);
  return (
    <div>
      <PageHeader title="Grants & trials" description="Who is on a plan they didn't pay for — a sign-up trial, free months or a grant — and when it ends." />
      <CouponTabs active="grants" />
      {canEdit && <Panel title="Grant a plan by hand" className="mb-5"><GrantForm plans={plans} /></Panel>}
      <div className="mb-3 flex gap-1.5 text-[13px]">
        {["", "active", "ended", "converted", "revoked"].map((s) => (
          <Link key={s} href={s ? `/admin/coupons/grants?status=${s}` : "/admin/coupons/grants"} className={`rounded-full px-3 py-1 font-semibold ${(sp.status ?? "") === s ? "bg-ink text-white" : "bg-white text-muted ring-1 ring-line"}`}>{s || "All"}</Link>
        ))}
      </div>
      <Table head={<><th className={th}>Business</th><th className={th}>Plan</th><th className={th}>How</th><th className={th}>Ends</th><th className={th}>When it ends</th><th className={th}>Status</th><th className={th}></th></>}>
        {rows.map((g) => (
          <tr key={g.id}>
            <td className={td}><Link href={`/admin/entrepreneurs/${g.entrepreneur_id}`} className="font-semibold text-brand hover:underline">{g.who ?? `#${g.entrepreneur_id}`}</Link><p className="text-[12px] text-muted">{g.email}</p></td>
            <td className={td}><span className="capitalize">{g.plan_id}</span></td>
            <td className={td}><span className="text-[12px] text-muted">{g.kind === "free_months" ? "free months" : "grant"} · {g.source}{g.link_label ? ` · ${g.link_label}` : ""}</span></td>
            <td className={td}>{g.ends_on}{g.status === "active" && <p className="text-[12px] text-muted">{g.days_left >= 0 ? `${g.days_left} days left` : "ended"}{g.extended_days ? ` · +${g.extended_days}d` : ""}</p>}</td>
            <td className={td}><span className="text-[12px] text-muted">{g.after_action === "revert" ? "back to old plan" : "asks to pay"}</span></td>
            <td className={td}><Badge tone={TONE[g.status as keyof typeof TONE]}>{g.status}</Badge></td>
            <td className={td}>{g.status === "active" && canEdit && canDelete && <GrantRowActions id={g.id} />}</td>
          </tr>
        ))}
        {rows.length === 0 && <tr><td className={`${td} text-muted`} colSpan={7}>No grants yet.</td></tr>}
      </Table>
      <Pager page={page} total={total} pageSize={PAGE} basePath="/admin/coupons/grants" params={{ status: sp.status }} />
      <h2 className="mb-2 mt-6 text-sm font-semibold">Everyone on a trial or free period right now</h2>
      <Table head={<><th className={th}>Business</th><th className={th}>Plan</th><th className={th}>Kind</th><th className={th}>Ends</th></>}>
        {trials.map((t) => (
          <tr key={t.id}><td className={td}><Link href={`/admin/entrepreneurs/${t.id}`} className="font-semibold text-brand hover:underline">{t.name}</Link><p className="text-[12px] text-muted">{t.email}</p></td><td className={td}><span className="capitalize">{t.plan}</span></td><td className={td}>{t.kind}</td><td className={td}>{t.ends} <span className="text-[12px] text-muted">({t.days_left} days)</span></td></tr>
        ))}
        {trials.length === 0 && <tr><td className={`${td} text-muted`} colSpan={4}>Nobody.</td></tr>}
      </Table>
    </div>
  );
}
