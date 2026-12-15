import Link from "next/link";
import { notFound } from "next/navigation";
import { can, requirePermission } from "@/features/admin/access";
import { PageHeader, Panel, Table, td, th } from "@/features/admin/components/AdminUI";
import { Pill, inr, when } from "@/features/pros/components/ui";
import { DeletePro, KycReview, LogComplaint, ProControls, RevealNumber, ReviewToggle, StatusForm, ComplaintForm } from "@/features/pros/components/AdminForms";
import { adminCases, adminComplaints, adminKyc, adminLedger, adminReviews } from "@/features/pros/adminQueries";
import { getPro, getType, listPlans } from "@/features/pros/queries";
import { balanceOf } from "@/features/pros/money";
import { creditsFor } from "@/features/pros/enquiryAdapter";
import { PRO_STATUS_LABEL, PRO_STATUS_TONE } from "@/features/pros/types";

export const metadata = { title: "Professional" };

export default async function AdminProDetail({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("pros", "view");
  const id = Number((await params).id);
  const pro = await getPro(id);
  if (!pro) notFound();
  const [canEdit, canDelete, type, plans, kyc, cases, reviews, complaints, ledger, bal, credits] = await Promise.all([
    can("pros", "edit"), can("pros", "delete"), getType(pro.type_key), listPlans(false), adminKyc(id), adminCases(id), adminReviews(id), adminComplaints("all", id), adminLedger(id, 30), balanceOf(id), creditsFor(id),
  ]);
  return (
    <div>
      <PageHeader eyebrow={`${pro.public_code} · ${type?.label ?? pro.type_key}`} title={pro.business_name || pro.name}
        description={`${pro.name} · ${[pro.city, pro.state].filter(Boolean).join(", ") || "no city yet"} · joined ${when(pro.created_at)}`}
        actions={<><Pill tone={PRO_STATUS_TONE[pro.status]}>{PRO_STATUS_LABEL[pro.status]}</Pill><Link href="/admin/pros" className="text-[13px] font-semibold text-brand">← All professionals</Link></>} />
      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <div className="min-w-0 space-y-4">
          <Panel title="Profile">
            <dl className="grid gap-x-6 gap-y-2 text-[13.5px] sm:grid-cols-2">
              {[["E-mail", pro.email], ["Mobile", pro.mobile], [type?.registration_label ?? "Registration", pro.registration_no ?? "—"], ["Experience", `${pro.experience_years} years`], ["Languages", pro.languages ?? "—"], ["Takes clients", pro.service_area], ["Plan", `${pro.plan_key}${pro.plan_ends_at ? ` until ${when(pro.plan_ends_at)}` : ""}`], ["Credits left this month", String(credits.left)], ["Wallet", `${inr(bal.balance)} (${inr(bal.available)} free)`], ["Rating", pro.rating_count ? `${pro.rating.toFixed(1)} from ${pro.rating_count}` : "—"], ["Last sign-in", pro.last_login_at ? when(pro.last_login_at) : "never"], ["Accepting enquiries", pro.accepting ? "yes" : "paused by them"]].map(([k, v]) => <div key={k}><dt className="text-[12px] text-faint">{k}</dt><dd className="font-medium">{v}</dd></div>)}
            </dl>
            {pro.bio && <p className="mt-3 rounded-xl bg-mist/60 p-3 text-[13.5px] text-muted">{pro.bio}</p>}
            {pro.status_reason && <p className="mt-3 text-[13px] text-sale">Last reason: {pro.status_reason}</p>}
          </Panel>
          <Panel title={`Verification papers (${kyc.length})`}>
            {kyc.length === 0 ? <p className="text-[13.5px] text-muted">Nothing uploaded yet.</p> : <ul className="divide-y divide-line">{kyc.map((k) => (
              <li key={k.id} className="space-y-1.5 py-3 text-[13.5px]">
                <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-semibold capitalize">{k.kind.replace(/_/g, " ")}{k.number_last4 ? ` · ••••${k.number_last4}` : ""}</span><Pill tone={k.status === "approved" ? "ok" : k.status === "rejected" ? "sale" : "warn"}>{k.status}</Pill></div>
                <p className="text-[12.5px] text-faint">{k.original_name ?? "number only"} · sent {when(k.created_at)}{k.note ? ` · ${k.note}` : ""}</p>
                <div className="flex flex-wrap items-center gap-2">{k.stored_path && <a href={`/api/pro/file/kyc/${k.id}`} className="text-[13px] font-semibold text-brand">Open paper (logged)</a>}{k.number_last4 && canEdit && <RevealNumber id={k.id} />}{canEdit && k.status === "submitted" && <KycReview id={k.id} />}</div>
              </li>))}</ul>}
          </Panel>
          <Panel title={`Cases (${cases.length})`}>
            <Table head={<><th className={th}>Case</th><th className={th}>Client</th><th className={th}>Stage</th><th className={th}>Fee</th><th className={th}>Opened</th></>}>
              {cases.length === 0 && <tr><td className={`${td} py-5 text-center text-muted`} colSpan={5}>No cases yet.</td></tr>}
              {cases.map((c) => <tr key={c.id}><td className={td}>{c.code}<span className="block max-w-56 truncate text-[12px] text-faint">{c.title}</span></td><td className={td}>{c.first_name}</td><td className={td}><Pill tone={c.status === "won" ? "ok" : c.status === "open" ? "brand" : "muted"}>{c.status === "open" ? c.stage.replace(/_/g, " ") : c.status}</Pill></td><td className={`${td} tabular-nums`}>{c.fee_amount ? `${inr(c.fee_amount)}${c.fee_paid ? " ✓" : ""}` : "—"}</td><td className={`${td} whitespace-nowrap text-muted`}>{when(c.created_at)}</td></tr>)}
            </Table>
          </Panel>
          <Panel title="Reviews">
            {reviews.length === 0 ? <p className="text-[13.5px] text-muted">None yet.</p> : <ul className="divide-y divide-line">{reviews.map((r) => <li key={r.id} className="flex items-start justify-between gap-3 py-2.5 text-[13.5px]"><span className="min-w-0"><span className="font-semibold">{r.reviewer_name || "Client"} · {"★".repeat(r.rating)}</span>{r.status === "hidden" && <Pill tone="muted">hidden</Pill>}<span className="block text-muted">{r.body}</span></span>{canEdit && <ReviewToggle id={r.id} hidden={r.status === "hidden"} />}</li>)}</ul>}
          </Panel>
        </div>
        <div className="min-w-0 space-y-4">
          {canEdit && <Panel title="Decision"><StatusForm id={id} status={pro.status} /></Panel>}
          {canEdit && <Panel title="Controls & money"><ProControls pro={pro} plans={plans.map((p) => ({ plan_key: p.plan_key, label: p.label }))} /></Panel>}
          <Panel title="Complaints">
            {complaints.length > 0 && <ul className="mb-3 space-y-3">{complaints.map((c) => <li key={c.id} className="text-[13.5px]"><p className="text-muted">{c.body}</p><div className="mt-1.5 flex flex-wrap items-center gap-2"><Pill tone={c.status === "open" ? "sale" : "muted"}>{c.status}</Pill>{canEdit && <ComplaintForm c={c} />}</div></li>)}</ul>}
            {canEdit && <LogComplaint id={id} />}
          </Panel>
          <Panel title="Wallet">
            {ledger.length === 0 ? <p className="text-[13.5px] text-muted">No entries.</p> : <ul className="divide-y divide-line">{ledger.map((l) => <li key={l.id} className="flex items-center justify-between gap-3 py-2 text-[13px]"><span className="min-w-0 truncate">{l.note ?? l.kind}<span className="block text-[11.5px] text-faint">{when(l.created_at)}</span></span><span className={`tabular-nums font-semibold ${l.amount < 0 ? "text-sale" : "text-ok"}`}>{l.amount < 0 ? "−" : "+"}{inr(Math.abs(l.amount))}</span></li>)}</ul>}
          </Panel>
          {canDelete && <DeletePro id={id} />}
        </div>
      </div>
    </div>
  );
}
