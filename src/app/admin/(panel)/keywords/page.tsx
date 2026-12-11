import Link from "next/link";
import { Download, Search, Sparkles, Target, TrendingUp, TriangleAlert } from "lucide-react";
import { can, requirePermission } from "@/features/admin/access";
import { LinkTabs, PageHeader, Pager, Panel, StatCard, filterInput } from "@/features/admin/components/AdminUI";
import { AutoSubmitSelect } from "@/features/admin/components/ActionForm";
import { LineSeriesChart } from "@/features/admin/components/Charts";
import { flag } from "@/features/admin/flags";
import { cannibalisation, keywordStats, listClusters, listKeywords, listStaffOptions, mineSearches, rankTrend, unmappedPages } from "@/features/keywords/queries";
import { ClusterForm, DeleteClusterForm, ImportForm, KeywordForm, KeywordTable, MineTable, RankDelta, RankForm, StatusPill, SuggestButton } from "@/features/keywords/components/KeywordForms";
import { KW_INTENTS, KW_STATUSES, KW_STATUS_LABEL, posLabel } from "@/features/keywords/types";
import { formatCompact } from "@/lib/format";

export const metadata = { title: "Keywords" };

const TABS = [
  { key: "bank", label: "Keyword bank" },
  { key: "clusters", label: "Clusters" },
  { key: "map", label: "Pages & clashes" },
  { key: "ranks", label: "Rank tracker" },
  { key: "search", label: "What people search" },
  { key: "import", label: "Import & export" },
];

export default async function KeywordsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePermission("keywords", "view");
  const sp = await searchParams;
  const tab = TABS.some((t) => t.key === sp.tab) ? (sp.tab as string) : "bank";
  const [canEdit, canDelete, canExport, canSeo, stats] = await Promise.all([can("keywords", "edit"), can("keywords", "delete"), can("keywords", "export"), can("seo", "edit"), keywordStats()]);

  return (
    <div>
      <PageHeader
        title="Keywords"
        description="The words people use to find a business like yours — which page should win each one, where we rank, and what visitors search that we don't answer yet."
        actions={canExport ? <Link href="/admin/keywords/export?kind=keywords" className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-white px-4 text-[13px] font-semibold hover:border-ink"><Download className="size-3.5" /> Export CSV</Link> : undefined}
      />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard label="Keywords in the bank" value={stats.total.toLocaleString("en-IN")} hint={`${stats.working} being worked on`} icon={<Target className="size-4" />} href="/admin/keywords" />
        <StatCard label="Searches a month" value={formatCompact(stats.volume)} hint="across the bank (as entered)" icon={<Search className="size-4" />} tone="ok" />
        <StatCard label="In the top 10" value={`${stats.top10} / ${stats.tracked}`} hint="of tracked keywords" icon={<TrendingUp className="size-4" />} tone="brand" href="/admin/keywords?tab=ranks" />
        <StatCard label="No page chosen" value={stats.unmapped} hint="target keywords with no page" icon={<Sparkles className="size-4" />} tone="warn" href="/admin/keywords?tab=bank&status=&mapped=no" />
        <StatCard label="Pages clashing" value={stats.clashes} hint="one phrase, two pages" icon={<TriangleAlert className="size-4" />} tone={stats.clashes ? "sale" : "ok"} href="/admin/keywords?tab=map" />
      </div>
      <LinkTabs active={tab} items={TABS.map((t) => ({ ...t, href: t.key === "bank" ? "/admin/keywords" : `/admin/keywords?tab=${t.key}` }))} />
      {tab === "bank" && <BankTab sp={sp} canEdit={canEdit} canDelete={canDelete} />}
      {tab === "clusters" && <ClustersTab canEdit={canEdit} canDelete={canDelete} />}
      {tab === "map" && <MapTab canEdit={canEdit} />}
      {tab === "ranks" && <RanksTab canEdit={canEdit} />}
      {tab === "search" && <SearchTab days={[7, 30, 90].includes(Number(sp.days)) ? Number(sp.days) : 30} canEdit={canEdit} canSeo={canSeo} />}
      {tab === "import" && <ImportTab canEdit={canEdit} canExport={canExport} />}
    </div>
  );
}

