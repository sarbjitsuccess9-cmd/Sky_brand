import Link from "next/link";
import { Briefcase, Building2, Mail, Phone } from "lucide-react";
import { listLeads } from "@/features/admin/queries";
import { PageHeader, filterInput } from "@/features/admin/components/AdminUI";
import { AutoSubmitSelect } from "@/features/admin/components/ActionForm";
import { LeadStatusForm } from "@/features/admin/components/MiscForms";
import { Badge, EmptyState } from "@/components/ui/Bits";
import { LEAD_INTERESTS, LEAD_STATUSES } from "@/features/admin/types";
import { formatDate, timeAgo } from "@/lib/format";

export const metadata = { title: "Leads" };

const pretty = (s: string) => s.replace("_", " ").replace(/^\w/, (c) => c.toUpperCase());

export default async function LeadsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const leads = await listLeads({ interest: sp.interest, status: sp.status, q: sp.q });
  return (
    <div>
      <PageHeader title="Leads" description="Enquiries from Work With Us (sellers, distributors, franchise, white label, investors) and support contact forms." />
      <form className="mb-3 flex flex-wrap items-center gap-2">
        <input name="q" defaultValue={sp.q} placeholder="Name, email, company, message…" className={`${filterInput} w-full sm:w-64`} />
        <AutoSubmitSelect name="interest" defaultValue={sp.interest ?? ""} aria-label="Interest">
          <option value="">All interests</option>
          {LEAD_INTERESTS.map((i) => (
            <option key={i} value={i}>
              {pretty(i)}
            </option>
          ))}
        </AutoSubmitSelect>
        <AutoSubmitSelect name="status" defaultValue={sp.status ?? ""} aria-label="Status">
          <option value="">Any status</option>
          {LEAD_STATUSES.map((s) => (
            <option key={s} value={s}>
              {pretty(s)}
            </option>
          ))}
        </AutoSubmitSelect>
        <button className="h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-white">Filter</button>
        {(sp.q || sp.interest || sp.status) && (
          <Link href="/admin/leads" className="text-[13px] font-medium text-muted hover:text-ink">
            Clear
          </Link>
        )}
      </form>
      {leads.length === 0 ? (
        <EmptyState icon={<Briefcase className="size-5" />} title="No leads yet" body="Submissions from the partner and support pages appear here." />
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {leads.map((l) => (
            <li key={l.id} className={`flex flex-col rounded-2xl border bg-white p-4 ${l.status === "new" ? "border-brand/30" : "border-line"}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold">{l.name}</p>
                  <p className="text-[12px] text-muted" title={formatDate(l.created_at)}>
                    {timeAgo(l.created_at)}
                  </p>
                </div>
                <div className="flex gap-1">
                  <Badge tone="brand">{pretty(l.interest)}</Badge>
                  <Badge tone={l.status === "new" ? "warn" : l.status === "contacted" ? "brand" : "muted"}>{pretty(l.status)}</Badge>
                </div>
              </div>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted">
                <a href={`mailto:${l.email}`} className="flex items-center gap-1 hover:text-ink"><Mail className="size-3.5" /> {l.email}</a>
                {l.phone && <span className="flex items-center gap-1"><Phone className="size-3.5" /> {l.phone}</span>}
                {l.company && <span className="flex items-center gap-1"><Building2 className="size-3.5" /> {l.company}</span>}
              </div>
              {l.message && <p className="mt-2 line-clamp-4 rounded-xl bg-mist/70 p-3 text-[13px] leading-relaxed">{l.message}</p>}
              <div className="mt-auto pt-3">
                <LeadStatusForm id={l.id} status={l.status} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
