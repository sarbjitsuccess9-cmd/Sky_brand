import Link from "next/link";
import { Clock, Download, ExternalLink, PlayCircle, Plus, Search } from "lucide-react";
import { can, requirePermission } from "@/features/admin/access";
import { flag } from "@/features/admin/flags";
import { listTutorials } from "@/features/admin/queries";
import { LinkTabs, PageHeader, Pager, Panel, StatCard, Table, Thumb, filterInput, td, th } from "@/features/admin/components/AdminUI";
import { AddPanel, TutorialDelete, TutorialForm } from "@/features/admin/components/ContentForms";
import { Badge } from "@/components/ui/Bits";
import { Character } from "@/components/ui/characters";
import { adminTours, tourStats } from "@/features/tutorials/queries";
import { HelpSwitch, MoveTour, StatusButton } from "@/features/tutorials/components/AdminForms";
import { PANELS, PANEL_LABEL } from "@/features/tutorials/types";

export const metadata = { title: "Tutorials" };
const TABS = ["tours", "analytics", "lessons"] as const;
type Tab = (typeof TABS)[number];
const PAGE = 40;

export default async function TutorialsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePermission("tutorials", "view");
  const sp = await searchParams;
  const tab: Tab = (TABS as readonly string[]).includes(sp.tab ?? "") ? (sp.tab as Tab) : "tours";
  const [canEdit, canExport, on, offers] = await Promise.all([can("tutorials", "edit"), can("tutorials", "export"), flag("help_drawer", true), flag("help_offers", true)]);
  return (
    <div>
      <PageHeader
        eyebrow="Content"
        title="Tutorials & guided tours"
        description="Step-by-step help for every panel: the ? drawer, spotlight tours, tips and the public /help/tutorials page. Write them in English and Hindi, see which ones people finish."
        actions={
          <>
            <HelpSwitch flag="help_drawer" on={on} canEdit={canEdit} label="Help drawer" />
            <HelpSwitch flag="help_offers" on={offers} canEdit={canEdit} label="First-time offers" />
            {canEdit && <Link href="/admin/tutorials/new" className="inline-flex h-8 items-center gap-1.5 rounded-full bg-brand px-3.5 text-[12px] font-semibold text-white hover:bg-brand-600"><Plus className="size-3.5" /> New tutorial</Link>}
          </>
        }
      />
      {!on && <p className="mb-4 rounded-2xl border border-gold/40 bg-gold/10 px-4 py-3 text-[13px] font-medium">The help drawer is switched off, so nobody sees the ? button or any tour right now. Turn it on above.</p>}
      <LinkTabs active={tab} items={[{ key: "tours", label: "Guided tours & tips", href: "/admin/tutorials" }, { key: "analytics", label: "Analytics", href: "/admin/tutorials?tab=analytics" }, { key: "lessons", label: "Academy lessons", href: "/admin/tutorials?tab=lessons" }]} />
      {tab === "tours" && <Tours sp={sp} canEdit={canEdit} canExport={canExport} />}
      {tab === "analytics" && <Analytics days={Number(sp.days) || 30} />}
      {tab === "lessons" && <Lessons />}
    </div>
  );
}

const liveHref = (t: { route: string; panel: string; slug: string }) => {
  const base = t.route && !t.route.includes("*") ? t.route : t.route.endsWith("/*") && !t.route.slice(0, -2).includes("*") ? t.route.slice(0, -2) : (PANELS.find((p) => p.key === t.panel)?.prefix ?? "/");
  return `${base}${base.includes("?") ? "&" : "?"}tour=${t.slug}${t.panel === "admin" ? "&preview=1" : ""}`;
};

