import Link from "next/link";
import { Download } from "lucide-react";
import { can, requirePermission } from "@/features/admin/access";
import { LinkTabs, PageHeader, Pager, Panel, StatCard, Table, filterInput, td, th } from "@/features/admin/components/AdminUI";
import { AutoSubmitSelect } from "@/features/admin/components/ActionForm";
import { Pill } from "@/features/pros/components/ui";
import {
  CategoryMap, ComplaintForm, DeleteLink, LinkForm, MarkQuotePaid, PackForm, PayoutButtons, PlanForm, ReferralButtons, SettingsForm, TypeForm,
} from "@/features/pros/components/AdminForms";
import {
  adminCategoryMap, adminComplaints, adminCounts, adminLedger, adminLinks, adminListPros, adminPacks, adminPayouts, adminPlansWithCounts, adminReferrals, adminSettings, adminTypesWithCounts,
  topPros, typeReport, unpaidQuotes,
} from "@/features/pros/adminQueries";
import { PRO_STATUSES, PRO_STATUS_LABEL, PRO_STATUS_TONE, type ProStatus } from "@/features/pros/types";
import { inr, when } from "@/features/pros/components/ui";

export const metadata = { title: "Professionals" };

type SP = Record<string, string | undefined>;

export default async function AdminProsPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePermission("pros", "view");
  const sp = await searchParams;
  const [counts, canEdit, canExport] = await Promise.all([adminCounts(), can("pros", "edit"), can("pros", "export")]);
  const TABS = [
    { key: "applications", label: "Applications", count: counts.pending },
    { key: "pros", label: "All professionals", count: counts.verified },
    { key: "types", label: "Types & categories" },
    { key: "plans", label: "Plans & credits" },
    { key: "chains", label: "Chains", count: counts.referrals },
    { key: "payouts", label: "Money & payouts", count: counts.unpaid + counts.payouts },
    { key: "complaints", label: "Complaints", count: counts.complaints },
    { key: "reports", label: "Performance" },
    { key: "rules", label: "Rules" },
  ];
  const tab = TABS.some((t) => t.key === sp.tab) ? sp.tab! : counts.pending ? "applications" : "pros";
  return (
    <div>
      <PageHeader
        title="Professional partners"
        description="CAs, lawyers, documenters, accountants and more. They are businesses on Sky — they pick enquiries, work cases and get paid; they have no admin power."
        actions={canExport ? <Link href="/admin/pros/export?kind=pros" className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-white px-4 text-[13px] font-semibold hover:border-ink"><Download className="size-3.5" /> Export CSV</Link> : undefined}
      />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Waiting for review" value={counts.pending} hint={`${counts.kyc} papers to check`} tone={counts.pending ? "warn" : "ok"} href="/admin/pros?tab=applications" />
        <StatCard label="Verified" value={counts.verified} hint={`${counts.suspended} paused`} tone="ok" href="/admin/pros?tab=pros&status=verified" />
        <StatCard label="Client payments to confirm" value={counts.unpaid} hint={`${counts.payouts} payouts open`} tone={counts.unpaid + counts.payouts ? "warn" : "ok"} href="/admin/pros?tab=payouts" />
        <StatCard label="Open complaints" value={counts.complaints} tone={counts.complaints ? "sale" : "ok"} href="/admin/pros?tab=complaints" />
      </div>
      <LinkTabs active={tab} items={TABS.map((t) => ({ ...t, href: `/admin/pros?tab=${t.key}` }))} />
      {tab === "applications" && <ProList sp={{ ...sp, status: "pending" }} tab="applications" lockStatus />}
      {tab === "pros" && <ProList sp={sp} tab="pros" />}
      {tab === "types" && <TypesTab canEdit={canEdit} />}
      {tab === "plans" && <PlansTab canEdit={canEdit} />}
      {tab === "chains" && <ChainsTab canEdit={canEdit} />}
      {tab === "payouts" && <MoneyTab canEdit={canEdit} sp={sp} />}
      {tab === "complaints" && <ComplaintsTab canEdit={canEdit} sp={sp} />}
      {tab === "reports" && <ReportsTab />}
      {tab === "rules" && <RulesTab canEdit={canEdit} />}
    </div>
  );
}

