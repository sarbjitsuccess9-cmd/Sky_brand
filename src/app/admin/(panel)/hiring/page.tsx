import Link from "next/link";
import { ClipboardList, Hourglass, Plus, UserCheck, Users } from "lucide-react";
import { Badge } from "@/components/ui/Bits";
import { can, requirePermission } from "@/features/admin/access";
import { getStaffAccess } from "@/features/admin/rbac";
import { LinkTabs, PageHeader, Panel, StatCard, Table, filterInput, td, th } from "@/features/admin/components/AdminUI";
import { hiringSettings } from "@/features/opportunities/core";
import { jobDecisionAction, saveHiringSettingsAction } from "@/features/opportunities/admin-actions";
import { HiringSettingsForm, JobDecisionForm } from "@/features/opportunities/components/AdminHiringBits";
import { adminJobs, deskCounts, deskList, hiringReport, scopeFor, type DeskFilter } from "@/features/opportunities/queries";
import { JOB_STATUS_TONE, KIND_LABEL, STAGES, STAGE_LABEL, STAGE_TONE, whereLine, type JobKind, type JobStatus } from "@/features/opportunities/types";
import { formatDate, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata = { title: "Hiring desk" };

export default async function HiringDesk({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requirePermission("hiring", "view");
  const sp = await searchParams;
  const tab = ["queue", "mine", "all", "direct", "closed", "jobs", "reports", "settings"].includes(sp.tab ?? "") ? sp.tab! : "queue";
  const access = await getStaffAccess();
  const scope = await scopeFor(s.uid, !access || access.isOwner || access.isAll);
  const [counts, canEdit, settings] = await Promise.all([deskCounts(s.uid, scope), can("hiring", "edit"), hiringSettings()]);
  const sla = Number(settings.sla_screening_hours ?? 48);
  const tabs = [
    { key: "queue", label: "Screening queue", count: counts.queue }, { key: "mine", label: "My candidates", count: counts.mine }, { key: "all", label: "All candidates" },
    { key: "jobs", label: "Postings", count: counts.pendingPosts || undefined }, { key: "direct", label: "Direct hires (oversight)" }, { key: "closed", label: "Closed" },
    { key: "reports", label: "Reports" }, ...(canEdit ? [{ key: "settings", label: "Settings" }] : []),
  ].map((t) => ({ ...t, href: `/admin/hiring?tab=${t.key}` }));

  let body: React.ReactNode = null;
  if (["queue", "mine", "all", "direct", "closed"].includes(tab)) {
    const filter: DeskFilter = { tab: tab as DeskFilter["tab"], q: sp.q?.trim() || undefined, stage: sp.stage, jobId: Number(sp.job) || undefined };
    const rows = await deskList(filter, s.uid, scope, 150);
    body = (
      <>
        <form className="mb-3 flex flex-wrap gap-2" action="/admin/hiring">
          <input type="hidden" name="tab" value={tab} />
          {sp.job && <input type="hidden" name="job" value={sp.job} />}
          <input name="q" defaultValue={sp.q} placeholder="Search candidate, e-mail, role or company" className={cn(filterInput, "w-72")} />
          <select name="stage" defaultValue={sp.stage ?? ""} className={filterInput} aria-label="Stage"><option value="">Any stage</option>{STAGES.map((st) => <option key={st} value={st}>{STAGE_LABEL[st]}</option>)}</select>
          <button className="h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-white">Filter</button>
        </form>
        {tab === "direct" && <p className="mb-3 rounded-xl bg-mist px-3.5 py-2.5 text-[13px] text-muted">These companies screen their own applicants. You can read and help with privacy requests, but the pipeline is theirs.</p>}
        {tab === "queue" && scope && <p className="mb-3 rounded-xl bg-brand-50 px-3.5 py-2.5 text-[13px] text-brand-700">Your scope limits what you see: {scope.cities.length ? `cities ${scope.cities.join(", ")}` : ""}{scope.teamIds.length ? " · your team's candidates" : ""} (remote roles are open to all).</p>}
        <Table head={<><th className={th}>Candidate</th><th className={th}>Role</th><th className={th}>Stage</th><th className={th}>Waiting</th><th className={th}>Owner</th><th className={th}>Score</th><th className={th} /></>}>
          {rows.map((r) => (
            <tr key={r.id} className="hover:bg-mist/40">
              <td className={td}><Link href={`/admin/hiring/applications/${r.id}`} className="font-semibold hover:text-brand">{r.name}</Link><p className="text-[12px] text-muted">{r.city ? `${r.city} · ` : ""}{r.email}</p></td>
              <td className={td}><p className="max-w-60 truncate">{r.job_title}</p><p className="text-[12px] text-muted">{r.company_name} · {r.hire_mode === "sky" || r.owner_kind === "sky" ? "via Sky" : "direct"}</p></td>
              <td className={td}><Badge tone={STAGE_TONE[r.stage]}>{STAGE_LABEL[r.stage]}</Badge></td>
              <td className={cn(td, "tabular-nums", ["applied", "sky_screening"].includes(r.stage) && r.waiting_hours > sla && "font-semibold text-sale")}>{timeAgo(r.stage_changed_at)}</td>
              <td className={td}>{r.hr_name?.trim() || <span className="text-faint">Unassigned</span>}</td>
              <td className={td}>{r.sky_score != null ? `${r.sky_score}/10` : "—"}</td>
              <td className={td}><Link href={`/admin/hiring/applications/${r.id}`} className="text-[12.5px] font-semibold text-brand">Open</Link></td>
            </tr>
          ))}
          {!rows.length && <tr><td colSpan={7} className="px-3 py-10 text-center text-muted">Nobody here. {tab === "queue" ? "Every screening is up to date." : ""}</td></tr>}
        </Table>
      </>
    );
  } else if (tab === "jobs") {
    const jobs = await adminJobs(sp.status, sp.q);
    body = (
      <>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <form action="/admin/hiring" className="flex flex-wrap gap-2"><input type="hidden" name="tab" value="jobs" />
            <select name="status" defaultValue={sp.status ?? "all"} className={filterInput} aria-label="Status">{["all", "pending", "open", "paused", "draft", "closed", "rejected"].map((x) => <option key={x}>{x}</option>)}</select>
            <input name="q" defaultValue={sp.q} placeholder="Search title or company" className={cn(filterInput, "w-56")} /><button className="h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-white">Filter</button></form>
          {canEdit && <Link href="/admin/hiring/jobs/new" className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-full bg-brand px-4 text-[13px] font-semibold text-white"><Plus className="size-4" /> New Sky posting</Link>}
        </div>
        <Table head={<><th className={th}>Role</th><th className={th}>Company</th><th className={th}>Status</th><th className={th}>Applicants</th><th className={th}>Posted</th><th className={th}>Actions</th></>}>
          {jobs.map((j) => (
            <tr key={j.id} className="align-top">
              <td className={td}><Link href={`/admin/hiring/jobs/${j.id}`} className="font-semibold hover:text-brand">{j.title}</Link><p className="text-[12px] text-muted">{KIND_LABEL[j.kind as JobKind]} · {whereLine(j)}{j.is_featured ? " · featured" : ""}</p></td>
              <td className={td}>{j.company_name}<p className="text-[12px] text-muted">{j.owner_kind === "sky" ? "Sky" : `Entrepreneur #${j.owner_id}`} · {j.hire_mode === "sky" ? "via Sky HR" : "direct"}</p></td>
              <td className={td}><Badge tone={JOB_STATUS_TONE[j.status as JobStatus]}>{j.status}</Badge>{j.review_note && <p className="mt-1 max-w-44 text-[11.5px] text-muted">{j.review_note}</p>}</td>
              <td className={td}>{j.applicants}{j.screening > 0 && <span className="text-[12px] text-warn"> ({j.screening} to screen)</span>}</td>
              <td className={td}>{j.posted_at ? formatDate(j.posted_at) : "—"}</td>
              <td className={td}>{canEdit && <JobDecisionForm id={j.id} status={j.status} featured={!!j.is_featured} owner={j.owner_kind} action={jobDecisionAction} />}</td>
            </tr>
          ))}
          {!jobs.length && <tr><td colSpan={6} className="px-3 py-10 text-center text-muted">No postings.</td></tr>}
        </Table>
      </>
    );
  } else if (tab === "reports") {
    const days = [30, 90, 365].includes(Number(sp.days)) ? Number(sp.days) : 90;
    const r = await hiringReport(days);
    const e = r.ever;
    const steps = [["Applied", e.applied], ["Screened by HR", e.screened], ["Shortlisted or later", e.shortlisted], ["Hired", e.hired]] as const;
    const top = Math.max(1, e.applied);
    body = (
      <div className="space-y-5">
        <div className="flex gap-1.5">{[30, 90, 365].map((d) => <Link key={d} href={`/admin/hiring?tab=reports&days=${d}`} className={cn("rounded-full px-3.5 py-1.5 text-[13px] font-semibold ring-1", d === days ? "bg-ink text-white ring-ink" : "bg-white ring-line")}>Last {d} days</Link>)}</div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Applications" value={e.applied} icon={<Users className="size-4" />} />
          <StatCard label="Avg time to first HR action" value={r.avgScreenHours == null ? "—" : `${r.avgScreenHours} h`} hint={`Promise: ${sla} h`} icon={<Hourglass className="size-4" />} tone="warn" />
          <StatCard label="Avg time to hire" value={r.avgHireDays == null ? "—" : `${r.avgHireDays} days`} hint={`${e.hired} hired`} icon={<UserCheck className="size-4" />} tone="ok" />
          <StatCard label="Waiting beyond the promise" value={r.slaBreaches} hint="Right now, in the screening queue" icon={<ClipboardList className="size-4" />} tone={r.slaBreaches ? "sale" : "ok"} href="/admin/hiring?tab=queue" />
        </div>
        <Panel title="Funnel">
          <ul className="space-y-3">{steps.map(([l, n]) => <li key={l}><div className="flex justify-between text-[13px]"><span>{l}</span><span className="tabular-nums font-semibold">{n} <span className="font-normal text-muted">({Math.round((n / top) * 100)}%)</span></span></div><div className="mt-1 h-2.5 overflow-hidden rounded-full bg-mist"><div className="h-full rounded-full bg-brand" style={{ width: `${(n / top) * 100}%` }} /></div></li>)}</ul>
          <p className="mt-3 text-[12.5px] text-muted">Not selected: {e.rejected}. Current spread: {r.funnel.map((f) => `${STAGE_LABEL[f.stage as keyof typeof STAGE_LABEL] ?? f.stage} ${f.n}`).join(" · ") || "none"}.</p>
        </Panel>
        <div className="grid gap-5 lg:grid-cols-2">
          <Panel title="By HR person" bodyClass="p-0"><Table head={<><th className={th}>Person</th><th className={th}>Candidates handled</th><th className={th}>Shortlisted</th></>} className="rounded-none border-0">
            {r.byHr.map((h) => <tr key={h.name}><td className={td}>{h.name}</td><td className={td}>{h.handled}</td><td className={td}>{h.shortlisted}</td></tr>)}{!r.byHr.length && <tr><td colSpan={3} className="px-3 py-6 text-center text-muted">No HR activity yet.</td></tr>}</Table></Panel>
          <Panel title="By company (hired through Sky)" bodyClass="p-0"><Table head={<><th className={th}>Company</th><th className={th}>Postings</th><th className={th}>Applicants</th><th className={th}>Hired</th></>} className="rounded-none border-0">
            {r.byCompany.map((c) => <tr key={c.company}><td className={td}>{c.company}</td><td className={td}>{c.jobs}</td><td className={td}>{c.applicants}</td><td className={td}>{c.hired}</td></tr>)}{!r.byCompany.length && <tr><td colSpan={4} className="px-3 py-6 text-center text-muted">No postings yet.</td></tr>}</Table></Panel>
        </div>
      </div>
    );
  } else if (tab === "settings" && canEdit) {
    body = <HiringSettingsForm settings={settings} action={saveHiringSettingsAction} />;
  }
  return (
    <div>
      <PageHeader title="Hiring desk" description="Screen candidates for companies that hire through Sky, review postings, and watch the pipeline." />
      {sp.erased && <p className="mb-3 rounded-xl bg-ok/10 px-4 py-2.5 text-[13.5px] text-ok">Candidate data erased.</p>}
      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="To screen" value={counts.queue} icon={<Users className="size-4" />} tone={counts.queue ? "warn" : "ok"} href="/admin/hiring?tab=queue" hint={`Promise: first look within ${sla} h`} />
        <StatCard label="Mine, in progress" value={counts.mine} icon={<UserCheck className="size-4" />} href="/admin/hiring?tab=mine" />
        <StatCard label="Postings to review" value={counts.pendingPosts} icon={<ClipboardList className="size-4" />} tone={counts.pendingPosts ? "sale" : "ok"} href="/admin/hiring?tab=jobs&status=pending" />
        <StatCard label="Direct-hire candidates" value={counts.direct} hint="Companies screening on their own" icon={<Users className="size-4" />} href="/admin/hiring?tab=direct" />
      </div>
      <LinkTabs items={tabs} active={tab} />
      {body}
    </div>
  );
}