async function Tours({ sp, canEdit, canExport }: { sp: Record<string, string | undefined>; canEdit: boolean; canExport: boolean }) {
  const all = await adminTours({ q: sp.q, panel: sp.panel, status: sp.status });
  const page = Math.max(1, Number(sp.page) || 1);
  const rows = all.slice((page - 1) * PAGE, page * PAGE);
  const exportQs = new URLSearchParams(Object.entries({ q: sp.q, panel: sp.panel, status: sp.status }).filter(([, v]) => v) as [string, string][]).toString();
  return (
    <div className="space-y-4">
      <form className="flex flex-wrap items-center gap-2" role="search">
        <input type="hidden" name="tab" value="tours" />
        <div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-faint" /><input name="q" defaultValue={sp.q} placeholder="Search title, address or page" className={`${filterInput} w-64 pl-9`} /></div>
        <select name="panel" defaultValue={sp.panel ?? ""} className={filterInput} aria-label="Panel"><option value="">All panels</option>{PANELS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}</select>
        <select name="status" defaultValue={sp.status ?? ""} className={filterInput} aria-label="Status"><option value="">Any status</option><option value="published">Published</option><option value="draft">Draft</option></select>
        <button className="h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-white">Filter</button>
        {canExport && <a href={`/admin/tutorials/export${exportQs ? `?${exportQs}` : ""}`} className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3.5 text-[13px] font-semibold hover:border-ink"><Download className="size-3.5" /> Export CSV</a>}
      </form>
      {rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-white p-10 text-center">
          <div className="flex justify-center"><Character pose="think" size={96} /></div>
          <p className="mt-2 font-display text-lg font-bold">No tutorials match</p>
          <p className="text-sm text-muted">Try another filter, or write a new one.</p>
        </div>
      ) : (
        <Table head={<><th className={th}>Tutorial</th><th className={th}>Panel</th><th className={th}>Who</th><th className={th}>Steps</th><th className={th}>Status</th><th className={th}>Starts / done</th><th className={th}>Helpful</th><th className={th} /></>}>
          {rows.map((t) => (
            <tr key={t.id} className="hover:bg-mist/40">
              <td className={td}>
                <Link href={`/admin/tutorials/${t.id}`} className="font-semibold hover:text-brand">{t.title}</Link>
                <p className="mt-0.5 text-[11.5px] text-muted"><span className="font-mono">{t.slug}</span> · {t.kind === "tip" ? "tip" : "tour"} · <span className="font-mono">{t.route || "whole panel"}</span></p>
              </td>
              <td className={td}>{PANEL_LABEL[t.panel] ?? t.panel}</td>
              <td className={`${td} max-w-[140px] truncate capitalize`} title={t.audience}>{t.audience === "all" ? "everyone" : t.audience.replace(/,/g, ", ")}</td>
              <td className={`${td} tabular-nums`}>{t.steps}</td>
              <td className={td}>{t.status === "published" ? <Badge tone="ok">Published</Badge> : <Badge tone="muted">Draft</Badge>}</td>
              <td className={`${td} tabular-nums`}>{t.starts} / {t.completes}{t.starts > 0 && <span className="ml-1 text-[11px] text-muted">({Math.round((t.completes / t.starts) * 100)}%)</span>}</td>
              <td className={`${td} tabular-nums`}>{t.helpful + t.unhelpful === 0 ? <span className="text-faint">no votes</span> : `${t.helpful} yes · ${t.unhelpful} no`}</td>
              <td className={`${td} text-right`}>
                <div className="flex items-center justify-end gap-1.5">
                  {canEdit && !sp.q && !sp.panel && !sp.status && <MoveTour id={t.id} />}
                  <StatusButton id={t.id} published={t.status === "published"} canEdit={canEdit} />
                  <Link href={`/admin/tutorials/${t.id}`} className="inline-flex h-8 items-center rounded-full border border-line px-3 text-[12px] font-semibold hover:border-ink">Edit</Link>
                </div>
              </td>
            </tr>
          ))}
        </Table>
      )}
      <Pager page={page} total={all.length} pageSize={PAGE} basePath="/admin/tutorials" params={{ tab: "tours", q: sp.q, panel: sp.panel, status: sp.status }} />
    </div>
  );
}