async function ProList({ sp, tab, lockStatus }: { sp: SP; tab: string; lockStatus?: boolean }) {
  const page = Math.max(1, Number(sp.page) || 1);
  const [{ rows, total }, types, plans] = await Promise.all([adminListPros({ q: sp.q, type: sp.type, status: sp.status, city: sp.city, plan: sp.plan, page, pageSize: 25 }), adminTypesWithCounts(), adminPlansWithCounts()]);
  const exportQs = new URLSearchParams({ kind: "pros", ...(sp.q ? { q: sp.q } : {}), ...(sp.type ? { type: sp.type } : {}), ...(sp.status ? { status: sp.status } : {}) }).toString();
  return (
    <div className="space-y-3">
      <form className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="tab" value={tab} />
        <input name="q" defaultValue={sp.q} placeholder="Name, firm, e-mail, mobile, partner ID, registration no." className={`${filterInput} w-full sm:w-80`} />
        <AutoSubmitSelect name="type" defaultValue={sp.type ?? ""} aria-label="Type"><option value="">Any type</option>{types.map((t) => <option key={t.type_key} value={t.type_key}>{t.label}</option>)}</AutoSubmitSelect>
        {!lockStatus && <AutoSubmitSelect name="status" defaultValue={sp.status ?? ""} aria-label="Status"><option value="">Any status</option>{PRO_STATUSES.map((s) => <option key={s} value={s}>{PRO_STATUS_LABEL[s]}</option>)}</AutoSubmitSelect>}
        {!lockStatus && <AutoSubmitSelect name="plan" defaultValue={sp.plan ?? ""} aria-label="Plan"><option value="">Any plan</option>{plans.map((p) => <option key={p.plan_key} value={p.plan_key}>{p.label}</option>)}</AutoSubmitSelect>}
        <input name="city" defaultValue={sp.city} placeholder="City or state" className={`${filterInput} w-36`} />
        <button className="h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-white">Search</button>
        <Link href={`/admin/pros/export?${exportQs}`} className="ml-auto text-[13px] font-semibold text-brand">Export these</Link>
      </form>
      <Table head={<><th className={th}>Professional</th><th className={th}>Type</th><th className={th}>Where</th><th className={th}>Status</th><th className={th}>Plan</th><th className={th}>Cases</th><th className={th}>Rating</th><th className={th}>Joined</th></>}>
        {rows.length === 0 && <tr><td className={`${td} py-8 text-center text-muted`} colSpan={8}>{lockStatus ? "No applications waiting. Nice." : "Nobody matches these filters."}</td></tr>}
        {rows.map((p) => (
          <tr key={p.id} className="hover:bg-mist/40">
            <td className={td}><Link href={`/admin/pros/${p.id}`} className="font-semibold text-ink hover:text-brand">{p.business_name || p.name}</Link><span className="block text-[12px] text-faint">{p.public_code} · {p.email}</span></td>
            <td className={td}>{p.type_label}</td>
            <td className={td}>{[p.city, p.state].filter(Boolean).join(", ") || "—"}</td>
            <td className={td}><Pill tone={PRO_STATUS_TONE[p.status as ProStatus]}>{PRO_STATUS_LABEL[p.status as ProStatus]}</Pill>{p.pending_kyc > 0 && <span className="ml-1.5 text-[11.5px] text-warn">{p.pending_kyc} paper{p.pending_kyc > 1 ? "s" : ""}</span>}</td>
            <td className={`${td} capitalize`}>{p.plan_key}</td>
            <td className={`${td} tabular-nums`}>{p.open_cases} open / {p.total_cases}</td>
            <td className={`${td} tabular-nums`}>{p.rating_count ? `${p.rating.toFixed(1)} (${p.rating_count})` : "—"}</td>
            <td className={`${td} whitespace-nowrap text-muted`}>{when(p.created_at)}</td>
          </tr>
        ))}
      </Table>
      <Pager page={page} total={total} pageSize={25} basePath="/admin/pros" params={{ tab, q: sp.q, type: sp.type, status: lockStatus ? undefined : sp.status, plan: sp.plan, city: sp.city }} />
    </div>
  );
}

