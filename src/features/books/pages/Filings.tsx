import Link from "next/link";
import { notFound } from "next/navigation";
import { Check, Download, FileUp } from "lucide-react";
import { ActionForm, Badge, Empty, Field, Filters, FormGrid, Money, Pager, Panel, StatCard, SubmitButton, Table, areaCls, inputCls, q1, selectCls, selSm, td, th } from "../components/kit";
import { getSettings } from "../core";
import { caseInfo, filingEvents, filingFiles, filingItems, getFiling, listFilings, filingStats } from "../filings";
import { addItemAction, caCaseAction, createFilingAction, itemStatusAction, updateFilingAction, uploadFileAction } from "../actions";
import { CLIENT_TYPES, FILING_KINDS, FILING_STATUSES, FILING_STATUS_LABEL, FILING_STEPS, FILING_TONE, ITR_FORMS, currentFy, filingKindLabel, fmtDate, fyLabel, fyOptions, ayLabel } from "../types";
import { cn } from "@/lib/utils";
import { pageNo, type Ctx } from "./ctx";

const sizeKb = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export async function Filings(c: Ctx) {
  const { a, base, sp, rest } = c;
  if (rest[1]) return <FilingDetail c={c} id={Number(rest[1])} />;
  const s = await getSettings(a.owner);
  const f = { q: q1(sp.q), status: q1(sp.status), kind: q1(sp.kind), fy: Number(q1(sp.fyf)) || undefined, overdue: q1(sp.overdue) === "1", page: pageNo(sp.page) };
  const [list, stats] = await Promise.all([listFilings(a.owner, { ...f, pageSize: 25 }), filingStats(a.owner)]);
  const adding = q1(sp.new) === "1";
  const kind = q1(sp.kind) && adding ? q1(sp.kind) : "itr";
  return (
    <>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Open filings" value={stats.open} /><StatCard label="Overdue" value={stats.overdue} tone="sale" /><StatCard label="Estimated tax on open ITRs" value={<Money v={stats.tax} dp={0} />} tone="warn" /><StatCard label="Refunds expected" value={<Money v={stats.refund} dp={0} />} tone="ok" />
      </div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><p className="max-w-xl text-[13px] text-muted">Track each return from papers to e-verification. ITR for yourself or for the people you file for.</p><Link href={`${base}/filings?new=1`} className="inline-flex h-10 items-center rounded-full bg-brand px-5 text-[13px] font-semibold text-white">+ New filing</Link></div>
      {adding && (
        <ActionForm action={createFilingAction} className="mb-5 rounded-2xl border border-line bg-white p-4">
          <h2 className="mb-3 font-display text-[16px] font-bold">Start a filing</h2>
          <input type="hidden" name="deadlineId" value={q1(sp.deadline)} />
          <FormGrid>
            <Field label="What are you filing?"><select name="kind" defaultValue={kind} className={selectCls}>{FILING_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</select></Field>
            <Field label="Filing for (name)"><input name="clientName" required defaultValue={s.business_name} maxLength={190} className={inputCls} /></Field>
            <Field label="PAN"><input name="clientPan" defaultValue={s.pan} maxLength={10} className={`${inputCls} uppercase`} /></Field>
            <Field label="Client type"><select name="clientType" defaultValue={s.entity_type === "company" ? "company" : s.entity_type === "partnership" || s.entity_type === "llp" ? "firm" : "individual"} className={selectCls}>{CLIENT_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select></Field>
            <Field label="Financial year"><select name="fy" defaultValue={q1(sp.fy) || String(currentFy() - 1)} className={selectCls}>{fyOptions(6).map((y) => <option key={y} value={y}>{fyLabel(y)} ({ayLabel(y)})</option>)}</select></Field>
            <Field label="Period" hint="e.g. Oct 2026, Q2, or leave blank for the year"><input name="periodLabel" defaultValue={q1(sp.period)} maxLength={40} className={inputCls} /></Field>
            <Field label="ITR form (income tax only)" hint="We suggest one if you leave it blank"><select name="formType" className={selectCls} defaultValue=""><option value="">Suggest for me</option>{ITR_FORMS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select></Field>
            <Field label="Due date" hint="Blank = the usual due date"><input type="date" name="dueDate" defaultValue={q1(sp.due)} className={inputCls} /></Field>
            <Field label="Notes"><input name="notes" maxLength={255} className={inputCls} /></Field>
          </FormGrid>
          <div className="mt-3 flex gap-2"><SubmitButton>Create &amp; open checklist</SubmitButton><Link href={`${base}/filings`} className="inline-flex h-10 items-center rounded-full px-4 text-[13px] font-semibold text-muted hover:bg-mist">Cancel</Link></div>
        </ActionForm>
      )}
      <Filters action={`${base}/filings`} q={f.q}>
        <select name="kind" defaultValue={f.kind} className={selSm}><option value="">All kinds</option>{FILING_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</select>
        <select name="status" defaultValue={f.status} className={selSm}><option value="">Any status</option><option value="open">Open</option>{FILING_STATUSES.map((st) => <option key={st} value={st}>{FILING_STATUS_LABEL[st]}</option>)}</select>
        <select name="fyf" defaultValue={q1(sp.fyf)} className={selSm}><option value="">Any year</option>{fyOptions(6).map((y) => <option key={y} value={y}>{fyLabel(y)}</option>)}</select>
        <label className="flex items-center gap-1.5 text-[13px]"><input type="checkbox" name="overdue" value="1" defaultChecked={f.overdue} className="size-4 accent-brand" /> Overdue only</label>
      </Filters>
      <FilingTable base={base} rows={list.rows} />
      <Pager page={f.page} total={list.total} pageSize={25} basePath={`${base}/filings`} params={{ q: f.q, status: f.status, kind: f.kind, fyf: q1(sp.fyf), overdue: f.overdue ? "1" : "" }} />
    </>
  );
}

export function FilingTable({ base, rows, owners }: { base: string; rows: Awaited<ReturnType<typeof listFilings>>["rows"]; owners?: boolean }) {
  if (!rows.length) return <Empty title="No filings yet" body="Create one for your ITR, GST or TDS return and we'll build the document checklist for you." />;
  return (
    <Table head={<><th className={th}>Filing</th>{owners && <th className={th}>Client account</th>}<th className={th}>Year</th><th className={th}>Due</th><th className={th}>Status</th><th className={`${th} text-right`}>Tax / refund</th></>}>
      {rows.map((r) => (
        <tr key={r.id}>
          <td className={`${td} max-w-[300px]`}><Link href={`${base}/filings/${r.id}`} className="block truncate font-medium hover:text-brand">{r.title}</Link><span className="text-[12px] text-muted">{r.code} · {r.client_name}{r.client_pan ? ` · ${r.client_pan}` : ""}</span></td>
          {owners && <td className={td}>{r.owner_name}</td>}
          <td className={`${td} whitespace-nowrap`}>{fyLabel(r.fy)}</td>
          <td className={`${td} whitespace-nowrap`}>{fmtDate(r.due_date) || "-"}</td>
          <td className={td}><Badge tone={FILING_TONE[r.status] ?? "muted"}>{FILING_STATUS_LABEL[r.status] ?? r.status}</Badge></td>
          <td className={`${td} text-right`}>{r.refund_amount > 0 ? <span className="text-ok"><Money v={r.refund_amount} dp={0} /> refund</span> : r.tax_payable > 0 ? <Money v={r.tax_payable} dp={0} /> : "-"}</td>
        </tr>
      ))}
    </Table>
  );
}

async function FilingDetail({ c, id }: { c: Ctx; id: number }) {
  const { a, base } = c;
  const f = await getFiling(id);
  if (!f || (!a.isStaff && !(f.owner_role === a.owner.role && f.owner_id === a.owner.id))) notFound();
  const [items, acks, events, kase] = await Promise.all([filingItems(f.id), filingFiles(f.id, "ack"), filingEvents(f.id), caseInfo(f.doc_case_code)]);
  const step = FILING_STEPS.indexOf(f.status as (typeof FILING_STEPS)[number]);
  const got = items.filter((i) => i.status === "received" || i.status === "na").length;
  const isItr = f.kind === "itr";
  const staffView = a.isStaff && !(f.owner_role === "admin");
  return (
    <>
      <p className="mb-3 text-[13px]"><Link href={`${base}/filings`} className="font-semibold text-brand">← All filings</Link></p>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0"><p className="text-[12px] text-muted">{f.code} · {filingKindLabel(f.kind)}{f.form_type ? ` · ${f.form_type}` : ""} · {fyLabel(f.fy)}{isItr ? ` (${ayLabel(f.fy)})` : ""}</p><h2 className="font-display text-xl font-bold tracking-[-0.02em]">{f.client_name}{f.period_label && !isItr ? ` · ${f.period_label}` : ""}</h2><p className="text-[13px] text-muted">{f.client_pan || "PAN not added"} · due {fmtDate(f.due_date) || "no date"}</p></div>
        <Badge tone={FILING_TONE[f.status] ?? "muted"}>{FILING_STATUS_LABEL[f.status] ?? f.status}</Badge>
      </div>
      <ol className="no-scrollbar mb-5 flex gap-1 overflow-x-auto rounded-2xl border border-line bg-white p-2 text-[12px]">
        {FILING_STEPS.map((st, i) => <li key={st} className={cn("flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 font-semibold", i < step ? "bg-ok/10 text-ok" : i === step ? "bg-ink text-white" : "text-muted")}>{i < step && <Check className="size-3.5" />}{FILING_STATUS_LABEL[st]}</li>)}
      </ol>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">
          <Panel title={`Document checklist · ${got}/${items.length}`}>
            <ul className="divide-y divide-line">
              {items.map((i) => (
                <li key={i.id} className="py-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0"><p className="text-[14px] font-medium">{i.label}{!i.required && <span className="ml-1 text-[11px] text-muted">(optional)</span>}</p>{i.help && <p className="text-[12px] text-muted">{i.help}</p>}</div>
                    <ActionForm action={itemStatusAction} className="flex items-center gap-1.5">
                      <input type="hidden" name="filingId" value={f.id} /><input type="hidden" name="itemId" value={i.id} />
                      <select name="status" defaultValue={i.status} className={selSm} aria-label="Status"><option value="pending">Waiting</option><option value="received">Received</option><option value="na">Not applicable</option><option value="rejected">Needs redo</option></select>
                      <SubmitButton size="xs" variant="outline">Save</SubmitButton>
                    </ActionForm>
                  </div>
                  {i.files.length > 0 && <ul className="mt-1 space-y-0.5">{i.files.map((fl) => <li key={fl.id}><a href={`/api/books/file/${fl.id}`} className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-brand"><Download className="size-3.5" />{fl.name} <span className="font-normal text-muted">({sizeKb(fl.size)})</span></a></li>)}</ul>}
                  <ActionForm action={uploadFileAction} resetOnSuccess className="mt-2 flex flex-wrap items-center gap-2">
                    <input type="hidden" name="filingId" value={f.id} /><input type="hidden" name="itemId" value={i.id} /><input type="hidden" name="kind" value="item" />
                    <input type="file" name="file" accept=".pdf,.png,.jpg,.jpeg,.xls,.xlsx,.csv,.doc,.docx" className="max-w-full min-w-0 text-[12px] file:mr-2 file:rounded-full file:border-0 file:bg-mist file:px-3 file:py-1.5 file:text-[12px] file:font-semibold" />
                    <SubmitButton size="xs" variant="outline"><FileUp className="size-3.5" /> Upload</SubmitButton>
                  </ActionForm>
                </li>
              ))}
            </ul>
            <ActionForm action={addItemAction} resetOnSuccess className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3"><input type="hidden" name="filingId" value={f.id} /><input name="label" placeholder="Add another document" className={`${inputCls} max-w-xs`} /><label className="flex items-center gap-1.5 text-[12.5px]"><input type="checkbox" name="required" value="1" defaultChecked className="size-4 accent-brand" /> Needed</label><SubmitButton size="sm" variant="outline">Add</SubmitButton></ActionForm>
          </Panel>
          <Panel title="Filed acknowledgement">
            {acks.length > 0 && <ul className="mb-3 space-y-1">{acks.map((fl) => <li key={fl.id}><a href={`/api/books/file/${fl.id}`} className="inline-flex items-center gap-1 text-[13px] font-semibold text-brand"><Download className="size-4" />{fl.name} <span className="font-normal text-muted">· {fmtDate(fl.created_at)}</span></a></li>)}</ul>}
            <ActionForm action={uploadFileAction} resetOnSuccess className="flex flex-wrap items-center gap-2"><input type="hidden" name="filingId" value={f.id} /><input type="hidden" name="kind" value="ack" />
              <input type="file" name="file" accept=".pdf,.png,.jpg,.jpeg" className="max-w-full min-w-0 text-[12px] file:mr-2 file:rounded-full file:border-0 file:bg-mist file:px-3 file:py-1.5 file:text-[12px] file:font-semibold" /><SubmitButton size="sm">Upload acknowledgement</SubmitButton></ActionForm>
            <p className="mt-2 text-[12px] text-muted">The ITR-V / acknowledgement from the portal. Stored privately - only you and Sky finance staff can open it.</p>
          </Panel>
        </div>
        <div className="min-w-0 space-y-4">
          <Panel title="Status &amp; details">
            <ActionForm action={updateFilingAction} className="space-y-3">
              <input type="hidden" name="id" value={f.id} />
              <FormGrid cols={2}>
                <Field label="Status" className="sm:col-span-2"><select name="status" defaultValue={f.status} className={selectCls}>{FILING_STATUSES.map((st) => <option key={st} value={st}>{FILING_STATUS_LABEL[st]}</option>)}</select></Field>
                {isItr && <Field label="ITR form"><select name="formType" defaultValue={f.form_type} className={selectCls}><option value="">-</option>{ITR_FORMS.map((t) => <option key={t.id} value={t.id}>{t.id}</option>)}</select></Field>}
                {isItr && <Field label="Regime"><select name="regime" defaultValue={f.regime} className={selectCls}><option value="">Not decided</option><option value="new">New</option><option value="old">Old</option></select></Field>}
                <Field label="Acknowledgement no."><input name="ackNo" defaultValue={f.ack_no} maxLength={60} className={inputCls} /></Field>
                <Field label="Due date"><input type="date" name="dueDate" defaultValue={f.due_date ?? ""} className={inputCls} /></Field>
                <Field label="Filed on"><input type="date" name="filedOn" defaultValue={f.filed_on ?? ""} className={inputCls} /></Field>
                <Field label="E-verified on"><input type="date" name="verifiedOn" defaultValue={f.verified_on ?? ""} className={inputCls} /></Field>
                <Field label="Tax payable"><input name="taxPayable" inputMode="decimal" defaultValue={f.tax_payable || ""} className={inputCls} /></Field>
                <Field label="Tax paid"><input name="taxPaid" inputMode="decimal" defaultValue={f.tax_paid || ""} className={inputCls} /></Field>
                <Field label="Refund"><input name="refund" inputMode="decimal" defaultValue={f.refund_amount || ""} className={inputCls} /></Field>
                <Field label="Name"><input name="clientName" defaultValue={f.client_name} className={inputCls} /></Field>
                <Field label="PAN"><input name="clientPan" defaultValue={f.client_pan} maxLength={10} className={`${inputCls} uppercase`} /></Field>
                <Field label="Notes" className="sm:col-span-2"><textarea name="notes" defaultValue={f.notes ?? ""} rows={3} className={areaCls} /></Field>
              </FormGrid>
              <SubmitButton>Save changes</SubmitButton>
            </ActionForm>
          </Panel>
          {isItr && <Panel title="Tax estimate"><p className="mb-3 text-[13px] text-muted">{f.comp_json ? "A saved estimate is attached to this filing." : "Work out old vs new regime and the presumptive scheme before you file."}</p><Link href={`${base}/tax?filing=${f.id}`} className="inline-flex h-10 items-center rounded-full border border-line bg-white px-5 text-[13px] font-semibold hover:border-ink">Open the tax calculator</Link></Panel>}
          {!a.isStaff && f.owner_role === "entrepreneur" && (
            <Panel title="Want a CA to file it?">
              {kase ? <p className="text-[13px]">A Sky CA case <b>{kase.code}</b> is {kase.status.replace(/_/g, " ")}. <Link href={`/engine/documents/cases/${kase.code}`} className="font-semibold text-brand">Open case</Link></p> : (
                <ActionForm action={caCaseAction}><input type="hidden" name="id" value={f.id} /><p className="mb-2 text-[13px] text-muted">Hand this filing to a Sky chartered accountant. We open a case in Documents with the fee quoted up front.</p><SubmitButton variant="outline">Ask a Sky CA</SubmitButton></ActionForm>
              )}
            </Panel>
          )}
          {staffView && kase && <Panel title="Sky CA case"><p className="text-[13px]">Case <b>{kase.code}</b> · {kase.status.replace(/_/g, " ")} · fee {kase.fee} ({kase.fee_status}). <Link href={`/admin/documents/cases/${kase.id}`} className="font-semibold text-brand">Open in Documents</Link></p></Panel>}
          <Panel title="History"><ul className="space-y-2 text-[12.5px]">{events.map((e) => <li key={e.id}><span className="text-muted">{fmtDate(e.created_at)} · {e.actor}</span><br />{e.detail}</li>)}</ul></Panel>
        </div>
      </div>
    </>
  );
}
