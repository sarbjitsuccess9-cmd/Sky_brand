import Link from "next/link";
import { BarChart3, Download, Inbox, Plus, Send, Users, Zap } from "lucide-react";
import { can, requirePermission } from "@/features/admin/access";
import { AutoSubmitSelect } from "@/features/admin/components/ActionForm";
import { LinkTabs, PageHeader, Pager, Panel, StatCard, filterInput } from "@/features/admin/components/AdminUI";
import { HBarList, LineSeriesChart } from "@/features/admin/components/Charts";
import { Badge, EmptyState } from "@/components/ui/Bits";
import { listAudiences } from "@/features/leadgen/admin/audience";
import { analytics, deliveryLog, listBatches, listCaps, listMemberSettings, logEventKinds, overview, type Slice } from "@/features/leadgen/admin/queries";
import { ASSIGN_MODES, BATCH_STATUS_TONE, humanize, ROLE_LABEL } from "@/features/leadgen/admin/types";
import { CapForm, ClearSetting, MemberSettingForm, SetRowActions } from "@/features/leadgen/admin/components/SetupForms";
import { flag } from "@/features/admin/flags";
import { timeAgo } from "@/lib/format";

export const metadata = { title: "Lead batches" };
const TABS = [
  { key: "batches", label: "Batches" },
  { key: "sets", label: "Audience sets" },
  { key: "log", label: "Delivery log" },
  { key: "analytics", label: "Analytics" },
  { key: "caps", label: "Daily limits & members" },
];
type SP = Record<string, string | undefined>;
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");

export default async function LeadgenAdminPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePermission("leads", "view");
  const sp = await searchParams;
  const tab = TABS.some((t) => t.key === sp.tab) ? (sp.tab as string) : "batches";
  const [canEdit, canExport, o, on] = await Promise.all([can("leads", "edit"), can("leads", "export"), overview(), flag("leadgen_admin_leads", true)]);
  const qs = new URLSearchParams(Object.entries({ kind: "log", batch: sp.batch, event: sp.event, q: sp.q, from: sp.from, to: sp.to }).filter(([, v]) => v) as [string, string][]).toString();
  return (
    <div>
      <PageHeader
        eyebrow="Growth"
        title="Lead batches"
        description="Bring leads in, choose who sees them, and let members claim, accept or decline inside their lead generator. Contact details open only after a claim."
        actions={
          <>
            {canExport && <Link href={`/admin/leadgen/export?kind=leads`} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-white px-4 text-[13px] font-semibold hover:border-ink"><Download className="size-3.5" /> All leads CSV</Link>}
            {canEdit && <Link href="/admin/leadgen/new" className="inline-flex h-9 items-center gap-1.5 rounded-full bg-brand px-4 text-[13px] font-semibold text-white hover:bg-brand-600"><Plus className="size-4" /> New batch</Link>}
          </>
        }
      />
      {!on && <p className="mb-4 rounded-xl bg-warn/10 p-3 text-[13px] text-warn">Sky-generated leads are switched off (feature switch <code>leadgen_admin_leads</code>). Nothing is sent and members do not see the tab.</p>}
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Live batches" value={o.live} hint={`${o.scheduled} scheduled · ${o.batches} in all`} icon={<Zap className="size-4" />} tone="ok" />
        <StatCard label="Delivered today" value={o.today} hint={`${o.waiting} waiting for an answer`} icon={<Send className="size-4" />} />
        <StatCard label="Claimed" value={o.claimed} hint={`${pct(o.claimed, o.offers)} of ${o.offers} offers`} icon={<Inbox className="size-4" />} tone="warn" />
        <StatCard label="Won by members" value={o.converted} hint={`${pct(o.converted, o.claimed)} of claimed`} icon={<BarChart3 className="size-4" />} tone="ok" />
      </div>
      <LinkTabs active={tab} items={TABS.map((t) => ({ ...t, href: t.key === "batches" ? "/admin/leadgen" : `/admin/leadgen?tab=${t.key}` }))} />
      {tab === "batches" && <BatchesTab sp={sp} />}
      {tab === "sets" && <SetsTab canEdit={canEdit} canDelete={await can("leads", "delete")} />}
      {tab === "log" && <LogTab sp={sp} exportHref={canExport ? `/admin/leadgen/export?${qs}` : null} />}
      {tab === "analytics" && <AnalyticsTab days={Number(sp.days) || 30} />}
      {tab === "caps" && <CapsTab canEdit={canEdit} />}
    </div>
  );
}

