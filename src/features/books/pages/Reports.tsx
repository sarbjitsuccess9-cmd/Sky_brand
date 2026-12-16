import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Empty, LinkTabs, Panel, SubmitButton, Table, inputCls, q1, selSm, td, th } from "../components/kit";
import { StatementView } from "../components/StatementView";
import { listAccounts } from "../core";
import { buildReport } from "../reports";
import { getStatement, listStatements } from "../queries";
import { saveStatementAction } from "../actions";
import { REPORTS, currentFy, fmtDate, fyLabel, fyOptions, isReportId, type BooksDoc } from "../types";
import type { Ctx } from "./ctx";

export async function Reports({ a, base, sp, disclaimer }: Ctx) {
  const savedId = Number(q1(sp.saved)) || 0;
  const r = q1(sp.r) || "pnl";
  const tabs = [...REPORTS.map((x) => ({ key: x.id as string, label: x.label, href: `${base}/reports?r=${x.id}` })), { key: "saved", label: "Saved statements", href: `${base}/reports?r=saved` }];
  if (savedId) {
    const st = await getStatement(a.owner, savedId);
    if (!st) notFound();
    const doc = JSON.parse(st.payload) as BooksDoc;
    return (
      <>
        <LinkTabs items={tabs} active="saved" />
        <p className="mb-3 text-[13px] text-muted">Saved {fmtDate(st.created_at)} as <b>{st.label}</b>{st.is_final ? " (final)" : ""}. Figures are frozen as they were then.</p>
        <StatementView doc={doc} disclaimer={disclaimer} />
      </>
    );
  }
  if (r === "saved") {
    const list = await listStatements(a.owner);
    return (
      <>
        <LinkTabs items={tabs} active="saved" />
        {list.length === 0 ? <Empty title="No saved statements" body="Open a balance sheet, profit & loss or cash flow and use Save a copy - handy for your CA and for year-end." /> : (
          <Table head={<><th className={th}>Statement</th><th className={th}>As on</th><th className={th}>Saved</th><th className={th}></th></>}>
            {list.map((s) => <tr key={s.id}><td className={td}><span className="font-medium">{s.label}</span>{s.is_final ? <span className="ml-2 rounded-full bg-ok/10 px-2 py-0.5 text-[11px] font-semibold text-ok">final</span> : null}</td><td className={td}>{fmtDate(s.to_date)}</td><td className={td}>{fmtDate(s.created_at)} · {s.created_by}</td><td className={td}><Link href={`${base}/reports?saved=${s.id}`} className="font-semibold text-brand">Open</Link></td></tr>)}
          </Table>
        )}
      </>
    );
  }
  if (!isReportId(r)) notFound();
  const fy = Number(q1(sp.fy)) || currentFy();
  const p = { fy, from: q1(sp.from) || undefined, to: q1(sp.to) || undefined, asOf: q1(sp.asOf) || undefined, account: Number(q1(sp.account)) || undefined, compare: q1(sp.compare) === "1", q: q1(sp.q) || undefined };
  const [doc, accts] = await Promise.all([buildReport(a.owner, r, p), r === "ledger" ? listAccounts(a.owner) : Promise.resolve([])]);
  const qs = new URLSearchParams(Object.entries({ r, fy: String(fy), from: p.from, to: p.to, asOf: p.asOf, account: p.account ? String(p.account) : undefined, compare: p.compare ? "1" : undefined }).filter(([, v]) => v) as [string, string][]).toString();
  const canSave = ["bs", "pnl", "cf", "tb"].includes(r);
  return (
    <>
      <LinkTabs items={tabs} active={r} />
      <form action={`${base}/reports`} className="mb-4 flex flex-wrap items-center gap-2 books-noprint">
        <input type="hidden" name="r" value={r} />
        <select name="fy" defaultValue={String(fy)} className={selSm} aria-label="Financial year">{fyOptions(6).map((y) => <option key={y} value={y}>{fyLabel(y)}</option>)}</select>
        {r === "bs" ? <input type="date" name="asOf" defaultValue={p.asOf ?? ""} aria-label="As on" className={selSm} /> : <><input type="date" name="from" defaultValue={p.from ?? ""} aria-label="From" className={selSm} /><input type="date" name="to" defaultValue={p.to ?? ""} aria-label="To" className={selSm} /></>}
        {r === "ledger" && <select name="account" defaultValue={String(p.account ?? "")} className={`${selSm} max-w-[220px]`}>{accts.map((x) => <option key={x.id} value={x.id}>{x.code} · {x.name}</option>)}</select>}
        {(r === "pnl" || r === "bs") && <label className="flex items-center gap-1.5 text-[13px]"><input type="checkbox" name="compare" value="1" defaultChecked={p.compare} className="size-4 accent-brand" /> Compare with last year</label>}
        <button className="h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-white">Show</button>
      </form>
      <StatementView doc={doc} disclaimer={disclaimer} actions={a.perms.export ? <><Link href={`/api/books/export?${qs}&format=xls`} className="inline-flex h-9 items-center rounded-full border border-line bg-white px-3.5 text-[13px] font-semibold hover:border-ink">Excel</Link><Link href={`/api/books/export?${qs}&format=csv`} className="inline-flex h-9 items-center rounded-full border border-line bg-white px-3.5 text-[13px] font-semibold hover:border-ink">CSV</Link></> : null} />
      {canSave && (
        <Panel title="Save a copy" className="mt-4 books-noprint">
          <ActionForm action={saveStatementAction} className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="r" value={r} /><input type="hidden" name="fy" value={fy} />{p.from && <input type="hidden" name="from" value={p.from} />}{p.to && <input type="hidden" name="to" value={p.to} />}{p.asOf && <input type="hidden" name="asOf" value={p.asOf} />}
            <label className="block min-w-0 flex-1 basis-56"><span className="mb-1 block text-[12.5px] font-medium text-ink/80">Label</span><input name="label" maxLength={120} placeholder={`${doc.title} - ${doc.periodLabel}`} className={inputCls} /></label>
            <label className="flex items-center gap-1.5 pb-2 text-[13px]"><input type="checkbox" name="final" value="1" className="size-4 accent-brand" /> Mark as final</label>
            <SubmitButton>Save statement</SubmitButton>
          </ActionForm>
        </Panel>
      )}
    </>
  );
}
