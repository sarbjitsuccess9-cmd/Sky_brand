import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { can, requirePermission } from "@/features/admin/access";
import { PageHeader, Panel } from "@/features/admin/components/AdminUI";
import { Badge } from "@/components/ui/Bits";
import { query } from "@/lib/db";
import { getBrief, listStaff } from "@/features/ventures/admin-queries";
import { BriefForm } from "@/features/ventures/components/AdminForms";
import { TIER_LABEL, parseJson } from "@/features/ventures/lib";

export const metadata = { title: "Automation brief" };

export default async function BriefPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("ventures", "view");
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) notFound();
  const b = await getBrief(id);
  if (!b) notFound();
  const [staff, canEdit, qs] = await Promise.all([
    listStaff(), can("ventures", "edit"),
    query<{ q_key: string; label: string; options: string | null }>("SELECT q_key, label, options FROM sky_automation_questions"),
  ]);
  const answers = parseJson<Record<string, string | string[]>>(b.answers, {});
  const brief = parseJson<{ byGroup?: Record<string, number>; suggestions?: { slug: string; name: string }[] }>(b.brief, {});
  const labelOf = new Map(qs.map((q) => [q.q_key, q]));
  const optLabel = (key: string, v: string) => {
    const q = labelOf.get(key);
    if (!q?.options) return v;
    const hit = q.options.split("\n").map((l) => l.split("|").map((x) => x.trim())).find((p) => p[0] === v);
    return hit?.[1] || v;
  };
  return (
    <div>
      <Link href="/admin/ventures?tab=briefs" className="mb-3 inline-flex items-center gap-1 text-[13px] font-semibold text-muted hover:text-ink"><ArrowLeft className="size-3.5" /> All briefs</Link>
      <PageHeader title={b.business_name} eyebrow={`Automation brief ${b.code}`} description={`${b.contact_name}${b.city ? ` · ${b.city}` : ""} · ${[b.phone, b.email].filter(Boolean).join(" · ")}`} actions={<Badge tone={b.tier === "strong" ? "ok" : b.tier === "good" ? "brand" : "muted"}>{b.score}/100 · {TIER_LABEL[b.tier]}</Badge>} />
      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          <Panel title="What they told us">
            {Object.keys(answers).length === 0 ? <p className="text-[13.5px] text-muted">No answers saved.</p> : (
              <dl className="divide-y divide-line">
                {Object.entries(answers).map(([k, v]) => (
                  <div key={k} className="grid gap-1 py-2 text-[13.5px] sm:grid-cols-[220px_1fr]"><dt className="text-muted">{labelOf.get(k)?.label ?? k}</dt><dd className="font-medium">{Array.isArray(v) ? v.map((x) => optLabel(k, x)).join(", ") : optLabel(k, v)}</dd></div>
                ))}
              </dl>
            )}
          </Panel>
          {brief.suggestions && brief.suggestions.length > 0 && (
            <Panel title="Likely starting points"><ul className="flex flex-wrap gap-2">{brief.suggestions.map((s) => <li key={s.slug}><Link href={`/future/${s.slug}`} className="rounded-full border border-line px-3 py-1 text-[13px] font-semibold hover:border-ink">{s.name}</Link></li>)}</ul></Panel>
          )}
          {brief.byGroup && <Panel title="Where the points came from"><ul className="grid gap-2 text-[13.5px] sm:grid-cols-2">{Object.entries(brief.byGroup).map(([g, n]) => <li key={g} className="flex justify-between rounded-xl bg-mist px-3 py-2"><span className="capitalize">{g}</span><span className="font-semibold tabular-nums">{n}</span></li>)}</ul></Panel>}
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
