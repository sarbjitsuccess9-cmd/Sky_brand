import Link from "next/link";
import { Briefcase, Clock, Download, Flame, Inbox, UserX } from "lucide-react";
import { can, requirePermission } from "@/features/admin/access";
import { LinkTabs, PageHeader, Pager, Panel, StatCard, filterInput } from "@/features/admin/components/AdminUI";
import { AutoSubmitSelect } from "@/features/admin/components/ActionForm";
import { FunnelChart, HBarList, LineSeriesChart } from "@/features/admin/components/Charts";
import { query } from "@/lib/db";
import { getSession } from "@/lib/session";
import { formatINR } from "@/lib/format";
import { syncLegacyLeads } from "@/features/leads/core";
import { boardData, filterOptions, leadReports, leadStats, leadViews, listLeads, listSources, listStaff, listStages, myTasks } from "@/features/leads/queries";
import { LeadBoard } from "@/features/leads/components/LeadBoard";
import {
  AssignRuleForm, DeleteView, ImportForm, LeadForm, LeadList, RescoreButton, SaveViewForm, ScoreRuleForm, SourceEditor, StageEditor, SweepButtons, TaskToggle,
  type AssignRuleRow, type ScoreRuleRow,
} from "@/features/leads/components/LeadForms";
import { EmptyState } from "@/components/ui/Bits";
import { FILTER_KEYS, PRIORITIES, type LeadFilters } from "@/features/leads/types";

export const metadata = { title: "Leads" };

const TABS = [
  { key: "board", label: "Pipeline" },
  { key: "list", label: "All leads" },
  { key: "tasks", label: "Follow-ups" },
  { key: "reports", label: "Reports" },
  { key: "rules", label: "Rules & sources" },
  { key: "import", label: "Add & import" },
];

export default async function LeadsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePermission("leads", "view");
  const sp = await searchParams;
  const tab = TABS.some((t) => t.key === sp.tab) ? (sp.tab as string) : "board";
  const s = await getSession();
  const me = s?.uid ?? 0;
  await syncLegacyLeads();
  const [canEdit, canDelete, canExport, stats] = await Promise.all([can("leads", "edit"), can("leads", "delete"), can("leads", "export"), leadStats(me)]);
  const filters: LeadFilters = {};
  for (const k of FILTER_KEYS) if (sp[k]) filters[k] = sp[k];
  const active: Record<string, string> = Object.fromEntries(Object.entries(filters).filter(([, v]) => v) as [string, string][]);
  const exportHref = `/admin/leads/export?${new URLSearchParams(active).toString()}`;

  return (
    <div>
      <PageHeader
        title="Leads"
        description="Everyone who asked us something — contact forms, call-backs, chats, ads, webinars, “become a seller” — in one pipeline, with an owner and a clock."
        actions={canExport ? <Link href={exportHref} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-white px-4 text-[13px] font-semibold hover:border-ink"><Download className="size-3.5" /> Export CSV</Link> : undefined}
      />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard label="Open leads" value={stats.open} hint={`${stats.today} new today`} icon={<Briefcase className="size-4" />} href="/admin/leads?open=1&tab=list" />
        <StatCard label="Mine" value={stats.mine} hint="open and yours" icon={<Inbox className="size-4" />} tone="brand" href="/admin/leads?owner=me&open=1&tab=list" />
        <StatCard label="Hot leads" value={stats.hot} hint="score 60 or more" icon={<Flame className="size-4" />} tone="ok" href="/admin/leads?min=60&open=1&tab=list" />
        <StatCard label="Waiting too long" value={stats.late} hint="no reply within the time" icon={<Clock className="size-4" />} tone={stats.late ? "sale" : "ok"} href="/admin/leads?overdue=1&tab=list" />
        <StatCard label="Nobody owns" value={stats.unowned} hint={`${stats.tasks} follow-ups overdue`} icon={<UserX className="size-4" />} tone={stats.unowned ? "warn" : "ok"} href="/admin/leads?owner=none&open=1&tab=list" />
      </div>
      <LinkTabs active={tab} items={TABS.map((t) => ({ ...t, href: t.key === "board" ? "/admin/leads" : `/admin/leads?tab=${t.key}` }))} />
      {(tab === "board" || tab === "list") && <PipelineTab tab={tab} sp={sp} filters={filters} active={active} me={me} canEdit={canEdit} canDelete={canDelete} />}
      {tab === "tasks" && <TasksTab me={me} />}
      {tab === "reports" && <ReportsTab days={[7, 30, 90, 365].includes(Number(sp.days)) ? Number(sp.days) : 30} />}
      {tab === "rules" && <RulesTab canEdit={canEdit} />}
      {tab === "import" && <ImportTab canEdit={canEdit} />}
    </div>
  );
}