async function BankTab({ sp, canEdit, canDelete }: { sp: Record<string, string | undefined>; canEdit: boolean; canDelete: boolean }) {
  const page = Math.max(1, Number(sp.page) || 1);
  const [{ rows, total }, clusters, staff] = await Promise.all([listKeywords({ q: sp.q, status: sp.status, intent: sp.intent, cluster: sp.cluster, owner: sp.owner, mapped: sp.mapped, sort: sp.sort, page, pageSize: 25 }), listClusters(), listStaffOptions()]);
  const filtered = Boolean(sp.q || sp.status || sp.intent || sp.cluster || sp.owner || sp.mapped);
  return (
    <div className="space-y-4">
      {canEdit && (
        <details className="rounded-2xl border border-line bg-white p-4" open={rows.length === 0 && !filtered}>
          <summary className="cursor-pointer text-[14px] font-semibold">Add a keyword</summary>
          <div className="mt-3"><KeywordForm clusters={clusters} staff={staff} /></div>
        </details>
      )}
      <form className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="tab" value="bank" />
        <input name="q" defaultValue={sp.q} placeholder="Search keywords and notes…" className={`${filterInput} w-full sm:w-64`} />
        <AutoSubmitSelect name="status" defaultValue={sp.status ?? ""} aria-label="Status"><option value="">Any status</option>{KW_STATUSES.map((s) => <option key={s} value={s}>{KW_STATUS_LABEL[s]}</option>)}</AutoSubmitSelect>
        <AutoSubmitSelect name="intent" defaultValue={sp.intent ?? ""} aria-label="Intent"><option value="">Any intent</option>{KW_INTENTS.map((s) => <option key={s} value={s}>{s}</option>)}</AutoSubmitSelect>
        <AutoSubmitSelect name="cluster" defaultValue={sp.cluster ?? ""} aria-label="Cluster"><option value="">Any cluster</option><option value="none">No cluster</option>{clusters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</AutoSubmitSelect>
        <AutoSubmitSelect name="mapped" defaultValue={sp.mapped ?? ""} aria-label="Page"><option value="">Any mapping</option><option value="yes">Has a page</option><option value="no">No page yet</option><option value="clash">Pages clash</option></AutoSubmitSelect>
        <AutoSubmitSelect name="sort" defaultValue={sp.sort ?? "updated"} aria-label="Sort"><option value="updated">Recently changed</option><option value="volume">Most searches</option><option value="priority">Highest priority</option><option value="rank">Best rank</option><option value="difficulty">Easiest first</option><option value="term">A–Z</option></AutoSubmitSelect>
        <button className="h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-white">Filter</button>
        {filtered && <Link href="/admin/keywords" className="text-[13px] font-medium text-muted hover:text-ink">Clear</Link>}
        <span className="ml-auto text-[12.5px] text-muted">{total.toLocaleString("en-IN")} keyword{total === 1 ? "" : "s"}</span>
      </form>
      <KeywordTable rows={rows} clusters={clusters.map((c) => ({ id: c.id, name: c.name }))} staff={staff} canEdit={canEdit} canDelete={canDelete} />
      <Pager page={page} total={total} pageSize={25} basePath="/admin/keywords" params={{ tab: "bank", q: sp.q, status: sp.status, intent: sp.intent, cluster: sp.cluster, owner: sp.owner, mapped: sp.mapped, sort: sp.sort }} />
    </div>
  );
}

async function ClustersTab({ canEdit, canDelete }: { canEdit: boolean; canDelete: boolean }) {
  const clusters = await listClusters();
  return (
    <div className="space-y-4">
      {canEdit && <Panel title="New cluster"><ClusterForm /></Panel>}
      <div className="grid gap-3 md:grid-cols-2">
        {clusters.map((c) => (
          <Panel key={c.id} title={c.name} action={canDelete ? <DeleteClusterForm id={c.id} /> : undefined}>
            <p className="text-[12.5px] text-muted">{c.topic || "No topic"}{c.description ? ` · ${c.description}` : ""}</p>
            <p className="mt-2 text-[13px]"><b>{c.keywords}</b> keyword{c.keywords === 1 ? "" : "s"} · <b>{formatCompact(c.volume)}</b> searches a month · <b>{c.mapped}</b> mapped to pages</p>
            <Link href={`/admin/keywords?cluster=${c.id}`} className="mt-2 inline-block text-[12.5px] font-semibold text-brand">See its keywords →</Link>
            {canEdit && <details className="mt-3"><summary className="cursor-pointer text-[12px] font-semibold text-brand">Edit</summary><div className="mt-2"><ClusterForm c={c} /></div></details>}
          </Panel>
        ))}
        {clusters.length === 0 && <p className="text-[13px] text-muted">No clusters yet — group keywords by topic so the writers can work on one theme at a time.</p>}
      </div>
    </div>
  );
}

async function MapTab({ canEdit }: { canEdit: boolean }) {
  const [clashes, pages] = await Promise.all([cannibalisation(), unmappedPages()]);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title={`Pages competing with each other (${clashes.length})`}>
        <p className="mb-3 text-[12.5px] text-muted">When two of your own pages go after the same search phrase they split the traffic and both rank lower. Pick one page as the primary and let the other support it.</p>
        <ul className="space-y-3">
          {clashes.map((c) => (
            <li key={c.keyword_id} className="rounded-xl border border-sale/25 bg-sale/5 p-3">
              <Link href={`/admin/keywords/${c.keyword_id}`} className="text-[13.5px] font-semibold hover:text-brand">{c.term}</Link>
              <p className="text-[11.5px] text-muted">{c.volume ? `${c.volume.toLocaleString("en-IN")} searches a month · ` : ""}{c.pages.length} pages</p>
              <ul className="mt-1.5 space-y-0.5 text-[12.5px]">{c.pages.map((p) => <li key={p.path} className="break-all text-muted">{p.type} · <span className="text-ink">{p.path}</span></li>)}</ul>
              {canEdit && <Link href={`/admin/keywords/${c.keyword_id}`} className="mt-1.5 inline-block text-[12px] font-semibold text-brand">Choose the primary page →</Link>}
            </li>
          ))}
          {clashes.length === 0 && <li className="rounded-xl bg-ok/5 p-4 text-[13px] text-ok">No clashes — every keyword points at one primary page.</li>}
        </ul>
      </Panel>
      <Panel title={`Pages with no keyword yet (${pages.length})`}>
        <p className="mb-3 text-[12.5px] text-muted">Key pages and published articles that no keyword is mapped to. Open a keyword and map it to one of these.</p>
        <ul className="divide-y divide-line text-[13px]">
          {pages.map((p) => <li key={p.path} className="flex items-center justify-between gap-3 py-2"><span className="min-w-0 truncate font-medium">{p.title}</span><Link href={p.path} target="_blank" className="shrink-0 text-[12px] text-brand hover:underline">{p.path}</Link></li>)}
          {pages.length === 0 && <li className="py-3 text-muted">Every key page has at least one keyword.</li>}
        </ul>
      </Panel>
    </div>
  );
}

