import { requirePermission, can } from "@/features/admin/access";
import { PageHeader, Pager, Panel, Table, td, th, filterInput } from "@/features/admin/components/AdminUI";
import { AutoSubmitSelect } from "@/features/admin/components/ActionForm";
import { Badge } from "@/components/ui/Bits";
import { CouponTabs } from "@/features/coupons/admin/CouponTabs";
import { LinkForm, LinkStatusButtons } from "@/features/coupons/admin/Forms";
import { PAGE, linkUses, listLinks, salePlans } from "@/features/coupons/admin/queries";
import { linkUrl } from "@/features/coupons/links";
import { CopyLink } from "@/features/coupons/components/CopyLink";
import Link from "next/link";

export const metadata = { title: "Coupon links" };
const TONE = { active: "ok", paused: "warn", revoked: "sale" } as const;

export default async function LinksPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePermission("coupons", "view");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const [{ rows, total }, plans, uses, canEdit] = await Promise.all([listLinks({ q: sp.q, status: sp.status, page }), salePlans(), linkUses(), can("coupons", "edit")]);
  return (
    <div>
      <PageHeader title="Links & grants" description="Make a link for one person, a segment, or anyone: it can give a coupon, a plan for a number of days, or the first months free. The person signs in or signs up, then claims it." />
      <CouponTabs active="links" />
      {canEdit && <Panel title="New link" className="mb-5"><LinkForm plans={plans} /></Panel>}
      <form className="mb-3 flex flex-wrap items-center gap-2">
        <input name="q" defaultValue={sp.q} placeholder="Name, link or e-mail…" className={`${filterInput} w-full sm:w-64`} />
        <AutoSubmitSelect name="status" defaultValue={sp.status ?? ""} aria-label="Status"><option value="">Any status</option><option value="active">Active</option><option value="paused">Paused</option><option value="revoked">Revoked</option></AutoSubmitSelect>
        <button className="h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-white">Search</button>
        {(sp.q || sp.status) && <Link href="/admin/coupons/links" className="text-[13px] font-medium text-muted hover:text-ink">Clear</Link>}
      </form>
      <Table head={<><th className={th}>Link</th><th className={th}>Gives</th><th className={th}>For</th><th className={th}>Claimed</th><th className={th}>Ends</th><th className={th}>Status</th><th className={th}></th></>}>
        {rows.map((l) => (
          <tr key={l.id}>
            <td className={td}><p className="font-semibold">{l.label}</p><CopyLink url={linkUrl(l.token)} path={`/c/${l.token}`} /></td>
            <td className={td}>{l.kind === "grant" ? `${l.grant_plan} · ${l.grant_days} days` : l.kind === "free_months" ? `${l.free_months} months free${l.grant_plan ? ` · ${l.grant_plan}` : " · any plan"}` : `Coupon ${l.coupon_code ?? "?"}`}</td>
            <td className={td}><span className="text-[12px] text-muted">{l.audience === "user" ? l.target_email ?? l.target_mobile ?? `user #${l.target_user_id}` : l.audience === "segment" ? "A segment" : "Anyone"}</span></td>
            <td className={td}>{l.used_count}{l.uses_limit ? ` / ${l.uses_limit}` : ""}</td>
            <td className={td}><span className="text-[12px] text-muted">{l.expires_at ? l.expires_at.slice(0, 10) : "—"}</span></td>
            <td className={td}><Badge tone={TONE[l.status as keyof typeof TONE]}>{l.status}</Badge></td>
            <td className={td}>{canEdit && <LinkStatusButtons id={l.id} status={l.status} />}</td>
          </tr>
        ))}
        {rows.length === 0 && <tr><td className={`${td} text-muted`} colSpan={7}>No links yet.</td></tr>}
      </Table>
      <Pager page={page} total={total} pageSize={PAGE} basePath="/admin/coupons/links" params={{ q: sp.q, status: sp.status }} />
      <h2 className="mb-2 mt-6 text-sm font-semibold">Recent claims</h2>
      <Table head={<><th className={th}>Link</th><th className={th}>Who</th><th className={th}>What they got</th><th className={th}>When</th></>}>
        {uses.map((u) => (
          <tr key={u.id}><td className={td}>{u.label}</td><td className={td}>{u.who ?? `${u.user_role} #${u.user_id}`}</td><td className={td}><span className="text-[12px] text-muted">{u.detail}</span></td><td className={td}><span className="text-[12px] text-muted">{u.created_at.slice(0, 16)}</span></td></tr>
        ))}
        {uses.length === 0 && <tr><td className={`${td} text-muted`} colSpan={4}>Nobody has claimed a link yet.</td></tr>}
      </Table>
    </div>
  );
}