async function BatchesTab({ sp }: { sp: SP }) {
  const page = Math.max(1, Number(sp.page) || 1);
  const { rows, total } = await listBatches({ q: sp.q, status: sp.status }, page);
  return (
    <div className="space-y-3">
      <form className="flex flex-wrap items-center gap-2">
        <input name="q" defaultValue={sp.q} placeholder="Batch name or code…" className={`${filterInput} w-full sm:w-64`} />
        <AutoSubmitSelect name="status" defaultValue={sp.status ?? ""} aria-label="Status"><option value="">Any status</option>{Object.keys(BATCH_STATUS_TONE).map((s) => <option key={s} value={s}>{humanize(s)}</option>)}</AutoSubmitSelect>
        <button className="h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-white">Filter</button>
        {(sp.q || sp.status) && <Link href="/admin/leadgen" className="text-[13px] font-medium text-muted hover:text-ink">Clear</Link>}
      </form>
      {rows.length === 0 ? (
        <EmptyState icon={<Inbox className="size-5" />} title="No batches yet" body="Create a batch to send leads to your members. Every plan gets some, within its daily limit." />
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
          {rows.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-3 py-3 text-[13px] hover:bg-mist/40">
              <div className="min-w-0 flex-1 basis-56">
                <Link href={`/admin/leadgen/${b.id}`} className="font-semibold hover:text-brand">{b.title}</Link>
                <p className="truncate text-[12px] text-muted"><span className="font-mono">{b.code}</span> · {ASSIGN_MODES[b.assign_mode]?.label} · {b.members ? `${b.members} members` : "audience not sent yet"}{b.send_at && b.status === "scheduled" ? ` · at ${b.send_at.slice(0, 16)}` : ""}</p>
              </div>
              <Badge tone={BATCH_STATUS_TONE[b.status] ?? "muted"} className="capitalize">{b.status}</Badge>
              <dl className="flex gap-4 text-center text-[12px]">
                {[["Leads", b.lead_count], ["Offers", b.offer_count], ["Claimed", b.claimed_count], ["Won", b.converted_count]].map(([k, v]) => (
                  <div key={k as string}><dd className="font-display text-[15px] font-bold tabular-nums">{v as number}</dd><dt className="text-faint">{k as string}</dt></div>
                ))}
              </dl>
              <span className="w-20 text-right text-[12px] text-faint">{timeAgo(b.created_at)}</span>
            </li>
          ))}
        </ul>
      )}
      <Pager page={page} total={total} pageSize={15} basePath="/admin/leadgen" params={{ q: sp.q, status: sp.status }} />
    </div>
  );
}