async function TypesTab({ canEdit }: { canEdit: boolean }) {
  const [types, cats] = await Promise.all([adminTypesWithCounts(), adminCategoryMap()]);
  const active = types.filter((t) => t.is_active);
  return (
    <div className="space-y-5">
      <Panel title="Which professional sees which enquiry">
        <p className="mb-3 text-[13px] text-muted">When someone sends an enquiry, only verified professionals of the ticked types are offered it (then by plan priority, rating and workload).</p>
        {canEdit ? <CategoryMap cats={cats} types={active} /> : <p className="text-[13px] text-muted">You can view but not change this.</p>}
      </Panel>
      {canEdit && <Panel title="Add a professional type"><TypeForm /></Panel>}
      {types.map((t) => (
        <details key={t.type_key} className="rounded-2xl border border-line bg-white">
          <summary className="flex cursor-pointer flex-wrap items-center gap-3 px-4 py-3"><span className="font-semibold">{t.label}</span><span className="text-[12.5px] text-faint">{t.pros} signed up · {t.verified} verified</span>{!t.is_active && <Pill tone="muted">Hidden</Pill>}<span className="ml-auto text-[12px] text-faint">{t.type_key}</span></summary>
          <div className="border-t border-line p-4">{canEdit ? <TypeForm t={t} /> : <p className="text-[13px] text-muted">{t.description}</p>}</div>
        </details>
      ))}
    </div>
  );
}

async function PlansTab({ canEdit }: { canEdit: boolean }) {
  const [plans, packs, types] = await Promise.all([adminPlansWithCounts(), adminPacks(), adminTypesWithCounts()]);
  const topts = types.map((t) => ({ type_key: t.type_key, label: t.label }));
  return (
    <div className="space-y-5">
      <Panel title="Plans">
        <p className="mb-3 text-[13px] text-muted">A plan sets leads per month, who is offered new enquiries first, and the most open cases. The Free plan is what everyone falls back to when a paid term ends.</p>
        {canEdit && <details className="mb-4 rounded-xl border border-dashed border-line p-3"><summary className="cursor-pointer text-[13.5px] font-semibold">Add a plan</summary><div className="mt-3"><PlanForm types={topts} /></div></details>}
        <div className="space-y-3">{plans.map((p) => (
          <details key={p.plan_key} className="rounded-xl border border-line">
            <summary className="flex cursor-pointer flex-wrap items-center gap-3 px-4 py-3"><span className="font-semibold">{p.label}</span><span className="tabular-nums text-[13px]">{p.price > 0 ? `${inr(p.price)} / ${p.duration_days}d` : "Free"}</span><span className="text-[12.5px] text-faint">{p.monthly_picks} leads · priority {p.priority} · {p.subs} on it</span>{!p.is_active && <Pill tone="muted">Off sale</Pill>}</summary>
            <div className="border-t border-line p-4">{canEdit ? <PlanForm p={p} types={topts} /> : <p className="text-[13px] text-muted">{p.perks}</p>}</div>
          </details>))}</div>
      </Panel>
      <Panel title="Extra-lead credit packs">
        <div className="space-y-3">{packs.map((k) => <PackForm key={k.pack_key} k={k} />)}{canEdit && <div className="border-t border-line pt-3"><PackForm /></div>}</div>
      </Panel>
    </div>
  );
}

async function ChainsTab({ canEdit }: { canEdit: boolean }) {
  const [links, refs, types] = await Promise.all([adminLinks(), adminReferrals(), adminTypesWithCounts()]);
  const by = new Map<string, typeof links>();
  for (const l of links) (by.get(l.from_type) ?? by.set(l.from_type, []).get(l.from_type)!).push(l);
  return (
    <div className="space-y-5">
      <Panel title="Who works with whom">
        <p className="mb-3 text-[13px] text-muted">When a professional finishes work for a client, they are shown the types linked here as “who works with you”, with verified professionals from the client&apos;s city. A documenter links to a CA, a CA to a lawyer, and so on.</p>
        {canEdit && <div className="mb-4 rounded-xl bg-mist/50 p-3"><LinkForm types={types.filter((t) => t.is_active).map((t) => ({ type_key: t.type_key, label: t.label }))} /></div>}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3 [&>*]:min-w-0">{[...by].map(([from, ls]) => (
          <div key={from} className="min-w-0 rounded-xl border border-line p-3">
            <p className="mb-2 text-[13.5px] font-bold">{ls[0]!.from_label}</p>
            <ul className="space-y-1.5">{ls.map((l) => <li key={l.id} className="flex items-center justify-between gap-2 text-[13px]"><span className="min-w-0"><span className="font-semibold">→ {l.to_label}</span> <span className="text-faint">· {l.weight}/10</span>{l.note && <span className="block truncate text-[12px] text-muted">{l.note}</span>}</span>{canEdit && <DeleteLink id={l.id} />}</li>)}</ul>
          </div>))}</div>
      </Panel>
      <Panel title="Suggestions from professionals">
        <Table head={<><th className={th}>Case</th><th className={th}>From</th><th className={th}>Suggests</th><th className={th}>Why</th><th className={th}>Status</th><th className={th}></th></>}>
          {refs.length === 0 && <tr><td className={`${td} py-6 text-center text-muted`} colSpan={6}>No suggestions yet.</td></tr>}
          {refs.map((r) => <tr key={r.id}><td className={td}>{r.case_code}<span className="block text-[12px] text-faint">{r.first_name}</span></td><td className={td}>{r.from_pro}</td><td className={`${td} capitalize`}>{r.to_type.replace(/_/g, " ")}{r.category ? ` · ${r.category}` : ""}</td><td className={`${td} max-w-xs text-muted`}>{r.note}</td><td className={td}><Pill tone={r.status === "suggested" ? "warn" : r.status === "enquiry_created" ? "ok" : "muted"}>{r.status.replace(/_/g, " ")}</Pill></td><td className={td}>{canEdit && r.status === "suggested" ? <ReferralButtons id={r.id} /> : null}</td></tr>)}
        </Table>
      </Panel>
    </div>
  );
}

