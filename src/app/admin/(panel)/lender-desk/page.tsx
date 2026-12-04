import Link from "next/link";
import { Download, Phone } from "lucide-react";
import { ActionForm, SubmitButton } from "@/features/admin/components/ActionForm";
import { LinkTabs, PageHeader, Panel, StatCard, Table, td, th, filterInput } from "@/features/admin/components/AdminUI";
import { Badge } from "@/components/ui/Bits";
import { deleteLenderAction, markDeskReadAction, replyLoanMessageAction, requestDocumentAction, reviewDocumentAction, saveLenderAction, saveProductAction, shareLeadAction, updateApplicationAction } from "@/features/funding/admin-actions";
import { deskCounts, getDeskApplication, listDeskApplications, listLeads, listLenders, listProducts, listStaff, type DeskDetail } from "@/features/funding/queries";
import { ROLE_LABEL, STATUSES, STATUS_LABEL, type FundingRole, type LoanStatus } from "@/features/funding/types";
import { formatDate, formatINR, timeAgo } from "@/lib/format";

export const metadata = { title: "Lender desk" };
export const dynamic = "force-dynamic";

type SP = Promise<{ tab?: string; app?: string; status?: string; eligibility?: string; role?: string; q?: string }>;
const TONE: Record<LoanStatus, "ok" | "warn" | "sale" | "brand" | "muted"> = {
  submitted: "brand", agent_call: "brand", eligibility_review: "warn", eligible: "ok", not_eligible: "sale", documents_requested: "warn", documents_received: "brand",
  approved: "ok", rejected: "sale", disbursed: "ok", closed: "muted",
};
const ELIG_TONE = { untagged: "muted", eligible: "ok", not_eligible: "sale" } as const;
const sel = "h-9 w-full rounded-lg border border-line bg-white px-2 text-[13px] outline-none focus:border-brand";
const inp = "h-9 w-full rounded-lg border border-line bg-white px-2.5 text-[13px] outline-none focus:border-brand";
const lbl = "mb-1 block text-[11px] font-semibold uppercase tracking-wider text-faint";
const roleLabel = (r: string) => ROLE_LABEL[r as FundingRole] ?? r;

export default async function LenderDeskPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const tab = ["queue", "leads", "lenders", "products"].includes(sp.tab ?? "") ? sp.tab! : "queue";
  const counts = await deskCounts();
  const appId = Number(sp.app) || 0;

  return (
    <div className="space-y-6">
      <PageHeader title="Lender desk" description="Loan applications from every panel: call the applicant, tag eligibility, request documents, assign a lender and record the decision. Every update notifies the member." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Open applications" value={String(counts.open)} />
        <StatCard label="Unread messages" value={String(counts.unread)} />
        <StatCard label="Tagged eligible" value={String(counts.eligible)} hint={`of ${counts.total} leads`} />
        <StatCard label="Total allotted" value={formatINR(counts.allotted)} />
      </div>
      <LinkTabs
        active={appId ? "queue" : tab}
        items={[
          { key: "queue", label: "Applications", href: "/admin/lender-desk", count: counts.open },
          { key: "leads", label: "Leads", href: "/admin/lender-desk?tab=leads", count: counts.total },
          { key: "lenders", label: "Lender partners", href: "/admin/lender-desk?tab=lenders" },
          { key: "products", label: "Loan products", href: "/admin/lender-desk?tab=products" },
        ]}
      />
      {appId ? <Detail id={appId} /> : tab === "queue" ? <Queue sp={sp} /> : tab === "leads" ? <Leads eligibility={sp.eligibility} /> : tab === "lenders" ? <Lenders /> : <Products />}
    </div>
  );
}

