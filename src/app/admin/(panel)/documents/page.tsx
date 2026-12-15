import Link from "next/link";
import { Download, FileText, Paperclip, UserX, Clock3, FolderOpen, RefreshCw } from "lucide-react";
import { can, requirePermission } from "@/features/admin/access";
import { documentCounts, listDocuments } from "@/features/admin/queries";
import { LinkTabs, PageHeader, Pager, Panel, StatCard, filterInput } from "@/features/admin/components/AdminUI";
import { AutoSubmitSelect } from "@/features/admin/components/ActionForm";
import { DocumentReview } from "@/features/admin/components/DocumentReview";
import { Badge, EmptyState } from "@/components/ui/Bits";
import { HBarList, LineSeriesChart } from "@/features/admin/components/Charts";
import { DOC_STATUSES, DOC_TONE } from "@/features/admin/types";
import { syncRegistrations } from "@/features/docmgmt/core";
import { caseCounts, docReports, listCases, listChecklist, listPros, listRenewals, listReminders, listStaff, listTemplates, listTypes } from "@/features/docmgmt/queries";
import { CaseList, ChecklistForm, DeleteReminder, NewCaseForm, SweepButtons, TemplateForm, TypeForm } from "@/features/docmgmt/components/DocForms";
import { CASE_STATUSES, CATEGORY_LABEL, RECUR_LABEL, STATUS_LABEL } from "@/features/docmgmt/types";
import { formatDate, formatINR, timeAgo } from "@/lib/format";

export const metadata = { title: "Documents" };

const TABS = [
  { key: "filings", label: "Filings" },
  { key: "cases", label: "Cases" },
  { key: "types", label: "Types & checklists" },
  { key: "templates", label: "Templates" },
  { key: "reminders", label: "Reminders & renewals" },
  { key: "reports", label: "Reports" },
];
type SP = Record<string, string | undefined>;

export default async function DocumentsPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePermission("documents", "view");
  const sp = await searchParams;
  const tab = TABS.some((t) => t.key === sp.tab) ? (sp.tab as string) : "filings";
  await syncRegistrations().catch(() => 0);
  const [canEdit, canExport, cc] = await Promise.all([can("documents", "edit"), can("documents", "export"), caseCounts()]);
  const open = CASE_STATUSES.filter((s) => !["done", "cancelled"].includes(s)).reduce((n, s) => n + (cc.byStatus[s] ?? 0), 0);
  const qs = new URLSearchParams(Object.entries({ q: sp.q, status: tab === "cases" ? sp.status : undefined, type: sp.type, assignee: sp.assignee, priority: sp.priority, view: sp.view }).filter(([, v]) => v) as [string, string][]).toString();
  return (
    <div>
      <PageHeader
        title="Documents & registrations"
        description="Every filing as a case: the checklist of papers, who looks after it, where it stands and when it renews. Clients follow the same steps in their Engine."
        actions={canExport ? <Link href={`/admin/documents/export?${qs}`} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-white px-4 text-[13px] font-semibold hover:border-ink"><Download className="size-3.5" /> Export cases</Link> : undefined}
      />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Open cases" value={open} hint={`${cc.byStatus.collecting ?? 0} waiting on the client`} icon={<FolderOpen className="size-4" />} href="/admin/documents?tab=cases&status=open" />
        <StatCard label="Nobody looks after" value={cc.unassigned} hint="open and unassigned" icon={<UserX className="size-4" />} tone={cc.unassigned ? "warn" : "ok"} href="/admin/documents?tab=cases&assignee=none&status=open" />
        <StatCard label="Past target date" value={cc.overdue} hint="in review or filing" icon={<Clock3 className="size-4" />} tone={cc.overdue ? "sale" : "ok"} href="/admin/documents?tab=cases&view=overdue" />
        <StatCard label="Renewals soon" value={cc.renew} hint="next 45 days" icon={<RefreshCw className="size-4" />} href="/admin/documents?tab=reminders" />
      </div>
      <LinkTabs active={tab} items={TABS.map((t) => ({ ...t, href: t.key === "filings" ? "/admin/documents" : `/admin/documents?tab=${t.key}` }))} />
      {tab === "filings" && <FilingsTab sp={sp} />}
      {tab === "cases" && <CasesTab sp={sp} canEdit={canEdit} />}
      {tab === "types" && <TypesTab canEdit={canEdit} />}
      {tab === "templates" && <TemplatesTab canEdit={canEdit} />}
      {tab === "reminders" && <RemindersTab canEdit={canEdit} />}
      {tab === "reports" && <ReportsTab />}
    </div>
  );
}