async function MoneyTab({ canEdit, sp }: { canEdit: boolean; sp: SP }) {
  const [quotes, payouts, ledger] = await Promise.all([unpaidQuotes(), adminPayouts(sp.pstatus), adminLedger(undefined, 30)]);
  return (
    <div className="space-y-5">
      <Panel title="Client payments to confirm">
        <p className="mb-3 text-[13px] text-muted">When the client has paid Sky for an accepted quote, book it here. Sky&apos;s cut is taken and the rest lands in the professional&apos;s wallet.</p>
        <Table head={<><th className={th}>Quote</th><th className={th}>Professional</th><th className={th}>Client</th><th className={th}>Fee</th><th className={th}>Status</th><th className={th}></th></>}>
          {quotes.length === 0 && <tr><td className={`${td} py-6 text-center text-muted`} colSpan={6}>Nothing waiting.</td></tr>}
          {quotes.map((q) => <tr key={q.id}><td className={td}>{q.number}<span className="block text-[12px] text-faint">{q.case_code}</span></td><td className={td}>{q.pro_name}</td><td className={td}>{q.first_name}</td><td className={`${td} tabular-nums`}>{inr(q.amount)}{q.gst_percent ? ` + ${q.gst_percent}% GST` : ""}</td><td className={td}><Pill tone="brand">{q.status}</Pill></td><td className={td}>{canEdit && <MarkQuotePaid id={q.id} />}</td></tr>)}
        </Table>
      </Panel>
      <Panel title="Payout requests" action={<Link href="/admin/pros/export?kind=payouts" className="text-[13px] font-semibold text-brand">Export</Link>}>
        <Table head={<><th className={th}>Professional</th><th className={th}>Amount</th><th className={th}>Wallet</th><th className={th}>Requested</th><th className={th}>Status</th><th className={th}></th></>}>
          {payouts.length === 0 && <tr><td className={`${td} py-6 text-center text-muted`} colSpan={6}>No payout requests.</td></tr>}
          {payouts.map((p) => <tr key={p.id}><td className={td}><Link className="font-semibold hover:text-brand" href={`/admin/pros/${p.pro_id}`}>{p.pro_name}</Link></td><td className={`${td} tabular-nums`}>{inr(p.amount)}</td><td className={`${td} tabular-nums text-muted`}>{inr(p.balance)}</td><td className={`${td} whitespace-nowrap text-muted`}>{when(p.requested_at)}</td><td className={td}><Pill tone={p.status === "paid" ? "ok" : p.status === "rejected" ? "sale" : "warn"}>{p.status}</Pill>{p.reference && <span className="ml-1 text-[12px] text-faint">{p.reference}</span>}</td><td className={td}>{canEdit && <PayoutButtons id={p.id} status={p.status} />}</td></tr>)}
        </Table>
      </Panel>
      <Panel title="Latest wallet entries">
        <Table head={<><th className={th}>When</th><th className={th}>Professional</th><th className={th}>Kind</th><th className={th}>Amount</th><th className={th}>Note</th></>}>
          {ledger.map((l) => <tr key={l.id}><td className={`${td} whitespace-nowrap text-muted`}>{when(l.created_at)}</td><td className={td}>{l.pro_name}</td><td className={`${td} capitalize`}>{l.kind}</td><td className={`${td} tabular-nums ${l.amount < 0 ? "text-sale" : "text-ok"}`}>{l.amount < 0 ? "−" : "+"}{inr(Math.abs(l.amount))}</td><td className={`${td} text-muted`}>{l.note}</td></tr>)}
        </Table>
      </Panel>
    </div>
  );
}

