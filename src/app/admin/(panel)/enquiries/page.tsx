import Link from "next/link";
import { Download, Handshake, Hourglass, Inbox, UserX } from "lucide-react";
import { can, requirePermission } from "@/features/admin/access";
import { LinkTabs, PageHeader, Pager, Panel, StatCard, filterInput } from "@/features/admin/components/AdminUI";
import { AutoSubmitSelect } from "@/features/admin/components/ActionForm";
import { Badge, EmptyState } from "@/components/ui/Bits";
import { enquiryStats, listCategories, listEnquiries, listPartners, listPlanQuotas, listSettings } from "@/features/enquiries/queries";
import { CategoryForm, CreditsForm, PartnerForm, PlanQuotaForm, SettingForm } from "@/features/enquiries/components/AdminForms";
import { timeAgo } from "@/lib/format";

export const metadata = { title: "Enquiries" };
const TABS = [
  { key: "list", label: "Enquiries" },
  { key: "partners", label: "Partners & credits" },
  { key: "setup", label: "Categories & rules" },
];
const TONE: Record<string, "ok" | "warn" | "muted" | "brand" | "sale"> = { open: "warn", assigned: "ok", closed: "muted", expired: "sale", cancelled: "muted" };

export default async function EnquiriesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePermission("leads", "view");
  const sp = await searchParams;
  const tab = TABS.some((t) => t.key === sp.tab) ? (sp.tab as string) : "list";
  const [canEdit, canExport, stats] = await Promise.all([can("leads", "edit"), can("leads", "export"), enquiryStats()]);
  const qs = new URLSearchParams(Object.entries({ q: sp.q, status: sp.status, category: sp.category, from: sp.from, to: sp.to }).filter(([, v]) => v) as [string, string][]).toString();
  return (
    <div>
      <PageHeader
        title="Enquiries"
        description="Needs posted by customers and businesses. Professionals see only the first name and the need, and take one by picking it — then the chat opens."
        actions={canExport ? <Link href={`/admin/enquiries/export?${qs}`} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-white px-4 text-[13px] font-semibold hover:border-ink"><Download className="size-3.5" /> Export CSV</Link> : undefined}
      />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Waiting to be picked" value={stats.open} hint={`${stats.today} new today`} icon={<Inbox className="size-4" />} href="/admin/enquiries?status=open" />
        <StatCard label="Nobody can take it" value={stats.nobody} hint="open, no live offer" icon={<UserX className="size-4" />} tone={stats.nobody ? "sale" : "ok"} href="/admin/enquiries?status=open" />
        <StatCard label="Picked (90 days)" value={stats.assigned} hint={stats.avgMins === null ? "—" : `about ${stats.avgMins < 90 ? `${stats.avgMins} min` : `${(stats.avgMins / 60).toFixed(1)} h`} to a pick`} icon={<Handshake className="size-4" />} tone="ok" />
        <StatCard label="Nobody picked" value={stats.expired} hint="expired (90 days)" icon={<Hourglass className="size-4" />} tone="warn" href="/admin/enquiries?status=expired" />
      </div>
      <LinkTabs active={tab} items={TABS.map((t) => ({ ...t, href: t.key === "list" ? "/admin/enquiries" : `/admin/enquiries?tab=${t.key}` }))} />
      {tab === "list" && <ListTab sp={sp} />}
      {tab === "partners" && <PartnersTab canEdit={canEdit} />}
      {tab === "setup" && <SetupTab canEdit={canEdit} />}
    </div>
  );
}

async function ListTab({ sp }: { sp: Record<string, string | undefined> }) {
  const page = Math.max(1, Number(sp.page) || 1);
  const [{ rows, total }, cats] = await Promise.all([listEnquiries({ q: sp.q, status: sp.status, category: sp.category, from: sp.from, to: sp.to }, page), listCategories()]);
  return (
    <div className="space-y-3">
      <form className="flex flex-wrap items-center gap-2">
        <input name="q" defaultValue={sp.q} placeholder="Code, name, need, city…" className={`${filterInput} w-full sm:w-64`} />
        <AutoSubmitSelect name="status" defaultValue={sp.status ?? ""} aria-label="Status"><option value="">Any status</option>{["open", "assigned", "closed", "expired", "cancelled"].map((s) => <option key={s} value={s}>{s[0]!.toUpperCase() + s.slice(1)}</option>)}</AutoSubmitSelect>
        <AutoSubmitSelect name="category" defaultValue={sp.category ?? ""} aria-label="Category"><option value="">Any category</option>{cats.map((c) => <option key={c.cat_key} value={c.cat_key}>{c.label}</option>)}</AutoSubmitSelect>
        <input type="date" name="from" defaultValue={sp.from} aria-label="From" className={filterInput} />
        <input type="date" name="to" defaultValue={sp.to} aria-label="To" className={filterInput} />
        <button className="h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-white">Filter</button>
        {(sp.q || sp.status || sp.category || sp.from || sp.to) && <Link href="/admin/enquiries" className="text-[13px] font-medium text-muted hover:text-ink">Clear</Link>}
      </form>
      {rows.length === 0 ? (
        <EmptyState icon={<Inbox className="size-5" />} title="No enquiries yet" body="Needs posted from /enquire, ventures and professional profiles show up here." />
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
          {rows.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-3 text-[13px] hover:bg-mist/40">
              <div className="min-w-0 flex-1 basis-56">
                <Link href={`/admin/enquiries/${e.id}`} className="font-semibold hover:text-brand"><span className="font-mono text-[12px] text-muted">{e.code}</span> · {e.cat_label ?? e.category}</Link>
                <p className="truncate text-[12px] text-muted">{e.first_name}{e.city ? ` · ${e.city}` : ""} — {e.need_text}</p>
              </div>
              <Badge tone={TONE[e.status] ?? "muted"} className="capitalize">{e.status}</Badge>
              <span className="text-[12px] text-muted">{Number(e.live_offers)} live offer(s) of {Number(e.offers)}</span>
              <span className="w-32 truncate text-[12px] text-muted">{e.assigned_name ?? "—"}</span>
              <span className="w-20 text-right text-[12px] text-faint">{timeAgo(e.created_at)}</span>
            </li>
          ))}
        </ul>
      )}
      <Pager page={page} total={total} pageSize={20} basePath="/admin/enquiries" params={{ q: sp.q, status: sp.status, category: sp.category, from: sp.from, to: sp.to }} />
    </div>
  );
}