async function Analytics({ days }: { days: number }) {
  const d = [7, 30, 90].includes(days) ? days : 30;
  const stats = await tourStats(d);
  const tot = stats.reduce((a, s) => ({ views: a.views + s.views, starts: a.starts + s.starts, completes: a.completes + s.completes, skips: a.skips + s.skips, yes: a.yes + s.helpful, no: a.no + s.unhelpful }), { views: 0, starts: 0, completes: 0, skips: 0, yes: 0, no: 0 });
  return (
    <div className="space-y-4">
      <LinkTabs active={String(d)} items={[7, 30, 90].map((n) => ({ key: String(n), label: `Last ${n} days`, href: `/admin/tutorials?tab=analytics&days=${n}` }))} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard label="Drawer & page views" value={tot.views} icon={<Search className="size-4" />} />
        <StatCard label="Tours started" value={tot.starts} icon={<PlayCircle className="size-4" />} />
        <StatCard label="Tours finished" value={tot.completes} tone="ok" hint={tot.starts ? `${Math.round((tot.completes / tot.starts) * 100)}% of starts` : undefined} />
        <StatCard label="Skipped" value={tot.skips} tone={tot.skips > tot.completes ? "warn" : undefined} />
        <StatCard label="Found helpful" value={tot.yes + tot.no ? `${Math.round((tot.yes / (tot.yes + tot.no)) * 100)}%` : "–"} hint={`${tot.yes} yes · ${tot.no} no`} icon={<Clock className="size-4" />} />
      </div>
      <Panel title="Per tutorial" bodyClass="p-0">
        <Table className="rounded-none border-0" head={<><th className={th}>Tutorial</th><th className={th}>Views</th><th className={th}>Offers</th><th className={th}>Starts</th><th className={th}>Finished</th><th className={th}>Skipped</th><th className={th}>Where people stop</th><th className={th}>Helpful</th></>}>
          {stats.map((s) => (
            <tr key={s.id} className="hover:bg-mist/40">
              <td className={td}><Link href={`/admin/tutorials/${s.id}`} className="font-semibold hover:text-brand">{s.title}</Link><p className="text-[11.5px] text-muted">{PANEL_LABEL[s.panel] ?? s.panel} · {s.steps} steps{s.status !== "published" ? " · draft" : ""}</p></td>
              <td className={`${td} tabular-nums`}>{s.views}</td>
              <td className={`${td} tabular-nums`}>{s.offers}</td>
              <td className={`${td} tabular-nums`}>{s.starts}{s.people > 0 && <span className="ml-1 text-[11px] text-muted">({s.people} people)</span>}</td>
              <td className={`${td} tabular-nums`}>{s.completes}{s.starts > 0 && <span className="ml-1 text-[11px] text-muted">({Math.round((s.completes / s.starts) * 100)}%)</span>}</td>
              <td className={`${td} tabular-nums`}>{s.skips}</td>
              <td className={td}>{s.dropStep == null ? <span className="text-faint">no drop-offs yet</span> : <span>Step {s.dropStep + 1}{s.dropTitle ? `: ${s.dropTitle}` : ""} <span className="text-muted">({s.dropCount})</span></span>}</td>
              <td className={`${td} tabular-nums`}>{s.helpful + s.unhelpful === 0 ? <span className="text-faint">no votes</span> : `${s.helpful} yes · ${s.unhelpful} no`}</td>
            </tr>
          ))}
        </Table>
      </Panel>
      <p className="text-[12.5px] text-muted">Views count each person once an hour. &ldquo;Where people stop&rdquo; is the step where most people paused or skipped: a good place to shorten or rewrite.</p>
    </div>
  );
}

async function Lessons() {
  const tutorials = await listTutorials();
  const canEdit = await can("tutorials", "edit");
  return (
    <div>
      <p className="mb-3 text-sm text-muted">{tutorials.length} lessons in the learning centre (/learn and Engine → Learn). Degrees and courses live in Degrees & courses.</p>
      {canEdit && (
        <AddPanel title="Write a new lesson">
          <TutorialForm />
        </AddPanel>
      )}
      <div className="space-y-3">
        {tutorials.map((t) => (
          <details key={t.id} className="group rounded-2xl border border-line bg-white">
            <summary className="flex cursor-pointer list-none items-center gap-3 p-3 marker:hidden">
              <Thumb src={t.thumbnail} className="h-12 w-16 rounded-lg" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold">{t.title}</p>
                <p className="flex flex-wrap items-center gap-x-2 text-[12px] text-muted">
                  <span>{t.category}</span>·<span className="capitalize">{t.level}</span>·
                  <span className="inline-flex items-center gap-1"><Clock className="size-3" /> {t.duration_min} min</span>
                  {t.video_url && <span className="inline-flex items-center gap-1 text-brand"><PlayCircle className="size-3" /> video</span>}
                </p>
              </div>
              {t.status ? <Badge tone="ok">Published</Badge> : <Badge tone="muted">Draft</Badge>}
              <Link href={`/learn/${t.slug}`} target="_blank" className="hidden size-8 place-items-center rounded-full text-muted hover:bg-mist hover:text-ink sm:grid" aria-label="Open lesson"><ExternalLink className="size-4" /></Link>
              <span className="text-[12px] font-semibold text-brand group-open:hidden">Edit</span>
              <span className="hidden text-[12px] font-semibold text-muted group-open:inline">Close</span>
            </summary>
            <div className="border-t border-line p-4">
              <TutorialForm t={t} />
              <div className="mt-3 flex justify-end border-t border-line pt-3"><TutorialDelete id={t.id} /></div>
            </div>
          </details>
        ))}
      </div>
    </div>
  );
}