async function SetsTab({ canEdit, canDelete }: { canEdit: boolean; canDelete: boolean }) {
  const sets = await listAudiences("all", 80);
  return (
    <div className="space-y-3">
      <p className="text-[13px] text-muted">Every send remembers exactly who it reached. Reuse the <b>last set</b> or a <b>saved set</b> when you create or re-send a batch. Save a set from a batch page to keep it by name.</p>
      {sets.length === 0 ? (
        <EmptyState icon={<Users className="size-5" />} title="No sets yet" body="The first batch you send creates one." />
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
          {sets.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-3 text-[13px]">
              <div className="min-w-0 flex-1 basis-56">
                <p className="font-semibold">{s.is_pinned ? "★ " : ""}{s.name}</p>
                <p className="text-[12px] text-muted">{s.member_count} members · {s.kind === "saved" ? "saved set" : "from a send"} · {s.created_at.slice(0, 16)}{s.last_used_at ? ` · last used ${timeAgo(s.last_used_at)}` : ""}</p>
              </div>
              {s.source_batch_id && <Link href={`/admin/leadgen/${s.source_batch_id}`} className="text-[12px] font-semibold text-brand">{s.batch_title ?? "batch"} →</Link>}
              {canEdit && <SetRowActions id={s.id} pinned={Boolean(s.is_pinned)} canDelete={canDelete} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

async function LogTab({ sp, exportHref }: { sp: SP; exportHref: string | null }) {
  const page = Math.max(1, Number(sp.page) || 1);
  const f = { batch: Number(sp.batch) || undefined, event: sp.event, q: sp.q, from: sp.from, to: sp.to, member: sp.member };
  const [{ rows, total }, kinds] = await Promise.all([deliveryLog(f, page), logEventKinds()]);
  return (
    <div className="space-y-3">
      <form className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="tab" value="log" />
        <input name="q" defaultValue={sp.q} placeholder="Member, lead code, batch, detail…" className={`${filterInput} w-full sm:w-64`} />
        <AutoSubmitSelect name="event" defaultValue={sp.event ?? ""} aria-label="Event"><option value="">Any event</option>{kinds.map((k) => <option key={k} value={k}>{humanize(k)}</option>)}</AutoSubmitSelect>
        <input type="date" name="from" defaultValue={sp.from} aria-label="From" className={filterInput} />
        <input type="date" name="to" defaultValue={sp.to} aria-label="To" className={filterInput} />
        <button className="h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-white">Filter</button>
        {(sp.q || sp.event || sp.from || sp.to || sp.batch) && <Link href="/admin/leadgen?tab=log" className="text-[13px] font-medium text-muted hover:text-ink">Clear</Link>}
        {exportHref && <Link href={exportHref} className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-white px-4 text-[13px] font-semibold hover:border-ink"><Download className="size-3.5" /> CSV</Link>}
      </form>
      {rows.length === 0 ? (
        <EmptyState icon={<Inbox className="size-5" />} title="Nothing logged" body="Every offer, notification, claim, decline, expiry and re-send appears here." />
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 px-3 py-2.5 text-[13px]">
              <Badge tone={r.event.startsWith("skipped") ? "warn" : ["claimed", "converted", "sent"].includes(r.event) ? "ok" : ["declined", "expired", "withdrawn", "cancelled"].includes(r.event) ? "muted" : "brand"} className="capitalize">{humanize(r.event)}</Badge>
              <span className="min-w-0 flex-1 basis-56 truncate">
                {r.member_name ? <b>{r.member_name}</b> : null}{r.member_role ? <span className="text-muted"> ({ROLE_LABEL[r.member_role as keyof typeof ROLE_LABEL] ?? r.member_role})</span> : null}
                {r.detail ? <span className="text-muted"> — {r.detail}</span> : null}
              </span>
              {r.batch_id && <Link href={`/admin/leadgen/${r.batch_id}`} className="max-w-[200px] truncate text-[12px] font-semibold text-brand">{r.batch_title}</Link>}
              {r.lead_code && <span className="font-mono text-[11px] text-muted">{r.lead_code}</span>}
              <span className="w-40 text-right text-[12px] text-faint">{r.created_at.slice(0, 16)}{r.staff_name ? ` · ${r.staff_name}` : ""}</span>
            </li>
          ))}
        </ul>
      )}
      <Pager page={page} total={total} pageSize={30} basePath="/admin/leadgen" params={{ tab: "log", q: sp.q, event: sp.event, from: sp.from, to: sp.to, batch: sp.batch, member: sp.member }} />
    </div>
  );
}

function SliceTable({ title, rows, label = humanize }: { title: string; rows: Slice[]; label?: (k: string) => string }) {
  return (
    <Panel title={title} bodyClass="p-0">
      {rows.length === 0 ? <p className="p-4 text-[13px] text-muted">No data in this range.</p> : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[420px] text-[13px]">
            <thead><tr className="border-b border-line text-left text-[11px] font-semibold uppercase tracking-wider text-faint"><th className="px-3 py-2">&nbsp;</th><th className="px-3 py-2 text-right">Sent</th><th className="px-3 py-2 text-right">Claimed</th><th className="px-3 py-2 text-right">Won</th><th className="px-3 py-2 text-right">Claim rate</th><th className="px-3 py-2 text-right">Win rate</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key} className="border-b border-line last:border-0">
                  <td className="max-w-[220px] truncate px-3 py-2 font-medium">{label(r.key)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{r.sent}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{r.claimed}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{r.converted}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{pct(r.claimed, r.sent)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{pct(r.converted, r.claimed)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

async function AnalyticsTab({ days }: { days: number }) {
  const d = [7, 30, 90].includes(days) ? days : 30;
  const a = await analytics(d);
  const sent = a.byDay.reduce((n, x) => n + x.sent, 0);
  const claimed = a.byDay.reduce((n, x) => n + x.claimed, 0);
  const won = a.byDay.reduce((n, x) => n + x.converted, 0);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-[13px]">
        {[7, 30, 90].map((n) => <Link key={n} href={`/admin/leadgen?tab=analytics&days=${n}`} className={`rounded-full px-3 py-1.5 font-semibold ${n === d ? "bg-ink text-white" : "border border-line bg-white hover:border-ink"}`}>{n} days</Link>)}
        <span className="ml-2 text-muted">{sent} sent · {claimed} claimed ({pct(claimed, sent)}) · {won} won ({pct(won, claimed)}){a.avgClaimMins !== null ? ` · average time to claim ${a.avgClaimMins < 90 ? `${a.avgClaimMins} min` : `${(a.avgClaimMins / 60).toFixed(1)} h`}` : ""}</span>
      </div>
      <Panel title="Sent, claimed and won per day">
        {a.byDay.length === 0 ? <p className="py-6 text-center text-[13px] text-muted">Nothing sent in this range yet.</p> : (
          <LineSeriesChart labels={a.byDay.map((x) => x.d.slice(5))} series={[{ name: "Sent", values: a.byDay.map((x) => x.sent), color: "#1463ff" }, { name: "Claimed", values: a.byDay.map((x) => x.claimed), color: "#f59e0b" }, { name: "Won", values: a.byDay.map((x) => x.converted), color: "#16a34a" }]} />
        )}
      </Panel>
      <div className="grid gap-4 xl:grid-cols-2">
        <SliceTable title="By lead category" rows={a.byCategory} />
        <SliceTable title="By member plan" rows={a.byPlan} />
        <SliceTable title="By member type" rows={a.byRole} label={(k) => ROLE_LABEL[k as keyof typeof ROLE_LABEL] ?? k} />
        <SliceTable title="By batch" rows={a.byBatch} label={(k) => k} />
      </div>
      <Panel title="Members who convert most">
        <HBarList items={a.top.map((t) => ({ label: t.name, value: t.converted || t.claimed, sub: `${t.sent} sent · ${t.claimed} claimed · ${t.converted} won` }))} empty="No claims yet." />
      </Panel>
    </div>
  );
}

async function CapsTab({ canEdit }: { canEdit: boolean }) {
  const [caps, settings] = await Promise.all([listCaps(), listMemberSettings()]);
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Panel title="Leads per member per day, by plan">
        <p className="mb-3 text-[12.5px] text-muted">Every plan receives leads — higher plans get more. A member who reaches the limit gets the rest tomorrow (the scheduler tops them up). Sellers are limited by type.</p>
        <div className="space-y-2">{caps.map((c) => <CapForm key={c.cap_key} capKey={c.cap_key} label={c.label} perDay={c.per_day} canEdit={canEdit} />)}</div>
      </Panel>
      <Panel title="One member: pause or set their own limit">
        {canEdit ? <MemberSettingForm /> : <p className="text-[13px] text-muted">You can view but not change member settings.</p>}
        {settings.length > 0 && (
          <ul className="mt-4 divide-y divide-line text-[13px]">
            {settings.map((s) => (
              <li key={`${s.member_role}:${s.member_id}`} className="flex flex-wrap items-center gap-2 py-2">
                <span className="min-w-0 flex-1 truncate"><b>{s.name ?? `#${s.member_id}`}</b> <span className="text-muted">({ROLE_LABEL[s.member_role as keyof typeof ROLE_LABEL] ?? s.member_role})</span></span>
                {s.paused ? <Badge tone="warn">Paused</Badge> : null}
                {s.cap_override !== null && <Badge tone="brand">{s.cap_override} / day</Badge>}
                {canEdit && <ClearSetting role={s.member_role} id={s.member_id} />}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