async function RanksTab({ canEdit }: { canEdit: boolean }) {
  const [trend, { rows }, all] = await Promise.all([rankTrend(90), listKeywords({ sort: "rank", pageSize: 60 }), listKeywords({ sort: "term", pageSize: 300 })]);
  const pts = trend.filter((t) => t.avg !== null);
  const tracked = rows.filter((r) => r.last_pos !== null);
  return (
    <div className="space-y-4">
      <Panel title="Average position of tracked keywords (last 90 days)">
        {pts.length >= 2 ? (
          <LineSeriesChart labels={pts.map((p) => p.day.slice(5))} series={[{ name: "Average position (higher on the chart is better)", values: pts.map((p) => 101 - (p.avg ?? 101)) }]} format={(v) => (v <= 0 ? "100+" : `#${Math.round(101 - v)}`)} />
        ) : (
          <p className="py-6 text-center text-[13px] text-muted">Add readings on two different days (or import a CSV from your SEO tool) and the trend appears here.</p>
        )}
      </Panel>
      {canEdit && <Panel title="Record a position"><RankForm keywords={all.rows.map((k) => ({ id: k.id, term: k.term }))} /></Panel>}
      <Panel title="Latest positions" bodyClass="p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-[13px]">
            <thead><tr className="border-b border-line text-left text-[11px] font-semibold uppercase tracking-wider text-faint"><th className="px-4 py-2.5">Keyword</th><th className="px-3 py-2.5">Status</th><th className="px-3 py-2.5">Position</th><th className="px-3 py-2.5">Change</th><th className="px-3 py-2.5">Last checked</th></tr></thead>
            <tbody>
              {tracked.map((r) => (
                <tr key={r.id} className="border-b border-line/60 last:border-0">
                  <td className="px-4 py-2.5"><Link href={`/admin/keywords/${r.id}`} className="font-semibold hover:text-brand">{r.term}</Link></td>
                  <td className="px-3 py-2.5"><StatusPill s={r.status} /></td>
                  <td className="px-3 py-2.5 font-semibold tabular-nums">{posLabel(r.last_pos)}</td>
                  <td className="px-3 py-2.5"><RankDelta last={r.last_pos} prev={r.prev_pos} /></td>
                  <td className="px-3 py-2.5 text-muted tabular-nums">{r.last_tracked ? String(r.last_tracked).slice(0, 10) : "—"}</td>
                </tr>
              ))}
              {tracked.length === 0 && <tr><td colSpan={5} className="px-4 py-8 text-center text-muted">No positions recorded yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

async function SearchTab({ days, canEdit, canSeo }: { days: number; canEdit: boolean; canSeo: boolean }) {
  if (!(await flag("keyword_mining", true))) return <Panel><p className="text-[13px] text-muted">Search mining is switched off. Turn on “Search-log keyword mining” in Admin → Feature switches.</p></Panel>;
  const m = await mineSearches(days, 100);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1.5">
          {[7, 30, 90].map((d) => <Link key={d} href={`/admin/keywords?tab=search&days=${d}`} className={`rounded-full px-3.5 py-1.5 text-[13px] font-semibold ${d === days ? "bg-ink text-white" : "bg-white text-muted ring-1 ring-line"}`}>Last {d} days</Link>)}
        </div>
        {canEdit && <SuggestButton />}
      </div>
      <p className="text-[13px] text-muted"><b className="text-ink">{m.total.toLocaleString("en-IN")}</b> searches in the shop, <b className={m.zeroShare > 20 ? "text-sale" : "text-ink"}>{m.zeroShare}%</b> found nothing. Phrases people search often but we don’t cover are the best ideas for new guides, listings and landing pages. Only the search text is stored — never who searched.</p>
      <MineTable rows={m.rows} canEdit={canEdit} canSeo={canSeo} />
    </div>
  );
}

function ImportTab({ canEdit, canExport }: { canEdit: boolean; canExport: boolean }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Import keywords">{canEdit ? <ImportForm kind="keywords" /> : <p className="text-[13px] text-muted">You can view but not import.</p>}</Panel>
      <Panel title="Import ranking positions">{canEdit ? <ImportForm kind="ranks" /> : <p className="text-[13px] text-muted">You can view but not import.</p>}</Panel>
      <Panel title="Export">
        {canExport ? (
          <ul className="space-y-2 text-[13px]">
            {[["keywords", "Keyword bank"], ["targets", "Keyword → page mapping"], ["ranks", "Rank history"], ["search", "On-site searches (last 90 days)"]].map(([k, l]) => (
              <li key={k}><Link href={`/admin/keywords/export?kind=${k}`} className="inline-flex items-center gap-1.5 font-semibold text-brand hover:underline"><Download className="size-3.5" /> {l}</Link></li>
            ))}
          </ul>
        ) : <p className="text-[13px] text-muted">Your role can’t export.</p>}
      </Panel>
    </div>
  );
}