async function Queue({ sp }: { sp: Awaited<SP> }) {
  const rows = await listDeskApplications({ status: sp.status ?? "open", eligibility: sp.eligibility, role: sp.role, q: sp.q });
  return (
    <Panel
      title="Applications"
      action={
        <form className="flex flex-wrap items-center gap-2">
          <input name="q" defaultValue={sp.q} placeholder="Name, phone, ref…" className={`${filterInput} w-40`} />
          <select name="status" defaultValue={sp.status ?? "open"} className={filterInput}>
            <option value="open">All open</option>
            <option value="">Everything</option>
            {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </select>
          <select name="eligibility" defaultValue={sp.eligibility ?? ""} className={filterInput}>
            <option value="">Any eligibility</option>
            <option value="eligible">Eligible</option>
            <option value="not_eligible">Not eligible</option>
            <option value="untagged">Untagged</option>
          </select>
          <select name="role" defaultValue={sp.role ?? ""} className={filterInput}>
            <option value="">Any panel</option>
            {Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <button className="h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-white">Filter</button>
        </form>
      }
      bodyClass="p-0"
    >
      <Table head={<><th className={th}>Applicant</th><th className={th}>Loan</th><th className={th}>Call</th><th className={th}>Stage</th><th className={th}>Agent / lender</th><th className={th} /></>}>
        {rows.length === 0 && <tr><td colSpan={6} className={`${td} py-10 text-center text-muted`}>No applications match.</td></tr>}
        {rows.map((r) => (
          <tr key={r.id}>
            <td className={td}>
              <p className="font-semibold">{r.member_name}</p>
              <p className="text-[12px] text-muted">{r.business_name || "—"} · {roleLabel(r.member_role)}</p>
            </td>
            <td className={td}>
              <p className="font-semibold">{formatINR(r.amount_requested)}</p>
              <p className="font-mono text-[11px] text-muted">{r.ref} · {formatDate(r.created_at)}</p>
            </td>
            <td className={td}><a href={`tel:${r.contact_phone}`} className="inline-flex items-center gap-1 font-semibold text-brand"><Phone className="size-3.5" />{r.contact_phone}</a></td>
            <td className={td}>
              <div className="flex flex-wrap items-center gap-1">
                <Badge tone={TONE[r.status]}>{STATUS_LABEL[r.status]}</Badge>
                <Badge tone={ELIG_TONE[r.eligibility]}>{r.eligibility === "untagged" ? "Untagged" : r.eligibility === "eligible" ? "Eligible" : "Not eligible"}</Badge>
                {r.unread > 0 && <Badge tone="sale">{r.unread} new msg</Badge>}
                {r.open_docs > 0 && <Badge tone="warn">{r.open_docs} doc to check</Badge>}
              </div>
            </td>
            <td className={td}>
              <p className="text-[13px]">{r.assigned_agent || <span className="text-faint">Unassigned</span>}</p>
              <p className="text-[12px] text-muted">{r.lender_name ? `${r.lender_name}${r.amount_allotted ? ` · ${formatINR(r.amount_allotted)}` : ""}` : "No lender yet"}</p>
            </td>
            <td className={`${td} text-right`}><Link href={`/admin/lender-desk?app=${r.id}`} className="rounded-full bg-ink px-3.5 py-1.5 text-[12px] font-semibold text-white">Open</Link></td>
          </tr>
        ))}
      </Table>
    </Panel>
  );
}

async function Leads({ eligibility }: { eligibility?: string }) {
  const [rows, lenders] = await Promise.all([listLeads(eligibility), listLenders(true)]);
  const csv = `/admin/lender-desk/export${eligibility ? `?eligibility=${eligibility}` : ""}`;
  return (
    <Panel
      title="Leads for lenders"
      action={
        <div className="flex flex-wrap items-center gap-2">
          {[["", "All"], ["eligible", "Eligible"], ["not_eligible", "Not eligible"], ["untagged", "Untagged"]].map(([k, l]) => (
            <Link key={k} href={`/admin/lender-desk?tab=leads${k ? `&eligibility=${k}` : ""}`} className={`rounded-full px-3 py-1 text-[12px] font-semibold ring-1 ring-line ${(eligibility ?? "") === k ? "bg-ink text-white" : "bg-white text-muted"}`}>{l}</Link>
          ))}
          <a href={csv} className="inline-flex items-center gap-1.5 rounded-full bg-brand px-3.5 py-1.5 text-[12px] font-semibold text-white"><Download className="size-3.5" /> Export CSV</a>
        </div>
      }
      bodyClass="p-0"
    >
      <Table head={<><th className={th}>Lead</th><th className={th}>Contact</th><th className={th}>Loan</th><th className={th}>Tag</th><th className={th}>Shared with</th></>}>
        {rows.length === 0 && <tr><td colSpan={5} className={`${td} py-10 text-center text-muted`}>No leads yet — they appear when members apply.</td></tr>}
        {rows.map((r) => (
          <tr key={r.lead_id}>
            <td className={td}><Link href={`/admin/lender-desk?app=${r.id}`} className="font-semibold hover:text-brand">{r.member_name}</Link><p className="text-[12px] text-muted">{r.business_name || "—"} · {r.city || "—"}</p></td>
            <td className={td}><a href={`tel:${r.contact_phone}`} className="font-semibold text-brand">{r.contact_phone}</a><p className="text-[12px] text-muted">{r.contact_email}</p></td>
            <td className={td}>{formatINR(r.amount_requested)}<p className="text-[12px] text-muted">{r.tenure_months} months · {r.purpose}</p></td>
            <td className={td}><Badge tone={ELIG_TONE[r.eligibility]}>{r.eligibility === "untagged" ? "Untagged" : r.eligibility === "eligible" ? "Eligible" : "Not eligible"}</Badge></td>
            <td className={td}>
              <ActionForm action={shareLeadAction} className="flex items-center gap-1.5">
                <input type="hidden" name="application_id" value={r.id} />
                <select name="lender_id" defaultValue={lenders.find((l) => l.name === r.lender_name)?.id ?? ""} className={`${sel} w-40`}>
                  <option value="">Not shared</option>
                  {lenders.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                </select>
                <SubmitButton size="sm" variant="outline">Save</SubmitButton>
              </ActionForm>
              {r.shared_at && <p className="mt-0.5 text-[11px] text-muted">Shared {timeAgo(r.shared_at)}</p>}
            </td>
          </tr>
        ))}
      </Table>
    </Panel>
  );
}

async function Lenders() {
  const lenders = await listLenders();
  const form = (l?: (typeof lenders)[number]) => (
    <ActionForm action={saveLenderAction} resetOnSuccess={!l} className="grid gap-3 sm:grid-cols-6">
      {l && <input type="hidden" name="id" value={l.id} />}
      <label className="sm:col-span-2"><span className={lbl}>Lender name</span><input name="name" required defaultValue={l?.name} className={inp} /></label>
      <label><span className={lbl}>Contact person</span><input name="contact_name" defaultValue={l?.contact_name ?? ""} className={inp} /></label>
      <label><span className={lbl}>Phone</span><input name="phone" defaultValue={l?.phone ?? ""} className={inp} /></label>
      <label className="sm:col-span-2"><span className={lbl}>Email</span><input name="email" type="email" defaultValue={l?.email ?? ""} className={inp} /></label>
      <label className="sm:col-span-2"><span className={lbl}>Logo</span><input name="logo" type="file" accept="image/*" className={`${inp} pt-1.5`} /></label>
      <label className="sm:col-span-3"><span className={lbl}>Notes</span><input name="notes" defaultValue={l?.notes ?? ""} className={inp} /></label>
      <label><span className={lbl}>Status</span><select name="is_active" defaultValue={l && !l.is_active ? "off" : "on"} className={sel}><option value="on">Active</option><option value="off">Paused</option></select></label>
      <div className="flex items-end"><SubmitButton size="sm">{l ? "Save" : "Add lender"}</SubmitButton></div>
    </ActionForm>
  );
  return (
    <div className="space-y-4">
      <Panel title="Add a lender partner">{form()}<p className="mt-3 text-[12px] text-muted">A lender login is planned: partners will see only the leads shared with them.</p></Panel>
      {lenders.map((l) => (
        <Panel key={l.id} title={`${l.name}${l.is_active ? "" : " (paused)"}`} action={<span className="text-[12px] text-muted">{l.apps} application{l.apps === 1 ? "" : "s"}</span>}>
          {l.logo && <img src={l.logo} alt="" className="mb-3 h-9 rounded bg-white object-contain" />}
          {form(l)}
          <form action={deleteLenderAction} className="mt-2"><input type="hidden" name="id" value={l.id} /><button className="text-[12px] font-semibold text-sale hover:underline">{l.apps ? "Pause this lender (has applications)" : "Delete lender"}</button></form>
        </Panel>
      ))}
    </div>
  );
}

async function Products() {
  const products = await listProducts(true);
  const form = (p?: (typeof products)[number]) => (
    <ActionForm action={saveProductAction} resetOnSuccess={!p} className="grid gap-3 sm:grid-cols-6">
      {p && <input type="hidden" name="id" value={p.id} />}
      <label className="sm:col-span-2"><span className={lbl}>Title</span><input name="title" required defaultValue={p?.title} className={inp} /></label>
      <label className="sm:col-span-4"><span className={lbl}>One-line description</span><input name="blurb" required defaultValue={p?.blurb} className={inp} /></label>
      <label><span className={lbl}>Min amount ₹</span><input name="min_amount" type="number" required defaultValue={p?.min_amount ?? 50000} className={inp} /></label>
      <label><span className={lbl}>Max amount ₹</span><input name="max_amount" type="number" required defaultValue={p?.max_amount ?? 1000000} className={inp} /></label>
      <label><span className={lbl}>Min months</span><input name="min_tenure" type="number" required defaultValue={p?.min_tenure ?? 6} className={inp} /></label>
      <label><span className={lbl}>Max months</span><input name="max_tenure" type="number" required defaultValue={p?.max_tenure ?? 36} className={inp} /></label>
      <label><span className={lbl}>Indicative rate</span><input name="indicative_rate" defaultValue={p?.indicative_rate ?? ""} className={inp} /></label>
      <label><span className={lbl}>Badge</span><input name="badge" defaultValue={p?.badge ?? ""} className={inp} /></label>
      <label><span className={lbl}>Sort</span><input name="sort_order" type="number" defaultValue={p?.sort_order ?? 100} className={inp} /></label>
      <label className="flex items-end gap-2 pb-2 text-[13px]">{p ? <><input type="checkbox" name="is_active" defaultChecked={!!p.is_active} /> Show to members</> : null}</label>
      <div className="flex items-end"><SubmitButton size="sm">{p ? "Save" : "Add product"}</SubmitButton></div>
    </ActionForm>
  );
  return (
    <div className="space-y-4">
      <p className="rounded-xl bg-brand-50 px-4 py-3 text-[13px] text-brand-700">These cards appear in every member&apos;s Funding page. Amounts and rates are shown as <strong>indicative</strong> only.</p>
      <Panel title="Add a loan product">{form()}</Panel>
      {products.map((p) => <Panel key={p.id} title={p.title}>{form(p)}</Panel>)}
    </div>
  );
}

function turnover(json: string | null) {
  try {
    const xs = JSON.parse(json ?? "[]") as { month: string; amount: number }[];
    return xs.length ? xs : null;
  } catch {
    return null;
  }
}

async function Detail({ id }: { id: number }) {
  const [a, lenders, staff] = await Promise.all([getDeskApplication(id), listLenders(true), listStaff()]);
  if (!a) return <Panel title="Not found"><Link href="/admin/lender-desk" className="text-brand">Back to the queue</Link></Panel>;
  await markDeskReadAction(id);
  return <DetailBody a={a} lenders={lenders} staff={staff} />;
}

function DetailBody({ a, lenders, staff }: { a: DeskDetail; lenders: Awaited<ReturnType<typeof listLenders>>; staff: { id: number; name: string }[] }) {
  const months = turnover(a.turnover_json);
  const avg = months ? Math.round(months.reduce((s, m) => s + m.amount, 0) / months.length) : null;
  return (
    <div className="space-y-5">
      <Link href="/admin/lender-desk" className="text-[13px] font-semibold text-brand">← All applications</Link>
      <div className="grid gap-5 xl:grid-cols-[1.1fr_1fr] [&>*]:min-w-0">
        <div className="space-y-5">
          <Panel title={`${a.member_name} · ${a.ref}`} action={<Badge tone={TONE[a.status]}>{STATUS_LABEL[a.status]}</Badge>}>
            <a href={`tel:${a.contact_phone}`} className="mb-4 inline-flex items-center gap-2 rounded-full bg-brand px-5 py-2.5 text-[15px] font-bold text-white"><Phone className="size-4" /> Call {a.contact_phone}</a>
            <dl className="grid gap-x-6 gap-y-3 text-[13.5px] sm:grid-cols-2">
              {([
                ["Panel", `${roleLabel(a.member_role)} #${a.member_id}`], ["Email", a.contact_email], ["Business", `${a.business_name || "—"} (${a.business_type || "—"})`],
                ["City · experience", `${a.city || "—"} · ${a.years_in_business ?? 0} yrs`], ["Loan wanted", `${formatINR(a.amount_requested)} over ${a.tenure_months} months`],
                ["Purpose", `${a.purpose}${a.product_title ? ` (${a.product_title})` : ""}`], ["Aadhaar", a.aadhaar_masked], ["PAN", a.pan_masked],
                ["Consent given", formatDate(a.consent_at)], ["Applied", formatDate(a.created_at)],
              ] as const).map(([k, v]) => (
                <div key={k}><dt className={lbl}>{k}</dt><dd className="font-medium">{v}</dd></div>
              ))}
            </dl>
            {months && (
              <div className="mt-4 rounded-xl bg-mist p-3 text-[13px]">
                <p className={lbl}>Monthly turnover entered (average {formatINR(avg)})</p>
                <div className="grid grid-cols-2 gap-x-6 gap-y-1 sm:grid-cols-3">{months.map((m) => <span key={m.month}>{m.month}: <strong>{formatINR(m.amount)}</strong></span>)}</div>
              </div>
            )}
          </Panel>

          <Panel title="Documents">
            <ul className="divide-y divide-line">
              {a.docs.length === 0 && <li className="py-3 text-[13px] text-muted">None yet.</li>}
              {a.docs.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-[13.5px]">
                  <div>
                    <p className="font-semibold">{d.file_url ? <a href={d.file_url} target="_blank" rel="noreferrer" className="text-brand hover:underline">{d.title}</a> : d.title}</p>
                    <p className="text-[12px] text-muted">{d.status === "requested" ? `Requested by ${d.requested_by ?? "staff"} · waiting for the member` : `${d.status} · ${timeAgo(d.uploaded_at)}`}{d.review_note ? ` · ${d.review_note}` : ""}</p>
                  </div>
                  {d.status === "uploaded" && (
                    <ActionForm action={reviewDocumentAction} className="flex items-center gap-1.5">
                      <input type="hidden" name="doc_id" value={d.id} />
                      <input name="review_note" placeholder="Note (optional)" className={`${inp} w-36`} />
                      <SubmitButton size="sm" variant="ok" name="decision" value="accepted">Accept</SubmitButton>
                      <SubmitButton size="sm" variant="danger" name="decision" value="rejected">Send back</SubmitButton>
                    </ActionForm>
                  )}
                </li>
              ))}
            </ul>
            <ActionForm action={requestDocumentAction} resetOnSuccess className="mt-3 grid gap-2 border-t border-line pt-3 sm:grid-cols-[1fr_1fr_auto]">
              <input type="hidden" name="id" value={a.id} />
              <label><span className={lbl}>Ask the member for</span><input name="title" required placeholder="Last 6 months' bank statement" className={inp} /></label>
              <label><span className={lbl}>Note (optional)</span><input name="note" placeholder="PDF is fine" className={inp} /></label>
              <div className="flex items-end"><SubmitButton size="sm">Request document</SubmitButton></div>
            </ActionForm>
          </Panel>

          <Panel title="Messages">
            <div className="max-h-72 space-y-2 overflow-y-auto">
              {a.messages.length === 0 && <p className="text-[13px] text-muted">No messages.</p>}
              {a.messages.map((m) => (
                <div key={m.id} className={`flex ${m.sender === "member" ? "justify-start" : "justify-end"}`}>
                  <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-[13px] ${m.sender === "member" ? "bg-mist" : "bg-brand text-white"}`}>
                    <p className="text-[11px] font-bold opacity-70">{m.sender === "member" ? a.member_name : `${m.sender_name ?? "Sky"}${m.sender === "lender" ? " (lender)" : ""}`}</p>
                    <p className="whitespace-pre-wrap">{m.body}</p>
                    <p className="mt-0.5 text-[10.5px] opacity-60">{timeAgo(m.created_at)}</p>
                  </div>
                </div>
              ))}
            </div>
            <ActionForm action={replyLoanMessageAction} resetOnSuccess className="mt-3 flex flex-wrap items-end gap-2 border-t border-line pt-3">
              <input type="hidden" name="id" value={a.id} />
              <textarea name="body" required rows={2} placeholder="Reply to the member…" className="min-w-0 flex-1 rounded-lg border border-line bg-white p-2.5 text-[13px] outline-none focus:border-brand" />
              <select name="as" className={`${sel} w-28`}><option value="agent">As agent</option><option value="lender">As lender</option></select>
              <SubmitButton size="sm">Send</SubmitButton>
            </ActionForm>
          </Panel>
        </div>

        <div className="space-y-5">
          <Panel title="Stage, eligibility & decision">
            <ActionForm action={updateApplicationAction} className="grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="id" value={a.id} />
              <label><span className={lbl}>Stage</span><select name="status" defaultValue={a.status} className={sel}>{STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select></label>
              <label><span className={lbl}>Eligibility tag</span><select name="eligibility" defaultValue={a.eligibility} className={sel}><option value="untagged">Untagged</option><option value="eligible">Eligible</option><option value="not_eligible">Not eligible</option></select></label>
              <label><span className={lbl}>Agent (calls the applicant)</span>
                <select name="assigned_staff_id" defaultValue={a.assigned_staff_id ?? ""} className={sel}><option value="">Unassigned</option>{staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
              <label><span className={lbl}>Lender</span>
                <select name="lender_id" defaultValue={a.lender_id ?? ""} className={sel}><option value="">None yet</option>{lenders.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
              <label><span className={lbl}>Amount allotted ₹</span><input name="amount_allotted" inputMode="numeric" defaultValue={a.amount_allotted ?? ""} placeholder="e.g. 500000" className={inp} /></label>
              <label className="flex items-end gap-2 pb-2 text-[13px]"><input type="checkbox" name="didnt_work_out" /> Closing as &quot;didn&apos;t work out&quot; (15-day wait)</label>
              <label className="sm:col-span-2"><span className={lbl}>Note shown to the member</span><textarea name="decision_note" rows={2} defaultValue={a.decision_note ?? ""} className="w-full rounded-lg border border-line bg-white p-2.5 text-[13px] outline-none focus:border-brand" /></label>
              <p className="text-[12px] text-muted sm:col-span-2">Approved / disbursed need a lender and an amount. Rejected and not-eligible stop the application and the member can reapply after 15 days{a.reapply_after ? ` (currently ${formatDate(a.reapply_after)})` : ""}.</p>
              <div className="sm:col-span-2"><SubmitButton>Save changes</SubmitButton></div>
            </ActionForm>
          </Panel>
          <Panel title="Audit trail">
            <ul className="space-y-2 text-[13px]">
              {a.events.map((e) => (
                <li key={e.id}><span className="font-semibold">{e.event.replace(/_/g, " ")}</span>{e.detail && <span className="text-muted"> — {e.detail}</span>}<span className="block text-[11.5px] text-faint">{formatDate(e.created_at, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span></li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}