async function PartnersTab({ canEdit }: { canEdit: boolean }) {
  const partners = await listPartners();
  const opts = partners.map((p) => ({ value: `${p.partner_role}:${p.partner_id}`, label: `${p.display_name} (${p.partner_type || p.partner_role})` }));
  return (
    <div className="space-y-4">
      <Panel title="Partners who can be offered enquiries" bodyClass="p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-[13px]">
            <thead className="border-b border-line bg-mist/60 text-left text-[11px] uppercase tracking-wider text-faint"><tr>{["Partner", "Type", "Serves", "Plan", "Rating", "Open cases", "Credits left", "Active"].map((h) => <th key={h} className="px-3 py-2.5 font-semibold">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">
              {partners.map((p) => (
                <tr key={`${p.partner_role}:${p.partner_id}`}>
                  <td className="px-3 py-2.5 font-medium">{p.display_name}<span className="ml-1 text-[11px] text-faint">{p.partner_role}:{p.partner_id}</span></td>
                  <td className="px-3 py-2.5">{p.partner_type || "—"}</td>
                  <td className="px-3 py-2.5 text-[12px] text-muted">{[p.cities, p.states].filter(Boolean).join(" · ") || "anywhere"}</td>
                  <td className="px-3 py-2.5">{p.plan_key}</td><td className="px-3 py-2.5 tabular-nums">{Number(p.rating).toFixed(1)}</td>
                  <td className="px-3 py-2.5 tabular-nums">{Number(p.open_n)} / {p.max_open}</td>
                  <td className="px-3 py-2.5 tabular-nums">{p.quota === null ? "—" : Math.max(0, Number(p.quota) + Number(p.extra) - Number(p.used))}</td>
                  <td className="px-3 py-2.5">{p.is_active ? <Badge tone="ok">Yes</Badge> : <Badge tone="muted">No</Badge>}</td>
                </tr>
              ))}
              {partners.length === 0 && <tr><td colSpan={8} className="px-3 py-6 text-center text-muted">No partners yet. Professionals appear here once they register (or add one below).</td></tr>}
            </tbody>
          </table>
        </div>
      </Panel>
      {canEdit && (
        <>
          <Panel title="Give or take credits"><CreditsForm partners={opts} /></Panel>
          <Panel title="Add or edit a partner">
            <details><summary className="cursor-pointer text-[13px] font-semibold text-brand">Add a partner by hand</summary><div className="mt-3"><PartnerForm /></div></details>
            <div className="mt-3 space-y-3 divide-y divide-line">{partners.map((p) => <details key={`${p.partner_role}:${p.partner_id}`} className="pt-3 first:pt-0"><summary className="cursor-pointer text-[13px] font-medium">{p.display_name}</summary><div className="mt-2"><PartnerForm p={p} /></div></details>)}</div>
          </Panel>
        </>
      )}
    </div>
  );
}

async function SetupTab({ canEdit }: { canEdit: boolean }) {
  const [cats, plans, settings] = await Promise.all([listCategories(), listPlanQuotas(), listSettings()]);
  if (!canEdit) return <p className="rounded-2xl border border-line bg-white p-4 text-[13px] text-muted">You need edit access to change the enquiry rules.</p>;
  return (
    <div className="space-y-4">
      <Panel title="Categories and who may take them"><div className="space-y-3">{cats.map((c) => <CategoryForm key={c.cat_key} c={c} />)}</div><details className="mt-3 border-t border-line pt-3"><summary className="cursor-pointer text-[13px] font-semibold text-brand">Add a category</summary><div className="mt-2"><CategoryForm /></div></details></Panel>
      <Panel title="Monthly picks by plan"><p className="mb-3 text-[12.5px] text-muted">A pick costs the category&apos;s credits. Higher priority plans are offered new enquiries first.</p><div className="space-y-3">{plans.map((p) => <PlanQuotaForm key={p.plan_key} p={p} />)}</div><details className="mt-3 border-t border-line pt-3"><summary className="cursor-pointer text-[13px] font-semibold text-brand">Add a plan</summary><div className="mt-2"><PlanQuotaForm /></div></details></Panel>
      <Panel title="How offers work"><div className="space-y-3">{settings.map((s) => <SettingForm key={s.setting_key} s={s} />)}</div></Panel>
    </div>
  );
}
