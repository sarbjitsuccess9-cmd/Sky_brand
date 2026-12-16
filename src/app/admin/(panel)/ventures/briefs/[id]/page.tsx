import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { can, requirePermission } from "@/features/admin/access";
import { PageHeader, Panel } from "@/features/admin/components/AdminUI";
import { Badge } from "@/components/ui/Bits";
import { getBrief, listStaff } from "@/features/ventures/admin-queries";
import { BriefForm } from "@/features/ventures/components/AdminForms";
import { GROUP_LABEL, TIER_LABEL, parseJson } from "@/features/ventures/lib";

export const metadata = { title: "Automation brief" };

export default async function BriefPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("ventures", "view");
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) notFound();
  const b = await getBrief(id);
  if (!b) notFound();
  const [staff, canEdit] = await Promise.all([listStaff(), can("ventures", "edit")]);
  const brief = parseJson<{ byGroup?: Record<string, { label: string; value: string }[]>; suggestions?: { slug: string; name: string }[] }>(b.brief, {});
  return (
    <div>
      <Link href="/admin/ventures?tab=briefs" className="mb-3 inline-flex items-center gap-1 text-[13px] font-semibold text-muted hover:text-ink"><ArrowLeft className="size-3.5" /> All briefs</Link>
      <PageHeader title={b.business_name} eyebrow={`Automation brief ${b.code}`} description={`${b.contact_name}${b.city ? ` · ${b.city}` : ""} · ${[b.phone, b.email].filter(Boolean).join(" · ")}`} actions={<Badge tone={b.tier === "strong" ? "ok" : b.tier === "good" ? "brand" : "muted"}>{b.score}/100 · {TIER_LABEL[b.tier]}</Badge>} />
      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          <Panel title="What they told us">
            {Object.keys(brief.byGroup ?? {}).length === 0 ? <p className="text-[13.5px] text-muted">No answers saved.</p> : (
              <div className="space-y-4">
                {Object.entries(brief.byGroup ?? {}).map(([g, rows]) => (
                  <section key={g}>
                    <h3 className="eyebrow text-brand">{GROUP_LABEL[g] ?? g}</h3>
                    <dl className="mt-1 divide-y divide-line">
                      {rows.map((r) => <div key={r.label} className="grid gap-1 py-2 text-[13.5px] sm:grid-cols-[260px_1fr]"><dt className="text-muted">{r.label}</dt><dd className="font-medium">{r.value}</dd></div>)}
                    </dl>
                  </section>
                ))}
              </div>
            )}
          </Panel>
          {brief.suggestions && brief.suggestions.length > 0 && (
            <Panel title="Likely starting points"><ul className="flex flex-wrap gap-2">{brief.suggestions.map((s) => <li key={s.slug}><Link href={`/future/${s.slug}`} className="rounded-full border border-line px-3 py-1 text-[13px] font-semibold hover:border-ink">{s.name}</Link></li>)}</ul></Panel>
          )}
        </div>
        <div className="space-y-5">
          <Panel title="Follow-up">
            {canEdit ? <BriefForm b={b} staff={staff.map((s) => ({ value: s.id, label: s.name }))} /> : <p className="text-[13.5px]">Status: {b.status}</p>}
          </Panel>
          <Panel title="Linked">
            <p className="text-[13.5px]">Team: <strong>{b.team_label ?? "-"}</strong></p>
            <p className="mt-2 text-[13.5px]">{b.lead_id ? <Link href={`/admin/leads/${b.lead_id}`} className="font-semibold text-brand">Open CRM lead</Link> : <span className="text-muted">No CRM lead</span>}{b.enquiry_id && <> · <Link href={`/admin/enquiries/${b.enquiry_id}`} className="font-semibold text-brand">Open enquiry</Link></>}</p>
            <p className="mt-2 text-[12.5px] text-muted">Their private page: <Link href={`/automate-my-business/brief/${(b as unknown as { access_token?: string }).access_token ?? ""}`} className="text-brand">open</Link></p>
          </Panel>
        </div>
      </div>
    </div>
  );
}
