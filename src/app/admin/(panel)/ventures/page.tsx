import Link from "next/link";
import { Bot, Download, Eye, Heart, Inbox, Lightbulb, Plus } from "lucide-react";
import { can, requirePermission } from "@/features/admin/access";
import { AutoSubmitSelect } from "@/features/admin/components/ActionForm";
import { LinkTabs, PageHeader, Pager, Panel, StatCard, Table, filterInput, td, th } from "@/features/admin/components/AdminUI";
import { Badge, EmptyState } from "@/components/ui/Bits";
import { timeAgo } from "@/lib/format";
import { adminBriefs, adminRequests, adminVentures, allCategories, listAutoQuestions, listGuidesAdmin, listRoutes, listStaff, ventureStats } from "@/features/ventures/admin-queries";
import { listSectors } from "@/features/ventures/queries";
import { AutoQuestionForm, CategoryForm, NewGuideForm, NewVentureForm, PublishToggle, RequestActions, RouteForm } from "@/features/ventures/components/AdminForms";
import { BRIEF_STATUSES, REQUEST_STATUS_TONE, STATUS_LABEL, STATUS_TONE, TIER_LABEL } from "@/features/ventures/lib";

export const metadata = { title: "Future ventures" };
const TABS = [
  { key: "ventures", label: "Ideas" },
  { key: "requests", label: "Requests" },
  { key: "briefs", label: "Automation briefs" },
  { key: "guides", label: "Guided scripts" },
  { key: "setup", label: "Setup" },
];

export default async function VenturesAdminPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePermission("ventures", "view");
  const sp = await searchParams;
  const tab = TABS.some((t) => t.key === sp.tab) ? (sp.tab as string) : "ventures";
  const [canEdit, canExport, stats] = await Promise.all([can("ventures", "edit"), can("ventures", "export"), ventureStats()]);
  return (
    <div>
      <PageHeader
        title="Future ventures"
        eyebrow="Content"
        description="The modern-business portfolio at /future, the people who asked about it, the automation intake and the guided scripts agents use on calls."
        actions={canExport && (tab === "requests" || tab === "briefs") ? <Link href={`/admin/ventures/export?kind=${tab === "briefs" ? "briefs" : "requests"}`} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-white px-4 text-[13px] font-semibold hover:border-ink"><Download className="size-3.5" /> Export CSV</Link> : undefined}
      />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Ideas live" value={stats.pub} hint={`${stats.v} in total`} icon={<Lightbulb className="size-4" />} href="/admin/ventures" />
        <StatCard label="Waiting for approval" value={stats.pend} hint={`${stats.req} requests in all`} icon={<Inbox className="size-4" />} tone={stats.pend ? "warn" : "ok"} href="/admin/ventures?tab=requests&status=pending" />
        <StatCard label="New automation briefs" value={stats.newb} hint={`${stats.brief} in all`} icon={<Bot className="size-4" />} href="/admin/ventures?tab=briefs&status=new" />
        <StatCard label="Ideas picked by visitors" value={stats.picks} hint="hearts and interest picks" icon={<Heart className="size-4" />} />
      </div>
      <LinkTabs active={tab} items={TABS.map((t) => ({ ...t, href: t.key === "ventures" ? "/admin/ventures" : `/admin/ventures?tab=${t.key}` }))} />
      {tab === "ventures" && <IdeasTab sp={sp} canEdit={canEdit} />}
      {tab === "requests" && <RequestsTab sp={sp} canEdit={canEdit} />}
      {tab === "briefs" && <BriefsTab sp={sp} />}
      {tab === "guides" && <GuidesTab canEdit={canEdit} />}
      {tab === "setup" && <SetupTab canEdit={canEdit} />}
    </div>
  );
}

