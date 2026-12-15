import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Building2, Mail, MapPin, Phone, User } from "lucide-react";
import { can, requirePermission } from "@/features/admin/access";
import { PageHeader, Panel } from "@/features/admin/components/AdminUI";
import { Badge } from "@/components/ui/Bits";
import { getLead, listSources, listStaff, listStages } from "@/features/leads/queries";
import { ActivityForm, AssignForm, DeleteLead, LeadForm, MergeForm, StageForm, TagBar, TaskForm, TaskToggle } from "@/features/leads/components/LeadForms";
import { ACTIVITY_LABEL, priorityLabel, scoreLabel } from "@/features/leads/types";
import { formatDate, formatINR, timeAgo } from "@/lib/format";

export const metadata = { title: "Lead" };

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("leads", "view");
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const data = await getLead(id);
  if (!data) notFound();
  const { lead, activities, tasks, dups, enquiry, breakdown } = data;
  const [stages, sources, staff, canEdit, canDelete] = await Promise.all([listStages(), listSources(), listStaff(), can("leads", "edit"), can("leads", "delete")]);
  const stage = stages.find((s) => s.stage_key === lead.stage_key);
  const src = sources.find((s) => s.source_key === lead.source_key)?.label ?? lead.source_key;
  const tags = (lead.tags ?? "").split(",").filter(Boolean);
  const late = stage?.kind === "open" && !lead.first_response_at && lead.sla_due_at && new Date(lead.sla_due_at.replace(" ", "T")).getTime() < Date.now() && !lead.dup_of;
  const memberHref = lead.member_role && lead.member_id ? `/admin/users/${lead.member_role}/${lead.member_id}` : null;

  return (
    <div>
      <Link href="/admin/leads" className="mb-3 inline-flex items-center gap-1 text-[13px] font-medium text-muted hover:text-ink"><ArrowLeft className="size-3.5" /> All leads</Link>
      <PageHeader
        title={lead.name}
        description={`#${lead.id} · from ${src} · ${timeAgo(lead.created_at)}${lead.interest ? ` · ${lead.interest}` : ""}`}
        actions={<><Badge tone={lead.score >= 60 ? "ok" : lead.score >= 30 ? "warn" : "muted"}>{scoreLabel(lead.score)} · {lead.score}</Badge><span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[12px] font-semibold ring-1 ring-line"><span className="size-2 rounded-full" style={{ background: stage?.color }} />{stage?.label ?? lead.stage_key}</span></>}
      />
      <div className="grid gap-4 lg:grid-cols-[1fr_22rem] [&>*]:min-w-0">
        <div className="space-y-4">
          <Panel title="Contact">
            <div className="flex flex-wrap gap-x-5 gap-y-2 text-[13.5px]">
              {lead.phone && <a href={`tel:${lead.phone}`} className="flex items-center gap-1.5 hover:text-brand"><Phone className="size-4 text-faint" />{lead.phone}</a>}
              {lead.email && <a href={`mailto:${lead.email}`} className="flex items-center gap-1.5 hover:text-brand"><Mail className="size-4 text-faint" />{lead.email}</a>}
              {lead.company && <span className="flex items-center gap-1.5"><Building2 className="size-4 text-faint" />{lead.company}</span>}
              {(lead.city || lead.state) && <span className="flex items-center gap-1.5"><MapPin className="size-4 text-faint" />{[lead.city, lead.state].filter(Boolean).join(", ")}</span>}
              {memberHref && <Link href={memberHref} className="flex items-center gap-1.5 font-semibold text-brand"><User className="size-4" />Open the member&apos;s 360 page</Link>}
              {enquiry && <Link href={`/admin/enquiries/${enquiry.id}`} className="font-semibold text-brand">Enquiry {enquiry.code} ({enquiry.status})</Link>}
              {!lead.phone && !lead.email && <span className="text-muted">No contact details on this lead.</span>}
            </div>
            {lead.message && <p className="mt-3 whitespace-pre-wrap rounded-xl bg-mist/70 p-3 text-[13.5px] leading-relaxed">{lead.message}</p>}
            {lead.lost_reason && <p className="mt-2 text-[13px] text-sale">Lost: {lead.lost_reason}</p>}
            {lead.won_value ? <p className="mt-2 text-[13px] text-ok">Won for {formatINR(lead.won_value)}</p> : null}
          </Panel>

          {canEdit && (
            <Panel title="Log a call, e-mail or note"><ActivityForm id={lead.id} /></Panel>
          )}
          <Panel title="What has happened" bodyClass="p-0">
            <ol className="divide-y divide-line">
              {activities.map((a) => (
                <li key={a.id} className="flex gap-3 px-4 py-3 text-[13px]">
                  <span className="mt-0.5 w-20 shrink-0 text-[11px] font-semibold uppercase tracking-wider text-faint">{ACTIVITY_LABEL[a.kind] ?? a.kind}</span>
                  <div className="min-w-0 flex-1"><p className="whitespace-pre-wrap break-words">{a.body}</p><p className="text-[11.5px] text-faint">{a.staff_name?.trim() || "System"} · {formatDate(a.created_at, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</p></div>
                </li>
              ))}
            </ol>
          </Panel>
          {canEdit && <details className="rounded-2xl border border-line bg-white p-4"><summary className="cursor-pointer text-[14px] font-semibold">Edit details</summary><div className="mt-3"><LeadForm lead={lead} staff={staff} sources={sources} /></div></details>}
        </div>

        <aside className="space-y-4">
          <Panel title="Pipeline">
            <div className="space-y-4">
              {canEdit ? <StageForm id={lead.id} stage={lead.stage_key} stages={stages} /> : null}
              {canEdit ? <AssignForm id={lead.id} owner={lead.owner_staff_id} staff={staff} /> : <p className="text-[13px]">Owner: {lead.owner_name?.trim() || "nobody"}</p>}
              <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[12.5px]">
                <dt className="text-muted">Priority</dt><dd className="text-right font-medium">{priorityLabel(lead.priority)}</dd>
                <dt className="text-muted">Reply due</dt><dd className={`text-right font-medium ${late ? "text-sale" : ""}`}>{lead.first_response_at ? "Answered" : lead.sla_due_at ? formatDate(lead.sla_due_at, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "—"}</dd>
                <dt className="text-muted">Next follow-up</dt><dd className="text-right font-medium">{lead.next_followup_at ? formatDate(lead.next_followup_at, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "—"}</dd>
                <dt className="text-muted">Deal value</dt><dd className="text-right font-medium">{lead.value_estimate ? formatINR(lead.value_estimate) : "—"}</dd>
              </dl>
            </div>
          </Panel>
          <Panel title="Tags">{canEdit ? <TagBar id={lead.id} tags={tags} /> : <p className="text-[13px]">{tags.map((t) => `#${t}`).join(" ") || "None"}</p>}</Panel>
          <Panel title="Follow-ups" bodyClass="space-y-3">
            <ul className="space-y-2">
              {tasks.length === 0 && <li className="text-[12.5px] text-muted">Nothing scheduled.</li>}
              {tasks.map((t) => (
                <li key={t.id} className="flex items-center gap-2.5 text-[13px]">
                  {canEdit ? <TaskToggle id={t.id} done={!!t.done_at} title={t.title} /> : null}
                  <div className="min-w-0 flex-1"><p className={`truncate ${t.done_at ? "text-faint line-through" : "font-medium"}`}>{t.title}</p><p className="text-[11.5px] text-muted">{formatDate(t.due_at, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}{t.staff_name?.trim() ? ` · ${t.staff_name}` : ""}</p></div>
                </li>
              ))}
            </ul>
            {canEdit && <TaskForm id={lead.id} staff={staff} />}
          </Panel>
          <Panel title="Why this score">
            {breakdown.parts.length === 0 ? <p className="text-[12.5px] text-muted">No scoring rule matches yet.</p> : (
              <ul className="space-y-1 text-[12.5px]">{breakdown.parts.map((p) => <li key={p.label} className="flex justify-between gap-3"><span>{p.label}</span><span className={`font-semibold tabular-nums ${p.points >= 0 ? "text-ok" : "text-sale"}`}>{p.points >= 0 ? "+" : ""}{p.points}</span></li>)}</ul>
            )}
          </Panel>
          {(dups.length > 0 || lead.dup_of) && (
            <Panel title="Looks like another lead">
              <ul className="mb-3 space-y-1 text-[13px]">{dups.map((d) => <li key={d.id}><Link href={`/admin/leads/${d.id}`} className="font-semibold text-brand">#{d.id} {d.name}</Link> <span className="text-muted">· {d.stage_key} · {timeAgo(d.created_at)}</span></li>)}</ul>
              {canEdit && <MergeForm id={lead.id} others={dups.filter((d) => d.id !== lead.dup_of || true).map((d) => ({ id: d.id, name: d.name }))} />}
            </Panel>
          )}
          {canDelete && <DeleteLead id={lead.id} />}
        </aside>
      </div>
    </div>
  );
}
