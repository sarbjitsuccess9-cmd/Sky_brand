import Link from "next/link";
import { BadgeCheck, ExternalLink, Star } from "lucide-react";
import { listEntrepreneurs, pageOf, PAGE_SIZE } from "@/features/admin/queries";
import { PageHeader, Pager, Table, Thumb, filterInput, td, th } from "@/features/admin/components/AdminUI";
import { AutoSubmitSelect } from "@/features/admin/components/ActionForm";
import { Badge, EmptyState } from "@/components/ui/Bits";
import { planDaysLeft } from "@/features/accounts/entrepreneurs";
import { formatDate, formatINR } from "@/lib/format";
import { PLANS } from "@/features/admin/types";

export const metadata = { title: "Entrepreneurs" };

export default async function EntrepreneursPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const page = pageOf(sp.page);
  const { rows, total } = await listEntrepreneurs({ q: sp.q, plan: sp.plan, trial: sp.trial, verified: sp.verified, status: sp.status, page });

  return (
    <div>
      <PageHeader title="Entrepreneurs" description={`${total.toLocaleString("en-IN")} Business Engine accounts · eb_vendor_list`} />

      <form className="mb-3 flex flex-wrap items-center gap-2">
        <input name="q" defaultValue={sp.q} placeholder="Name, email, business, city, EBUS id…" className={`${filterInput} w-full sm:w-72`} />
        <AutoSubmitSelect name="plan" defaultValue={sp.plan ?? ""} aria-label="Plan">
          <option value="">All plans</option>
          {PLANS.map((p) => (
            <option key={p} value={p}>
              {p[0]!.toUpperCase() + p.slice(1)}
            </option>
          ))}
        </AutoSubmitSelect>
        <AutoSubmitSelect name="trial" defaultValue={sp.trial ?? ""} aria-label="Subscription">
          <option value="">Any subscription</option>
          <option value="trial">On free trial</option>
          <option value="expiring">Ends within 14 days</option>
          <option value="expired">Expired</option>
          <option value="paid">Paid / admin set</option>
        </AutoSubmitSelect>
        <AutoSubmitSelect name="verified" defaultValue={sp.verified ?? ""} aria-label="Verification">
          <option value="">Verified or not</option>
          <option value="1">Verified</option>
          <option value="0">Not verified</option>
        </AutoSubmitSelect>
        <AutoSubmitSelect name="status" defaultValue={sp.status ?? ""} aria-label="Status">
          <option value="">Active & inactive</option>
          <option value="active">Active</option>
          <option value="inactive">Deactivated</option>
        </AutoSubmitSelect>
        <button className="h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-white">Search</button>
        {(sp.q || sp.plan || sp.trial || sp.verified || sp.status) && (
          <Link href="/admin/entrepreneurs" className="text-[13px] font-medium text-muted hover:text-ink">
            Clear
          </Link>
        )}
      </form>

      {rows.length === 0 ? (
        <EmptyState character="think" title="No entrepreneurs match" body="Try a different name, email or filter." />
      ) : (
        <Table
          head={
            <>
              <th className={th}>Entrepreneur</th>
              <th className={th}>Business</th>
              <th className={th}>Plan</th>
              <th className={`${th} text-right`}>Products</th>
              <th className={`${th} text-right`}>Revenue</th>
              <th className={th}>Status</th>
              <th className={th}>Joined</th>
              <th className={th} />
            </>
          }
        >
          {rows.map((e) => {
            const days = planDaysLeft(e);
            const trial = e.subscription_id?.startsWith("TRIAL");
            return (
              <tr key={e.id} className="hover:bg-mist/50">
                <td className={td}>
                  <Link href={`/admin/entrepreneurs/${e.id}`} className="flex items-center gap-3">
                    <Thumb src={e.profile_image} className="size-9 rounded-xl" />
                    <span className="min-w-0">
                      <span className="flex items-center gap-1 font-semibold text-ink">
                        {e.name}
                        {e.is_verified === 1 && <BadgeCheck className="size-3.5 text-brand" aria-label="Verified" />}
                        {e.is_featured === 1 && <Star className="size-3.5 fill-gold text-gold" aria-label="Featured" />}
                      </span>
                      <span className="block truncate text-[12px] text-muted">
                        {e.email} · {e.user_id}
                      </span>
                    </span>
                  </Link>
                </td>
                <td className={td}>
                  <p className="font-medium">{e.business_name ?? <span className="text-faint">Not set up</span>}</p>
                  <p className="text-[12px] text-muted">{[e.business_city, e.business_category?.replace(/_/g, " ")].filter(Boolean).join(" · ") || "—"}</p>
                </td>
                <td className={td}>
                  <Badge tone={trial ? "brand" : "dark"} className="capitalize">
                    {e.subscription_plan}
                    {trial ? " · trial" : ""}
                  </Badge>
                  {days !== null && (
                    <p className={`mt-1 text-[11px] ${days < 0 ? "text-sale" : days <= 14 ? "text-warn" : "text-muted"}`}>
                      {days < 0 ? `Ended ${Math.abs(days)}d ago` : `${days} days left`}
                    </p>
                  )}
                </td>
                <td className={`${td} text-right tabular-nums`}>{e.products}</td>
                <td className={`${td} text-right font-semibold tabular-nums`}>{formatINR(e.revenue)}</td>
                <td className={td}>
                  <div className="flex flex-wrap gap-1">
                    {e.is_active ? <Badge tone="ok">Active</Badge> : <Badge tone="sale">Deactivated</Badge>}
                    {e.is_verified ? <Badge tone="brand">Verified</Badge> : <Badge tone="muted">Unverified</Badge>}
                  </div>
                </td>
                <td className={`${td} whitespace-nowrap text-muted`}>{formatDate(e.registration_date)}</td>
                <td className={`${td} whitespace-nowrap text-right`}>
                  {e.slug && (
                    <Link href={`/store/${e.slug}`} target="_blank" className="mr-1 inline-grid size-8 place-items-center rounded-full text-muted hover:bg-mist hover:text-ink" aria-label="Open storefront">
                      <ExternalLink className="size-4" />
                    </Link>
                  )}
                  <Link href={`/admin/entrepreneurs/${e.id}`} className="inline-flex h-8 items-center rounded-full border border-line px-3 text-[12px] font-semibold hover:border-ink">
                    Open
                  </Link>
                </td>
              </tr>
            );
          })}
        </Table>
      )}
      <Pager page={page} total={total} pageSize={PAGE_SIZE} basePath="/admin/entrepreneurs" params={sp} />
    </div>
  );
}