async function IdeasTab({ sp, canEdit }: { sp: Record<string, string | undefined>; canEdit: boolean }) {
  const [rows, cats] = await Promise.all([adminVentures({ q: sp.q, status: sp.status, cat: sp.cat }), allCategories()]);
  return (
    <div className="space-y-4">
      {canEdit && <Panel title="Add an idea"><NewVentureForm /></Panel>}
      <form className="flex flex-wrap items-center gap-2">
        <input name="q" defaultValue={sp.q} placeholder="Search ideas…" className={`${filterInput} w-full sm:w-64`} />
        <AutoSubmitSelect name="status" defaultValue={sp.status ?? ""} aria-label="Status"><option value="">Any label</option>{Object.entries(STATUS_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</AutoSubmitSelect>
        <AutoSubmitSelect name="cat" defaultValue={sp.cat ?? ""} aria-label="Category"><option value="">Any category</option>{cats.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}</AutoSubmitSelect>
        <button className="h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-white">Filter</button>
      </form>
      {rows.length === 0 ? <EmptyState icon={<Lightbulb className="size-5" />} title="No ideas match" /> : (
        <Table head={<><th className={th}>Idea</th><th className={th}>Label</th><th className={th}>Category</th><th className={th}>Views</th><th className={th}>Picks</th><th className={th}>Requests</th><th className={th}>Live</th><th className={th} /></>}>
          {rows.map((v) => (
            <tr key={v.id} className="border-t border-line">
              <td className={td}><Link href={`/admin/ventures/${v.id}`} className="font-semibold hover:text-brand">{v.name}</Link><span className="block text-[12px] text-faint">/future/{v.slug}</span></td>
              <td className={td}><Badge tone={STATUS_TONE[v.status]}>{STATUS_LABEL[v.status]}</Badge></td>
              <td className={td}>{v.category_name}</td>
              <td className={`${td} tabular-nums`}>{v.view_count}</td><td className={`${td} tabular-nums`}>{v.picks}</td><td className={`${td} tabular-nums`}>{v.requests}</td>
              <td className={td}>{v.is_published ? <Badge tone="ok">Live</Badge> : <Badge tone="muted">Draft</Badge>}</td>
              <td className={`${td} whitespace-nowrap text-right`}>{canEdit && <PublishToggle id={v.id} on={!!v.is_published} />} <Link href={`/admin/ventures/${v.id}`} className="ml-1 text-[13px] font-semibold text-brand">Edit</Link></td>
            </tr>
          ))}
        </Table>
      )}
    </div>
  );
}

async function RequestsTab({ sp, canEdit }: { sp: Record<string, string | undefined>; canEdit: boolean }) {
  const page = Math.max(1, Number(sp.page) || 1);
  const [{ rows, total }, staff] = await Promise.all([adminRequests({ q: sp.q, status: sp.status }, page), listStaff()]);
  return (
    <div className="space-y-3">
      <form className="flex flex-wrap items-center gap-2"><input type="hidden" name="tab" value="requests" />
        <input name="q" defaultValue={sp.q} placeholder="Code, name, e-mail, phone, city…" className={`${filterInput} w-full sm:w-64`} />
        <AutoSubmitSelect name="status" defaultValue={sp.status ?? ""} aria-label="Status"><option value="">Any status</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="declined">Declined</option></AutoSubmitSelect>
        <button className="h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-white">Filter</button>
      </form>
      {rows.length === 0 ? <EmptyState icon={<Inbox className="size-5" />} title="No requests yet" body="When a visitor asks for details and pricing it lands here, together with a CRM lead and an enquiry." /> : rows.map((r) => (
        <article key={r.id} className="rounded-2xl border border-line bg-white p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0"><p className="font-semibold">{r.name} <span className="font-normal text-faint">· {r.code} · {timeAgo(r.created_at)}</span></p><p className="text-[13px] text-muted">{r.ventures}</p></div>
            <div className="flex items-center gap-2"><Badge tone={REQUEST_STATUS_TONE[r.status]}>{r.status}</Badge><Badge tone="muted">{r.pipeline}</Badge></div>
          </div>
          <p className="mt-2 text-[13px] text-muted">{[r.phone, r.email, r.city].filter(Boolean).join(" · ")}{r.budget_band && ` · budget ${r.budget_band}`}{r.timeline && ` · ${r.timeline}`}{r.member && ` · member ${r.member}`}</p>
          {r.message && <p className="mt-1.5 rounded-xl bg-mist p-3 text-[13.5px]">{r.message}</p>}
          {r.decline_reason && <p className="mt-1.5 text-[12.5px] text-muted">Declined: {r.decline_reason}</p>}
          <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
            {canEdit ? <RequestActions r={r} staff={staff.map((s) => ({ value: s.id, label: s.name }))} /> : <span className="text-[12.5px] text-muted">View only</span>}
            <p className="text-[12.5px]">{r.lead_id && <Link href={`/admin/leads/${r.lead_id}`} className="font-semibold text-brand">CRM lead</Link>}{r.enquiry_id && <> · <Link href={`/admin/enquiries/${r.enquiry_id}`} className="font-semibold text-brand">Enquiry</Link></>}</p>
          </div>
        </article>
      ))}
      <Pager page={page} total={total} pageSize={20} basePath="/admin/ventures" params={{ tab: "requests", q: sp.q, status: sp.status }} />
    </div>
  );
}

async function BriefsTab({ sp }: { sp: Record<string, string | undefined> }) {
  const page = Math.max(1, Number(sp.page) || 1);
  const [{ rows, total }, routes] = await Promise.all([adminBriefs({ q: sp.q, status: sp.status, team: sp.team }, page), listRoutes()]);
  return (
    <div className="space-y-3">
      <form className="flex flex-wrap items-center gap-2"><input type="hidden" name="tab" value="briefs" />
        <input name="q" defaultValue={sp.q} placeholder="Code, business, contact…" className={`${filterInput} w-full sm:w-64`} />
        <AutoSubmitSelect name="status" defaultValue={sp.status ?? ""} aria-label="Status"><option value="">Any status</option>{BRIEF_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}</AutoSubmitSelect>
        <AutoSubmitSelect name="team" defaultValue={sp.team ?? ""} aria-label="Team"><option value="">Any team</option>{[...new Map(routes.map((r) => [r.team_key, r.team_label])).entries()].map(([k, l]) => <option key={k} value={k}>{l}</option>)}</AutoSubmitSelect>
        <button className="h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-white">Filter</button>
      </form>
      {rows.length === 0 ? <EmptyState icon={<Bot className="size-5" />} title="No briefs yet" body="Businesses that fill in /automate-my-business show up here, scored and routed." /> : (
        <Table head={<><th className={th}>Brief</th><th className={th}>Score</th><th className={th}>Team</th><th className={th}>Specialist</th><th className={th}>Status</th><th className={th}>When</th></>}>
          {rows.map((b) => (
            <tr key={b.id} className="border-t border-line">
              <td className={td}><Link href={`/admin/ventures/briefs/${b.id}`} className="font-semibold hover:text-brand">{b.business_name}</Link><span className="block text-[12px] text-faint">{b.code} · {b.contact_name}{b.city ? ` · ${b.city}` : ""}</span></td>
              <td className={td}><Badge tone={b.tier === "strong" ? "ok" : b.tier === "good" ? "brand" : "muted"}>{b.score} · {TIER_LABEL[b.tier]}</Badge></td>
              <td className={td}>{b.team_label ?? "-"}</td><td className={td}>{b.assignee_name ?? <span className="text-faint">Unassigned</span>}</td>
              <td className={td}><Badge tone={b.status === "new" ? "warn" : b.status === "won" ? "ok" : "muted"}>{b.status}</Badge></td>
              <td className={`${td} whitespace-nowrap text-muted`}>{timeAgo(b.created_at)}</td>
            </tr>
          ))}
        </Table>
      )}
      <Pager page={page} total={total} pageSize={25} basePath="/admin/ventures" params={{ tab: "briefs", q: sp.q, status: sp.status, team: sp.team }} />
    </div>
  );
}

async function GuidesTab({ canEdit }: { canEdit: boolean }) {
  const guides = await listGuidesAdmin();
  return (
    <div className="space-y-4">
      <p className="text-[13.5px] text-muted">Agents open these at <Link href="/admin/support/guide" className="font-semibold text-brand">Support → Guided scripts</Link>. Edit the words, questions and answers here; changes show on the next call. Save as a new version to keep the history.</p>
      {canEdit && <Panel title="Add a guide"><NewGuideForm /></Panel>}
      <Table head={<><th className={th}>Guide</th><th className={th}>Group</th><th className={th}>Version</th><th className={th}>Questions</th><th className={th}>Calls</th><th className={th}>Helpful</th><th className={th}>Avg call</th><th className={th} /></>}>
        {guides.map((g) => {
          const rated = g.helpful + g.unhelpful;
          return (
            <tr key={g.id} className="border-t border-line">
              <td className={td}><Link href={`/admin/ventures/guides/${g.id}`} className="font-semibold hover:text-brand">{g.name}</Link>{!g.is_active && <Badge tone="muted" className="ml-2">Hidden</Badge>}{g.status === "draft" && <Badge tone="warn" className="ml-2">Draft</Badge>}<span className="block text-[12px] text-faint">{g.last_run ? `last used ${timeAgo(g.last_run)}` : "never used"}</span></td>
              <td className={td}>{g.category}</td><td className={td}>v{g.version}</td><td className={`${td} tabular-nums`}>{g.questions}</td><td className={`${td} tabular-nums`}>{g.runs}</td>
              <td className={`${td} tabular-nums`}>{rated ? `${Math.round((g.helpful / rated) * 100)}% of ${rated}` : "-"}</td>
              <td className={`${td} tabular-nums`}>{g.avg_seconds ? `${Math.floor(g.avg_seconds / 60)}:${String(g.avg_seconds % 60).padStart(2, "0")}` : "-"}</td>
              <td className={`${td} text-right`}><Link href={`/admin/support/guide?g=${g.slug}`} className="mr-3 text-[13px] font-semibold text-muted hover:text-ink"><Eye className="inline size-3.5" /> Try</Link><Link href={`/admin/ventures/guides/${g.id}`} className="text-[13px] font-semibold text-brand">Edit</Link></td>
            </tr>
          );
        })}
      </Table>
    </div>
  );
}

async function SetupTab({ canEdit }: { canEdit: boolean }) {
  const [cats, routes, questions, sectors] = await Promise.all([allCategories(), listRoutes(), listAutoQuestions(), listSectors()]);
  const sectorOpts = sectors.map((s) => ({ value: s.slug, label: s.name }));
  if (!canEdit) return <p className="text-[13.5px] text-muted">You can see the setup but not change it.</p>;
  return (
    <div className="space-y-6">
      <Panel title="Categories"><div className="space-y-3">{cats.map((c) => <CategoryForm key={c.id} c={c} />)}<div className="border-t border-line pt-3"><CategoryForm /></div></div></Panel>
      <Panel title="Where automation briefs go" action={<span className="text-[12px] text-muted">First matching rule wins (sector + score)</span>}>
        <div className="space-y-3">{routes.map((r) => <RouteForm key={r.id} r={r} />)}<RouteForm /></div>
      </Panel>
      <Panel title="Automation questionnaire" action={<span className="text-[12px] text-muted">{questions.length} questions · /automate-my-business</span>}>
        <div className="space-y-2">{questions.map((q) => <AutoQuestionForm key={q.id} q={q} sectors={sectorOpts} />)}<AutoQuestionForm sectors={sectorOpts} /></div>
      </Panel>
      <p className="flex items-center gap-1.5 text-[12.5px] text-muted"><Plus className="size-3.5" /> Switches for these pages are under <Link href="/admin/flags" className="font-semibold text-brand">Feature switches</Link>: ventures_public, ventures_requests, automate_intake, guide_console.</p>
    </div>
  );
}
