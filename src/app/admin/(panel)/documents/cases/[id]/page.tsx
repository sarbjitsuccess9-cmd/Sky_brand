import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Download, FileText, History, StickyNote } from "lucide-react";
import { can, requirePermission } from "@/features/admin/access";
import { PageHeader, Panel } from "@/features/admin/components/AdminUI";
import { Badge } from "@/components/ui/Bits";
import { caseDetail, getCase, listPros, listStaff, listTemplates } from "@/features/docmgmt/queries";
import { renderTemplate } from "@/features/docmgmt/core";
import { AddItemForm, AssignForm, CopyText, DeleteFile, DeleteReminder, EditForm, ItemControl, NoteForm, ReminderForm, StaffUploadForm, StatusForm } from "@/features/docmgmt/components/DocForms";
import { ESIGN_LABEL, ITEM_LABEL, ITEM_TONE, STATUS_LABEL } from "@/features/docmgmt/types";
import { one } from "@/lib/db";
import { formatDate, formatINR, timeAgo } from "@/lib/format";

export const metadata = { title: "Documentation case" };
const kb = (n: number) => (n > 1_048_576 ? `${(n / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export default async function CasePage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("documents", "view");
  const { id: raw } = await params;
  const id = Number(raw);
  const c = id ? await getCase(id) : null;
  if (!c) notFound();
  const [d, canEdit, canDelete, staff, pros, tpls] = await Promise.all([caseDetail(id, true), can("documents", "edit"), can("documents", "delete"), listStaff(), listPros(), listTemplates()]);
  const assignees = [...staff.map((s) => ({ value: `staff:${s.id}`, label: s.name || `Staff #${s.id}` })), ...pros.map((p) => ({ value: `pro:${p.id}`, label: `${p.name} (professional)` }))];
  const who = c.client_role === "entrepreneur" ? await one<{ business_name: string | null; name: string }>("SELECT business_name, name FROM eb_vendor_list WHERE id = ?", [c.client_id]) : await one<{ business_name: string | null; name: string }>("SELECT NULL AS business_name, TRIM(CONCAT(firstname, ' ', lastname)) AS name FROM client_list WHERE id = ?", [c.client_id]);
  const vars = { client_name: who?.name ?? "", business: who?.business_name ?? who?.name ?? "", date: formatDate(new Date().toISOString(), { day: "numeric", month: "long", year: "numeric" }), case_code: c.code, type: c.type_name };
  const usable = tpls.filter((t) => t.is_active && (!t.type_id || t.type_id === c.type_id) && t.body);
  const filesByItem = new Map<number | null, typeof d.files>();
  for (const f of d.files) if (!f.deliverable) filesByItem.set(f.item_id, [...(filesByItem.get(f.item_id) ?? []), f]);
  const deliverables = d.files.filter((f) => f.deliverable);
  const general = filesByItem.get(null) ?? [];
  const uploadItems = d.items.filter((i) => i.kind === "upload").map((i) => ({ id: i.id, label: i.label }));
  const late = ["review", "filing"].includes(c.status) && c.due_at && new Date(c.due_at.replace(" ", "T")).getTime() < Date.now();

  const FileLine = ({ f }: { f: (typeof d.files)[number] }) => (
    <li className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12.5px]">
      <a href={`/api/docmgmt/file/${f.id}`} target="_blank" className="inline-flex min-w-0 items-center gap-1 font-semibold text-brand hover:underline"><FileText className="size-3.5 shrink-0" /><span className="truncate">{f.original_name}</span></a>
      <span className="text-faint">v{f.version} · {kb(f.size_bytes)} · {f.uploader_kind} · {timeAgo(f.created_at)}</span>
      {!f.is_current && <Badge tone="muted">older version</Badge>}
      {canDelete && <DeleteFile file={f.id} />}
    </li>
  );

  return (
    <div>
      <Link href="/admin/documents?tab=cases" className="mb-3 inline-flex items-center gap-1 text-[13px] font-medium text-muted hover:text-ink"><ArrowLeft className="size-4" /> All cases</Link>
      <PageHeader eyebrow={c.code} title={c.title} description={`${c.type_name} for ${who?.business_name ?? who?.name ?? `${c.client_role} #${c.client_id}`}`} />
      <div className="mb-5 flex flex-wrap items-center gap-2 text-[13px]">
        <Badge tone={late ? "sale" : "brand"}>{STATUS_LABEL[c.status] ?? c.status}</Badge>
        {late && <Badge tone="sale">Past target date</Badge>}
        {c.priority === 3 && <Badge tone="sale">High priority</Badge>}
        <span className="text-muted">Opened {timeAgo(c.created_at)}{c.due_at ? ` · target ${formatDate(c.due_at, { day: "numeric", month: "short" })}` : ""}{Number(c.fee) > 0 ? ` · fee ${formatINR(Number(c.fee))} (${c.fee_status})` : ""}</span>
        {c.client_role === "entrepreneur" && <Link href={`/admin/entrepreneurs/${c.client_id}`} className="font-semibold text-brand hover:underline">Open the business</Link>}
        {c.registration_id && <Link href="/admin/documents" className="font-semibold text-brand hover:underline">Engine filing #{c.registration_id}</Link>}
        {c.esign_status !== "not_required" && <Badge tone="muted">e-sign: {ESIGN_LABEL[c.esign_status]}</Badge>}
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr] [&>*]:min-w-0">
        <div className="space-y-5">
          <Panel title={`Papers (${c.items_done} of ${c.items_total} in)`} bodyClass="p-0">
            <ul className="divide-y divide-line">
              {d.items.map((i) => (
                <li key={i.id} className="space-y-1.5 px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="min-w-0 flex-1 basis-40 text-[13.5px] font-semibold">{i.label}{i.required ? <span className="text-sale"> *</span> : <span className="ml-1 text-[11px] font-normal text-faint">optional</span>}</p>
                    <Badge tone={ITEM_TONE[i.status] ?? "muted"}>{i.kind === "info" ? "Info" : ITEM_LABEL[i.status]}</Badge>
                  </div>
                  {i.help && <p className="text-[12px] text-muted">{i.help}</p>}
                  {i.note && <p className="text-[12px] text-sale">Told the client: {i.note}</p>}
                  {(filesByItem.get(i.id) ?? []).length > 0 && <ul className="space-y-1">{filesByItem.get(i.id)!.map((f) => <FileLine key={f.id} f={f} />)}</ul>}
                  {canEdit && i.kind === "upload" && <ItemControl itemId={i.id} status={i.status} />}
                </li>
              ))}
              {d.items.length === 0 && <li className="px-4 py-3 text-[13px] text-muted">This kind of filing has no checklist. Ask for papers below.</li>}
            </ul>
            {canEdit && <div className="border-t border-line bg-mist/40 p-4"><AddItemForm id={c.id} /></div>}
          </Panel>

          <Panel title="Files">
            {general.length === 0 && deliverables.length === 0 && <p className="mb-3 text-[13px] text-muted">No loose files. Papers on the checklist are listed above.</p>}
            {general.length > 0 && <ul className="mb-3 space-y-1">{general.map((f) => <FileLine key={f.id} f={f} />)}</ul>}
            {deliverables.length > 0 && (
              <div className="mb-3 rounded-xl bg-ok/5 p-3 ring-1 ring-ok/20">
                <p className="mb-1 text-[12px] font-semibold text-ok">Delivered to the client</p>
                <ul className="space-y-1">{deliverables.map((f) => <FileLine key={f.id} f={f} />)}</ul>
              </div>
            )}
            {canEdit && <StaffUploadForm id={c.id} items={uploadItems} />}
            <p className="mt-2 text-[11.5px] text-faint">Files are private. Only this client, staff with Documents access and the professional on the case can open them.</p>
          </Panel>

          <Panel title="Notes" action={<StickyNote className="size-4 text-faint" />}>
            {canEdit && <div className="mb-4"><NoteForm id={c.id} /></div>}
            {d.notes.length === 0 ? <p className="text-[13px] text-muted">No notes yet.</p> : (
              <ul className="space-y-2.5">
                {d.notes.map((n) => (
                  <li key={n.id} className={`rounded-xl p-3 text-[13px] ${n.client_visible ? "bg-brand-50" : "bg-mist"}`}>
                    <p className="whitespace-pre-wrap">{n.body}</p>
                    <p className="mt-1 text-[11.5px] text-muted">{n.author_name?.trim() || n.author_kind} · {timeAgo(n.created_at)} · {n.client_visible ? "client can see" : "internal"}</p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="History" action={<History className="size-4 text-faint" />}>
            <ol className="space-y-2 border-l-2 border-line pl-4">
              {d.events.map((e) => (
                <li key={e.id} className="text-[12.5px]"><p>{e.detail ?? e.kind}</p><p className="text-[11.5px] text-faint">{e.actor_kind ?? "system"} · {timeAgo(e.created_at)}</p></li>
              ))}
            </ol>
          </Panel>
        </div>

        <div className="space-y-5">
          {canEdit && <Panel title="Where it stands"><StatusForm id={c.id} status={c.status} /></Panel>}
          <Panel title="Who looks after it">
            {canEdit ? <AssignForm id={c.id} value={c.assignee_kind ? `${c.assignee_kind}:${c.assignee_id}` : "none"} assignees={assignees} /> : <p className="text-[13px]">{c.assignee_name ?? "Nobody yet"}</p>}
            {c.assignee_name && <p className="mt-2 text-[12px] text-muted">{c.assignee_name.trim()} · since {c.assigned_at ? timeAgo(c.assigned_at) : "—"}</p>}
          </Panel>
          {canEdit && <Panel title="Details"><EditForm c={c} /></Panel>}
          <Panel title="Reminders">
            {d.reminders.length > 0 && (
              <ul className="mb-3 space-y-2">
                {d.reminders.map((r) => (
                  <li key={r.id} className="flex items-start gap-2 text-[12.5px]"><div className="min-w-0 flex-1"><p>{r.message}</p><p className="text-[11.5px] text-faint">{r.kind} · {formatDate(r.remind_at, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })} · {r.sent_at ? "sent" : "waiting"}</p></div>{canEdit && !r.sent_at && <DeleteReminder id={r.id} />}</li>
                ))}
              </ul>
            )}
            {c.renewal_due_at && <p className="mb-3 rounded-xl bg-warn/10 p-2.5 text-[12.5px]">Renews on {formatDate(c.renewal_due_at, { day: "numeric", month: "short", year: "numeric" })}. The hourly job reminds the client ahead of time.</p>}
            {canEdit && <ReminderForm id={c.id} />}
          </Panel>
          {usable.length > 0 && (
            <Panel title="Templates">
              <div className="space-y-2">
                {usable.map((t) => {
                  const text = renderTemplate(t.body ?? "", vars);
                  return (
                    <details key={t.id} className="rounded-xl border border-line">
                      <summary className="flex cursor-pointer items-center justify-between gap-2 px-3 py-2 text-[13px] font-semibold">{t.title}</summary>
                      <div className="space-y-2 border-t border-line p-3"><pre className="max-h-64 overflow-auto whitespace-pre-wrap text-[12px]">{text}</pre><CopyText text={text} /></div>
                    </details>
                  );
                })}
              </div>
            </Panel>
          )}
        </div>
      </div>
      <p className="mt-6 text-[12px] text-faint"><Download className="mr-1 inline size-3" /> Everything you change here is recorded in the audit log.</p>
    </div>
  );
}