async function ComplaintsTab({ canEdit, sp }: { canEdit: boolean; sp: SP }) {
  const rows = await adminComplaints(sp.cstatus ?? "all");
  return (
    <Panel title="Complaints">
      <Table head={<><th className={th}>When</th><th className={th}>About</th><th className={th}>What happened</th><th className={th}>Status</th><th className={th}>Outcome</th></>}>
        {rows.length === 0 && <tr><td className={`${td} py-6 text-center text-muted`} colSpan={5}>No complaints.</td></tr>}
        {rows.map((c) => <tr key={c.id}><td className={`${td} whitespace-nowrap text-muted`}>{when(c.created_at)}</td><td className={td}><Link className="font-semibold hover:text-brand" href={`/admin/pros/${c.pro_id}`}>{c.pro_name}</Link></td><td className={`${td} max-w-sm text-muted`}>{c.body}</td><td className={td}><Pill tone={c.status === "open" ? "sale" : c.status === "investigating" ? "warn" : "muted"}>{c.status}</Pill></td><td className={td}>{canEdit ? <ComplaintForm c={c} /> : c.resolution}</td></tr>)}
      </Table>
    </Panel>
  );
}

async function ReportsTab() {
  const [types, pros] = await Promise.all([typeReport(), topPros()]);
  return (
    <div className="space-y-5">
      <Panel title="By professional type">
        <Table head={<><th className={th}>Type</th><th className={th}>Verified</th><th className={th}>Cases</th><th className={th}>Won</th><th className={th}>Avg rating</th><th className={th}>Fees booked</th><th className={th}>Sky&apos;s cut</th><th className={th}>Credits used</th></>}>
          {types.map((t) => <tr key={t.type_key}><td className={`${td} font-semibold`}>{t.label}</td><td className={`${td} tabular-nums`}>{t.verified}</td><td className={`${td} tabular-nums`}>{t.cases}</td><td className={`${td} tabular-nums`}>{t.won}{t.cases ? ` (${Math.round((t.won / t.cases) * 100)}%)` : ""}</td><td className={`${td} tabular-nums`}>{t.avg_rating ? Number(t.avg_rating).toFixed(1) : "—"}</td><td className={`${td} tabular-nums`}>{inr(t.revenue)}</td><td className={`${td} tabular-nums`}>{inr(t.commission)}</td><td className={`${td} tabular-nums`}>{t.credits_used}</td></tr>)}
        </Table>
      </Panel>
      <Panel title="Most active professionals">
        <Table head={<><th className={th}>Professional</th><th className={th}>Type</th><th className={th}>Cases</th><th className={th}>Won</th><th className={th}>Rating</th><th className={th}>Complaints</th></>}>
          {pros.length === 0 && <tr><td className={`${td} py-6 text-center text-muted`} colSpan={6}>No activity yet.</td></tr>}
          {pros.map((p) => <tr key={p.id}><td className={td}><Link className="font-semibold hover:text-brand" href={`/admin/pros/${p.id}`}>{p.name}</Link></td><td className={td}>{p.type_label}</td><td className={`${td} tabular-nums`}>{p.cases}</td><td className={`${td} tabular-nums`}>{p.won}</td><td className={`${td} tabular-nums`}>{p.rating_count ? p.rating.toFixed(1) : "—"}</td><td className={`${td} tabular-nums ${p.complaints ? "text-sale" : ""}`}>{p.complaints}</td></tr>)}
        </Table>
      </Panel>
    </div>
  );
}

async function RulesTab({ canEdit }: { canEdit: boolean }) {
  const s = await adminSettings();
  const values = Object.fromEntries(s.map((r) => [r.skey, r.svalue]));
  return <Panel title="Commission, payouts and verification rules">{canEdit ? <SettingsForm values={values} /> : <p className="text-[13px] text-muted">You can view but not change these.</p>}</Panel>;
}