async function PipelineTab({ tab, sp, filters, active, me, canEdit, canDelete, qs }: { tab: string; sp: Record<string, string | undefined>; filters: LeadFilters; active: Record<string, string>; me: number; canEdit: boolean; canDelete: boolean; qs: (e: Record<string, string>) => string }) {
  const [stages, sources, staff, opts, views] = await Promise.all([listStages(), listSources(), listStaff(), filterOptions(), leadViews(me)]);
  const srcMap = Object.fromEntries(sources.map((x) => [x.source_key, x.label]));
  const page = Math.max(1, Number(sp.page) || 1);
  const shown = stages.filter((x) => x.is_active);
  const filtered = Object.keys(active).length > 0;
  return (
    <div className="space-y-4">
      <form className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="tab" value={tab} />
        <input name="q" defaultValue={sp.q} placeholder="Name, phone, e-mail, company…" className={`${filterInput} w-full sm:w-60`} />
        {tab === "list" && (
          <AutoSubmitSelect name="stage" defaultValue={sp.stage ?? ""} aria-label="Stage"><option value="">Any stage</option>{stages.map((x) => <option key={x.stage_key} value={x.stage_key}>{x.label}</option>)}</AutoSubmitSelect>
        )}
        <AutoSubmitSelect name="source" defaultValue={sp.source ?? ""} aria-label="Source"><option value="">Any source</option>{sources.map((x) => <option key={x.source_key} value={x.source_key}>{x.label}</option>)}</AutoSubmitSelect>
        <AutoSubmitSelect name="owner" defaultValue={sp.owner ?? ""} aria-label="Owner"><option value="">Any owner</option><option value="me">Mine</option><option value="none">Nobody</option>{staff.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</AutoSubmitSelect>
        <AutoSubmitSelect name="priority" defaultValue={sp.priority ?? ""} aria-label="Priority"><option value="">Any priority</option>{PRIORITIES.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}</AutoSubmitSelect>
        {opts.tags.length > 0 && <AutoSubmitSelect name="tag" defaultValue={sp.tag ?? ""} aria-label="Tag"><option value="">Any tag</option>{opts.tags.map((t) => <option key={t} value={t}>#{t}</option>)}</AutoSubmitSelect>}
        {opts.states.length > 0 && <AutoSubmitSelect name="state" defaultValue={sp.state ?? ""} aria-label="State"><option value="">Any state</option>{opts.states.map((t) => <option key={t} value={t}>{t}</option>)}</AutoSubmitSelect>}
        <AutoSubmitSelect name="overdue" defaultValue={sp.overdue ?? ""} aria-label="Late"><option value="">On time or late</option><option value="1">Late only</option></AutoSubmitSelect>
        <AutoSubmitSelect name="dup" defaultValue={sp.dup ?? ""} aria-label="Repeats"><option value="">With repeats</option><option value="1">Repeats only</option></AutoSubmitSelect>
        <input type="date" name="from" defaultValue={sp.from} aria-label="From date" className={filterInput} />
        <input type="date" name="to" defaultValue={sp.to} aria-label="To date" className={filterInput} />
        <button className="h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-white">Filter</button>
        {filtered && <Link href={tab === "list" ? "/admin/leads?tab=list" : "/admin/leads"} className="text-[13px] font-medium text-muted hover:text-ink">Clear</Link>}
        {tab === "list" && (
          <AutoSubmitSelect name="sort" defaultValue={sp.sort ?? "new"} aria-label="Sort"><option value="new">Newest</option><option value="score">Best score</option><option value="followup">Next follow-up</option><option value="sla">Reply due</option><option value="activity">Last touched</option></AutoSubmitSelect>
        )}
      </form>

      {(views.length > 0 || canEdit) && (
        <div className="flex flex-wrap items-center gap-2 text-[12px]">
          {views.map((v) => {
            let f: Record<string, string> = {};
            try { f = JSON.parse(v.filters) as Record<string, string>; } catch { /* ignore */ }
            const { tab: vt, ...rest } = f;
            return (
              <span key={v.id} className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 ring-1 ring-line">
                <Link href={`/admin/leads?${new URLSearchParams({ ...rest, tab: vt ?? "list" }).toString()}`} className="font-semibold text-ink hover:text-brand">{v.name}</Link>
                {v.is_shared ? <span className="text-faint">shared</span> : null}
                {canEdit && v.staff_id === me && <DeleteView id={v.id} />}
              </span>
            );
          })}
          {canEdit && filtered && <details className="inline-block"><summary className="cursor-pointer rounded-full px-3 py-1 font-semibold text-brand ring-1 ring-brand/30">Save this view</summary><div className="mt-2"><SaveViewForm filters={active} tab={tab} /></div></details>}
        </div>
      )}

      {tab === "board" ? <BoardSection filters={filters} me={me} stages={shown} srcMap={srcMap} canEdit={canEdit} /> : <ListSection filters={filters} me={me} sort={sp.sort} page={page} stages={stages} srcMap={srcMap} staff={staff} canEdit={canEdit} canDelete={canDelete} active={active} />}
    </div>
  );
}

async function BoardSection({ filters, me, stages, srcMap, canEdit }: { filters: LeadFilters; me: number; stages: Awaited<ReturnType<typeof listStages>>; srcMap: Record<string, string>; canEdit: boolean }) {
  const { cards, counts } = await boardData(filters, me, stages);
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  if (total === 0) return <EmptyState icon={<Briefcase className="size-5" />} title="No leads match" body="New contact forms, call-backs, chats and ad enquiries land here on their own." />;
  return <LeadBoard stages={stages} cards={cards} counts={counts} sources={srcMap} canEdit={canEdit} />;
}

async function ListSection({ filters, me, sort, page, stages, srcMap, staff, canEdit, canDelete, active }: { filters: LeadFilters; me: number; sort?: string; page: number; stages: Awaited<ReturnType<typeof listStages>>; srcMap: Record<string, string>; staff: { id: number; name: string }[]; canEdit: boolean; canDelete: boolean; active: Record<string, string> }) {
  const { rows, total } = await listLeads(filters, { me, sort, page, pageSize: 25 });
  if (!rows.length) return <EmptyState icon={<Briefcase className="size-5" />} title="No leads match" body="Try clearing a filter." />;
  return (
    <>
      <LeadList rows={rows} stages={stages} sources={srcMap} staff={staff} canEdit={canEdit} canDelete={canDelete} />
      <Pager page={page} total={total} pageSize={25} basePath="/admin/leads" params={{ ...active, tab: "list", sort }} />
    </>
  );
}

async function TasksTab({ me }: { me: number }) {
  const [mine, all] = await Promise.all([myTasks(me, "mine"), myTasks(me, "all")]);
  const Row = ({ t }: { t: (typeof mine)[number] }) => (
    <li className="flex items-center gap-3 px-3 py-2.5 text-[13px]">
      <TaskToggle id={t.id} done={false} title={t.title} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{t.title}</p>
        <p className="truncate text-[12px] text-muted"><Link href={`/admin/leads/${t.lead_id}`} className="hover:text-brand">{t.lead_name}</Link>{t.staff_name?.trim() ? ` · ${t.staff_name}` : ""}</p>
      </div>
      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${t.overdue ? "bg-sale/10 text-sale" : "bg-mist text-muted"}`}>{t.overdue ? "Overdue · " : ""}{new Date(t.due_at.replace(" ", "T")).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span>
    </li>
  );
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title={`My follow-ups (${mine.length})`} bodyClass="p-0">
        {mine.length === 0 ? <p className="p-4 text-[13px] text-muted">Nothing due. Set a follow-up from any lead.</p> : <ul className="divide-y divide-line">{mine.map((t) => <Row key={t.id} t={t} />)}</ul>}
      </Panel>
      <Panel title={`Everyone's open follow-ups (${all.length})`} bodyClass="p-0">
        {all.length === 0 ? <p className="p-4 text-[13px] text-muted">Nothing scheduled.</p> : <ul className="divide-y divide-line">{all.map((t) => <Row key={t.id} t={t} />)}</ul>}
      </Panel>
    </div>
  );
}

async function ReportsTab({ days }: { days: number }) {
  const r = await leadReports(days);
  const rangeCost = (m: number) => (m * days) / 30;
  const labels = r.daily.map((d) => String(d.d).slice(5, 10));
  const total = r.byStage.reduce((a, b) => a + Number(b.n), 0);
  const by = new Map(r.byStage.map((x) => [x.stage_key, Number(x.n)]));
  const open = r.stages.filter((x) => x.kind === "open" && x.is_active);
  // “reached” = currently in this open stage or any later one, or won
  const reached = open.map((s, i) => ({ label: s.label, value: open.slice(i).reduce((a, x) => a + (by.get(x.stage_key) ?? 0), 0) + r.stages.filter((x) => x.kind === "won").reduce((a, x) => a + (by.get(x.stage_key) ?? 0), 0) }));
  const wonN = r.stages.filter((x) => x.kind === "won").reduce((a, x) => a + (by.get(x.stage_key) ?? 0), 0);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-[13px]">
        {[7, 30, 90, 365].map((d) => <Link key={d} href={`/admin/leads?tab=reports&days=${d}`} className={`rounded-full px-3.5 py-1.5 font-semibold ${d === days ? "bg-ink text-white" : "bg-white text-muted ring-1 ring-line hover:text-ink"}`}>{d === 365 ? "1 year" : `${d} days`}</Link>)}
        <span className="text-muted">{total.toLocaleString("en-IN")} leads (repeats not counted twice)</span>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="New leads per day"><LineSeriesChart labels={labels.length ? labels : ["—"]} series={[{ name: "New leads", values: r.daily.length ? r.daily.map((d) => Number(d.n)) : [0] }, { name: "Won", values: r.daily.length ? r.daily.map((d) => Number(d.won ?? 0)) : [0], color: "#12b76a" }]} /></Panel>
        <Panel title="Where they get to"><FunnelChart steps={[...reached, { label: "Won", value: wonN }].filter((x, i, a) => i === 0 || x.label !== a[i - 1]!.label)} /></Panel>
      </div>
      <Panel title="Which source pays off" bodyClass="p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-[13px]">
            <thead className="border-b border-line bg-mist/60 text-left text-[11px] uppercase tracking-wider text-faint"><tr>{["Source", "Leads", "Won", "Win rate", "Avg score", "First reply", "Won value", "Spend", "Return"].map((h) => <th key={h} className="px-3 py-2.5 font-semibold">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">
              {r.bySource.map((s) => {
                const spend = rangeCost(s.cost);
                const ret = spend > 0 ? ((s.won_value - spend) / spend) * 100 : null;
                return (
                  <tr key={s.source_key}>
                    <td className="px-3 py-2.5 font-medium">{s.label}</td><td className="px-3 py-2.5 tabular-nums">{s.n}</td><td className="px-3 py-2.5 tabular-nums">{s.won}</td>
                    <td className="px-3 py-2.5 tabular-nums">{s.n ? `${Math.round((s.won / s.n) * 100)}%` : "—"}</td><td className="px-3 py-2.5 tabular-nums">{s.avg_score}</td>
                    <td className="px-3 py-2.5 tabular-nums">{s.mins === null ? "—" : s.mins < 90 ? `${Math.round(s.mins)} min` : `${(s.mins / 60).toFixed(1)} h`}</td>
                    <td className="px-3 py-2.5 tabular-nums">{s.won_value ? formatINR(s.won_value) : "—"}</td><td className="px-3 py-2.5 tabular-nums">{spend ? formatINR(Math.round(spend)) : "—"}</td>
                    <td className={`px-3 py-2.5 font-semibold tabular-nums ${ret === null ? "text-faint" : ret >= 0 ? "text-ok" : "text-sale"}`}>{ret === null ? "—" : `${ret >= 0 ? "+" : ""}${Math.round(ret)}%`}</td>
                  </tr>
                );
              })}
              {r.bySource.length === 0 && <tr><td colSpan={9} className="px-3 py-6 text-center text-muted">No leads in this range.</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="border-t border-line px-3 py-2 text-[12px] text-muted">Spend is the monthly cost you set for a source (Rules &amp; sources), prorated to this range. Return = (won value − spend) ÷ spend.</p>
      </Panel>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Leads by source"><HBarList items={r.bySource.filter((s) => s.n > 0).map((s) => ({ label: s.label, value: s.n, sub: `${s.won} won` }))} /></Panel>
        <Panel title="Team workload" bodyClass="p-0">
          <div className="overflow-x-auto"><table className="w-full min-w-[420px] text-[13px]">
            <thead className="border-b border-line bg-mist/60 text-left text-[11px] uppercase tracking-wider text-faint"><tr>{["Person", "Leads", "Open", "Late", "Won", "First reply"].map((h) => <th key={h} className="px-3 py-2.5 font-semibold">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">
              {r.byStaff.map((p) => <tr key={p.staff_id}><td className="px-3 py-2.5 font-medium">{p.name}</td><td className="px-3 py-2.5 tabular-nums">{p.total}</td><td className="px-3 py-2.5 tabular-nums">{Number(p.open_n)}</td><td className={`px-3 py-2.5 tabular-nums ${Number(p.late) ? "font-semibold text-sale" : ""}`}>{Number(p.late)}</td><td className="px-3 py-2.5 tabular-nums">{Number(p.won)}</td><td className="px-3 py-2.5 tabular-nums">{p.mins === null ? "—" : `${Math.round(Number(p.mins))} min`}</td></tr>)}
              {r.byStaff.length === 0 && <tr><td colSpan={6} className="px-3 py-6 text-center text-muted">No owned leads in this range.</td></tr>}
            </tbody>
          </table></div>
        </Panel>
      </div>
    </div>
  );
}

async function RulesTab({ canEdit }: { canEdit: boolean }) {
  const [stages, sources, staff, roles, score, assign] = await Promise.all([
    listStages(), listSources(), listStaff(),
    query<{ role_key: string; label: string }>("SELECT role_key, label FROM sky_staff_roles WHERE is_active = 1 ORDER BY sort_order, label"),
    query<ScoreRuleRow>("SELECT id, label, field, op, value, points, is_active FROM sky_lead_scoring_rules ORDER BY sort_order, id"),
    query<AssignRuleRow>("SELECT id, label, priority, match_source, match_interest, match_state, match_city, min_score, role_key, staff_id, is_active FROM sky_lead_assign_rules ORDER BY priority, id"),
  ]);
  if (!canEdit)
    return <p className="rounded-2xl border border-line bg-white p-4 text-[13px] text-muted">You can see the pipeline but not change its rules. Ask a manager for edit access to Leads.</p>;
  return (
    <div className="space-y-4">
      <Panel title="Pipeline stages" action={<SweepButtons />}>
        <div className="space-y-3">{stages.map((s) => <StageEditor key={s.stage_key} s={s} />)}</div>
        <details className="mt-3 border-t border-line pt-3"><summary className="cursor-pointer text-[13px] font-semibold text-brand">Add a stage</summary><div className="mt-2"><StageEditor /></div></details>
      </Panel>
      <Panel title="Who gets a lead" action={<span className="text-[12px] text-muted">First matching rule wins. Leads go to the staff member with the fewest open leads (people serving the lead&apos;s city or state first).</span>}>
        <div className="space-y-4 divide-y divide-line">{assign.map((r) => <div key={r.id} className="pt-4 first:pt-0"><AssignRuleForm r={r} roles={roles} staff={staff} /></div>)}</div>
        <details className="mt-3 border-t border-line pt-3"><summary className="cursor-pointer text-[13px] font-semibold text-brand">Add a rule</summary><div className="mt-2"><AssignRuleForm roles={roles} staff={staff} /></div></details>
      </Panel>
      <Panel title="Lead scoring" action={<RescoreButton />}>
        <p className="mb-3 text-[12.5px] text-muted">Every rule that matches adds its points (score is kept between 0 and 100). 60+ is hot, 30+ is warm.</p>
        <div className="space-y-3">{score.map((r) => <ScoreRuleForm key={r.id} r={r} />)}</div>
        <details className="mt-3 border-t border-line pt-3"><summary className="cursor-pointer text-[13px] font-semibold text-brand">Add a scoring rule</summary><div className="mt-2"><ScoreRuleForm /></div></details>
      </Panel>
      <Panel title="Sources, response times & spend">
        <div className="space-y-3">{sources.map((s) => <SourceEditor key={s.source_key} s={s} roles={roles} />)}</div>
      </Panel>
    </div>
  );
}

async function ImportTab({ canEdit }: { canEdit: boolean }) {
  if (!canEdit) return <p className="rounded-2xl border border-line bg-white p-4 text-[13px] text-muted">You need edit access to add or import leads.</p>;
  const [staff, sources] = await Promise.all([listStaff(), listSources()]);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Add one lead"><LeadForm staff={staff} sources={sources} /></Panel>
      <Panel title="Import from a spreadsheet"><ImportForm /></Panel>
    </div>
  );
}