/* ── Filings (the original review queue, unchanged) ─────────────────────────────────────────── */
async function FilingsTab({ sp }: { sp: SP }) {
  const status = DOC_STATUSES.includes(sp.status as (typeof DOC_STATUSES)[number]) ? sp.status : undefined;
  const [docs, counts] = await Promise.all([listDocuments(status), documentCounts()]);
  const all = Object.values(counts).reduce((a, b) => a + b, 0);
  return (
    <div>
      <LinkTabs
        active={status ?? "all"}
        items={[
          { key: "all", label: "All", href: "/admin/documents", count: all },
          ...DOC_STATUSES.map((s) => ({ key: s, label: s[0]!.toUpperCase() + s.slice(1), href: `/admin/documents?status=${s}`, count: counts[s] ?? 0 })),
        ]}
      />
      {docs.length === 0 ? (
        <EmptyState icon={<FileText className="size-5" />} title="Nothing here" body="No filings with this status right now." />
      ) : (
        <ul className="space-y-2.5">
          {docs.map((d) => (
            <li key={d.id} className={`rounded-2xl border bg-white p-4 ${d.status === "pending" ? "border-warn/40" : "border-line"}`}>
              <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 font-mono text-[11px] font-bold text-brand">{d.code}</span>
                  <div className="min-w-0">
                    <p className="font-semibold">
                      {d.type_name}{" "}
                      <span className="font-normal text-muted">
                        for{" "}
                        <Link href={`/admin/entrepreneurs/${d.user_id}`} className="font-medium text-ink hover:text-brand">
                          {d.business_name ?? d.name}
                        </Link>
                      </span>
                    </p>
                    <p className="text-[12px] text-muted">
                      {d.name} · {d.email} · submitted {timeAgo(d.submitted_at)}
                      {d.approved_at ? ` · decided ${formatDate(d.approved_at)}` : ""}
                      {d.price > 0 ? ` · service fee ${formatINR(d.price)}` : ""}
                    </p>
                    {d.document_path && (
                      <a href={d.document_path} target="_blank" className="mt-1 inline-flex items-center gap-1 text-[12px] font-semibold text-brand">
                        <Paperclip className="size-3.5" /> View uploaded file
                      </a>
                    )}
                  </div>
                </div>
                <Badge tone={DOC_TONE[d.status] ?? "muted"} className="capitalize">
                  {d.status}
                </Badge>
              </div>
              <DocumentReview id={d.id} status={d.status} number={d.registration_number} notes={d.notes} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ── Cases ──────────────────────────────────────────────────────────────────────────────────── */
async function CasesTab({ sp, canEdit }: { sp: SP; canEdit: boolean }) {
  const page = Math.max(1, Number(sp.page) || 1);
  const me = (await requirePermission("documents", "view")).uid;
  const [{ rows, total }, types, staff, pros] = await Promise.all([
    listCases({ q: sp.q, status: sp.status, type: sp.type, assignee: sp.assignee, priority: sp.priority, view: sp.view }, me, page),
    listTypes(), listStaff(), listPros(),
  ]);
  const assignees = [...staff.map((s) => ({ value: `staff:${s.id}`, label: s.name || `Staff #${s.id}` })), ...pros.map((p) => ({ value: `pro:${p.id}`, label: `${p.name} (professional)` }))];
  const active = types.filter((t) => t.is_active);
  const filtered = sp.q || sp.status || sp.type || sp.assignee || sp.priority || sp.view;
  return (
    <div className="space-y-3">
      <form className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="tab" value="cases" />
        <input name="q" defaultValue={sp.q} placeholder="Case, business, number…" className={`${filterInput} w-full sm:w-60`} />
        <AutoSubmitSelect name="status" defaultValue={sp.status ?? ""} aria-label="Status"><option value="">Any status</option><option value="open">All open</option>{CASE_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</AutoSubmitSelect>
        <AutoSubmitSelect name="type" defaultValue={sp.type ?? ""} aria-label="Kind"><option value="">Any kind</option>{types.map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}</AutoSubmitSelect>
        <AutoSubmitSelect name="assignee" defaultValue={sp.assignee ?? ""} aria-label="Looked after by"><option value="">Anyone</option><option value="me">Me</option><option value="none">Nobody</option><option value="pro">Professionals</option>{staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</AutoSubmitSelect>
        <AutoSubmitSelect name="priority" defaultValue={sp.priority ?? ""} aria-label="Priority"><option value="">Any priority</option><option value="3">High</option><option value="2">Normal</option><option value="1">Low</option></AutoSubmitSelect>
        <button className="h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-white">Filter</button>
        {filtered && <Link href="/admin/documents?tab=cases" className="text-[13px] font-medium text-muted hover:text-ink">Clear</Link>}
      </form>
      {rows.length === 0 ? (
        <EmptyState icon={<FileText className="size-5" />} title="No cases here" body={filtered ? "Nothing matches these filters." : "Filings from the Engine appear here as cases. You can also open one by hand below."} />
      ) : (
        <CaseList rows={rows} assignees={assignees} canEdit={canEdit} />
      )}
      <Pager page={page} total={total} pageSize={30} basePath="/admin/documents" params={{ tab: "cases", q: sp.q, status: sp.status, type: sp.type, assignee: sp.assignee, priority: sp.priority, view: sp.view }} />
      {canEdit && (
        <Panel title="Open a case by hand" className="mt-4">
          <NewCaseForm types={active.map((t) => ({ code: t.code, name: t.name }))} assignees={assignees} />
        </Panel>
      )}
    </div>
  );
}

/* ── Types & checklists ─────────────────────────────────────────────────────────────────────── */
async function TypesTab({ canEdit }: { canEdit: boolean }) {
  const types = await listTypes();
  const lists = await Promise.all(types.map((t) => listChecklist(t.id)));
  return (
    <div className="space-y-3">
      <p className="text-[13px] text-muted">A type is a kind of filing with the papers the client must send. Changes apply to cases opened from now on, not to ones already running.</p>
      {types.map((t, i) => (
        <details key={t.id} className="rounded-2xl border border-line bg-white">
          <summary className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-[13px]">
            <span className="rounded-lg bg-brand-50 px-2 py-1 font-mono text-[11px] font-bold text-brand">{t.code}</span>
            <span className="font-semibold">{t.name}</span>
            <span className="text-muted">{CATEGORY_LABEL[t.category] ?? t.category} · {t.sla_days} days · {t.items} papers{Number(t.fee) > 0 ? ` · ${formatINR(Number(t.fee))}` : ""}{t.recurrence !== "none" ? ` · ${RECUR_LABEL[t.recurrence]}` : ""}</span>
            <span className="ml-auto flex items-center gap-2 text-[12px] text-muted">{t.cases} case(s){!t.is_active && <Badge tone="muted">hidden</Badge>}</span>
          </summary>
          <div className="space-y-4 border-t border-line p-4">
            {canEdit ? <TypeForm t={t} /> : <p className="text-[13px] text-muted">{t.description}</p>}
            <div>
              <p className="mb-2 text-[12px] font-semibold uppercase tracking-wider text-faint">Checklist</p>
              <div className="space-y-3">
                {lists[i]!.map((k) => (canEdit ? <ChecklistForm key={k.id} typeId={t.id} item={k} /> : <p key={k.id} className="text-[13px]">{k.label}{k.required ? " *" : ""}</p>))}
                {canEdit && <div className="rounded-xl bg-mist/60 p-3"><ChecklistForm typeId={t.id} /></div>}
              </div>
            </div>
          </div>
        </details>
      ))}
      {canEdit && (
        <Panel title="Add a new kind of filing"><TypeForm /></Panel>
      )}
    </div>
  );
}

/* ── Templates ──────────────────────────────────────────────────────────────────────────────── */
async function TemplatesTab({ canEdit }: { canEdit: boolean }) {
  const [tpls, types] = await Promise.all([listTemplates(), listTypes()]);
  const topts = types.map((t) => ({ id: t.id, name: t.name }));
  return (
    <div className="space-y-3">
      <p className="text-[13px] text-muted">Ready-to-send wording and draft agreements. Open any case to fill one in with the client's details, then copy it.</p>
      {tpls.map((t) => (
        <details key={t.id} className="rounded-2xl border border-line bg-white">
          <summary className="flex cursor-pointer flex-wrap items-center gap-3 px-4 py-3 text-[13px]">
            <span className="font-semibold">{t.title}</span>
            <span className="text-muted">{t.category}{t.type_name ? ` · ${t.type_name}` : ""}</span>
            {!t.is_active && <Badge tone="muted">off</Badge>}
            <span className="ml-auto text-[12px] text-faint">updated {timeAgo(t.updated_at)}</span>
          </summary>
          <div className="border-t border-line p-4">{canEdit ? <TemplateForm t={t} types={topts} /> : <pre className="whitespace-pre-wrap text-[13px]">{t.body}</pre>}</div>
        </details>
      ))}
      {canEdit && <Panel title="Add a template"><TemplateForm types={topts} /></Panel>}
    </div>
  );
}

/* ── Reminders & renewals ───────────────────────────────────────────────────────────────────── */
async function RemindersTab({ canEdit }: { canEdit: boolean }) {
  const [pending, sent, renewals] = await Promise.all([listReminders("pending"), listReminders("sent"), listRenewals()]);
  return (
    <div className="space-y-5">
      {canEdit && <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-[13px] text-muted">The hourly job sends due reminders, queues renewals and opens the next return for repeating filings.</p><SweepButtons /></div>}
      <Panel title="Renewals & repeat filings" bodyClass="p-0">
        {renewals.length === 0 ? <p className="p-4 text-[13px] text-muted">Nothing renews yet. Completed cases with an expiry or a repeat show up here.</p> : (
          <ul className="divide-y divide-line">
            {renewals.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-[13px]">
                <Link href={`/admin/documents/cases/${r.id}`} className="min-w-0 flex-1 basis-52 font-semibold hover:text-brand">{r.type_name} <span className="font-normal text-muted">· {r.client_name ?? `#${r.client_id}`}</span></Link>
                <span className="text-muted">{formatDate(r.renewal_due_at, { day: "numeric", month: "short", year: "numeric" })}</span>
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${r.days < 0 ? "bg-sale text-white" : r.days <= 30 ? "bg-sale/10 text-sale" : "bg-mist text-muted"}`}>{r.days < 0 ? `${-r.days} days late` : `${r.days} days`}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <div className="grid gap-5 lg:grid-cols-2 [&>*]:min-w-0">
        <Panel title={`Waiting to go out (${pending.length})`} bodyClass="p-0">
          {pending.length === 0 ? <p className="p-4 text-[13px] text-muted">No reminders are queued.</p> : (
            <ul className="divide-y divide-line">
              {pending.map((r) => (
                <li key={r.id} className="flex items-start gap-2 px-4 py-2.5 text-[13px]">
                  <div className="min-w-0 flex-1"><p className="font-medium">{r.message}</p><p className="text-[12px] text-muted">{r.client_name ?? `#${r.client_id}`} · {r.kind} · {formatDate(r.remind_at, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}{r.case_code ? ` · ${r.case_code}` : ""}</p></div>
                  {canEdit && <DeleteReminder id={r.id} />}
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Sent recently" bodyClass="p-0">
          {sent.length === 0 ? <p className="p-4 text-[13px] text-muted">Nothing sent yet.</p> : (
            <ul className="divide-y divide-line">
              {sent.slice(0, 20).map((r) => (
                <li key={r.id} className="px-4 py-2.5 text-[13px]"><p className="line-clamp-2">{r.message}</p><p className="text-[12px] text-muted">{r.client_name ?? `#${r.client_id}`} · {r.sent_at ? timeAgo(r.sent_at) : ""}</p></li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}

/* ── Reports ────────────────────────────────────────────────────────────────────────────────── */
async function ReportsTab() {
  const r = await docReports(90);
  const turn = r.turn;
  const pct = turn && Number(turn.done) ? Math.round((Number(turn.within) / Number(turn.done)) * 100) : null;
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Finished (90 days)" value={Number(turn?.done ?? 0)} icon={<FolderOpen className="size-4" />} tone="ok" />
        <StatCard label="Average turnaround" value={turn?.avg_days ? `${Number(turn.avg_days).toFixed(1)} days` : "—"} hint="from opening to done" icon={<Clock3 className="size-4" />} />
        <StatCard label="On time" value={pct === null ? "—" : `${pct}%`} hint="done by the target date" tone={pct !== null && pct < 70 ? "warn" : "ok"} icon={<Clock3 className="size-4" />} />
        <StatCard label="Backlog" value={r.backlog.reduce((n, b) => n + Number(b.n), 0)} hint="open cases right now" icon={<FolderOpen className="size-4" />} />
      </div>
      <div className="grid gap-5 lg:grid-cols-2 [&>*]:min-w-0">
        <Panel title="Opened vs finished, by week">
          {r.weekly.length === 0 ? <p className="text-[13px] text-muted">No cases in the last 12 weeks.</p> : <LineSeriesChart labels={r.weekly.map((w) => w.wk)} series={[{ name: "Opened", values: r.weekly.map((w) => Number(w.opened)) }, { name: "Finished", values: r.weekly.map((w) => Number(w.done)), color: "#12b76a" }]} />}
        </Panel>
        <Panel title="Backlog by stage">
          <HBarList items={r.backlog.map((b) => ({ label: STATUS_LABEL[b.status] ?? b.status, value: Number(b.n), sub: `avg ${Math.round(Number(b.avg_age))} days old` }))} empty="Nothing waiting." />
        </Panel>
        <Panel title="Cases by kind (90 days)">
          <HBarList items={r.byType.map((t) => ({ label: t.name, value: Number(t.opened), sub: `${Number(t.done)} done${t.avg_days ? ` · ${Number(t.avg_days).toFixed(1)} days avg` : ""}` }))} color="#7c5cff" />
        </Panel>
        <Panel title="Workload by person">
          <HBarList items={r.byAssignee.map((a) => ({ label: a.name?.trim() || "Unassigned", value: Number(a.open_n), sub: `${Number(a.done_n)} finished in 90 days` }))} color="#ffb020" empty="No cases yet." />
        </Panel>
      </div>
    </div>
  );
}
