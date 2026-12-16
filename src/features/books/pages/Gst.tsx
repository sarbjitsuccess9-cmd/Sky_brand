import Link from "next/link";
import { ActionForm, Details, Empty, Field, FormGrid, LinkTabs, Money, Panel, StatCard, StatusBadge, SubmitButton, Table, inputCls, q1, selectCls, selSm, td, th } from "../components/kit";
import { StatementView } from "../components/StatementView";
import { listBanks } from "../core";
import { buildReport } from "../reports";
import { listTds } from "../queries";
import { tdsRates } from "../tax";
import { addTdsReceivedAction, depositTdsAction, gstSettleAction } from "../actions";
import { buildReport as invReport } from "@/features/invoicing/reports/reportQueries";
import { fmtDate, fyLabel, fyOptions, currentFy, todayISO } from "../types";
import type { Ctx } from "./ctx";

export async function Gst({ a, base, sp, disclaimer }: Ctx) {
  const fy = Number(q1(sp.fy)) || currentFy();
  const [doc, banks] = await Promise.all([buildReport(a.owner, "gst", { fy }), listBanks(a.owner)]);
  let sheets: Awaited<ReturnType<typeof invReport>> | null = null;
  const month = q1(sp.month) || todayISO().slice(0, 7);
  if (q1(sp.sheet)) { try { sheets = await invReport({ kind: "owner", owner: { role: a.owner.role, id: a.owner.id } }, q1(sp.sheet) === "gstr3b" ? "gstr3b" : "gstr1", { month }); } catch { sheets = null; } }
  return (
    <>
      <form action={`${base}/gst`} className="mb-4 flex flex-wrap items-center gap-2">
        <select name="fy" defaultValue={String(fy)} className={selSm}>{fyOptions().map((y) => <option key={y} value={y}>{fyLabel(y)}</option>)}</select>
        <button className="h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-white">Show</button>
        <Link href={`/api/books/export?r=gst&fy=${fy}&format=xls`} className="h-9 rounded-full border border-line bg-white px-4 text-[13px] font-semibold leading-9">Excel</Link>
        <Link href={`/api/books/export?r=gst&fy=${fy}&format=csv`} className="h-9 rounded-full border border-line bg-white px-4 text-[13px] font-semibold leading-9">CSV</Link>
      </form>
      <StatementView doc={doc} disclaimer={`${disclaimer} Working sheets only - file your GST returns on the GST portal.`} />
      <Details title="Set off GST and record payment">
        <p className="mb-3 text-[13px] text-muted">Clears output tax against your input credit (IGST, then CGST, then SGST) and records the rest as paid from the bank. A working entry - keep the challan.</p>
        <ActionForm action={gstSettleAction} resetOnSuccess>
          <FormGrid cols={4}><Field label="Date"><input type="date" name="date" defaultValue={todayISO()} className={inputCls} /></Field>
            <Field label="Paid from"><select name="bankId" className={selectCls}>{banks.filter((b) => b.is_active).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
            <Field label="Note"><input name="memo" maxLength={200} placeholder="GST for Oct 2026" className={inputCls} /></Field>
            <div className="self-end"><SubmitButton>Post set-off</SubmitButton></div></FormGrid>
        </ActionForm>
      </Details>
      <Details title="GSTR-1 / GSTR-3B working sheets (from your bills)">
        {(
          <>
            <form action={`${base}/gst`} className="mb-3 flex flex-wrap items-center gap-2">
              <input type="hidden" name="fy" value={fy} /><input type="month" name="month" defaultValue={month} className={selSm} />
              <button name="sheet" value="gstr1" className="h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-white">GSTR-1 sheet</button>
              <button name="sheet" value="gstr3b" className="h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-white">GSTR-3B sheet</button>
            </form>
            {sheets ? <StatementView doc={{ id: q1(sp.sheet), title: sheets.title, entity: undefined, periodLabel: sheets.periodLabel, from: `${month}-01`, to: `${month}-28`, kpis: [], sections: sheets.sections, notes: [...(sheets.notes ?? []), "Working sheet from your issued bills - not a filing."] }} /> : <p className="text-[13px] text-muted">Pick a month and a sheet. These come from the bills you issued with the bill generator.</p>}
          </>
        )}
      </Details>
    </>
  );
}

export async function Tds({ a, base, sp, disclaimer }: Ctx) {
  const fy = Number(q1(sp.fy)) || currentFy();
  const dir = q1(sp.dir) || "deducted_by_us";
  const [rows, banks, rates] = await Promise.all([listTds(a.owner, { fy, direction: dir }), listBanks(a.owner), tdsRates(todayISO())]);
  const due = rows.filter((r) => r.direction === "deducted_by_us" && r.status === "deducted");
  const sum = (xs: typeof rows) => xs.reduce((s, r) => s + r.tds_amount, 0);
  const byQ = ["Q1", "Q2", "Q3", "Q4"].map((q) => ({ q, n: rows.filter((r) => r.quarter === q).length, amt: sum(rows.filter((r) => r.quarter === q)) }));
  return (
    <>
      <LinkTabs active={dir} items={[{ key: "deducted_by_us", label: "TDS I deducted (to deposit)", href: `${base}/tds?fy=${fy}&dir=deducted_by_us` }, { key: "deducted_from_us", label: "TDS customers deducted from me (credit)", href: `${base}/tds?fy=${fy}&dir=deducted_from_us` }]} />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard label={dir === "deducted_by_us" ? "Still to deposit" : "Credit in your return"} value={<Money v={dir === "deducted_by_us" ? sum(due) : sum(rows)} dp={0} />} tone="sale" />
        {byQ.map((q) => <StatCard key={q.q} label={`${q.q} · ${fyLabel(fy)}`} value={<Money v={q.amt} dp={0} />} hint={`${q.n} deduction(s)`} />)}
      </div>
      {dir === "deducted_by_us" ? (
        <>
          {rows.length === 0 ? <Empty title="No TDS deducted yet" body="Pick a TDS section when you add a supplier bill and it is tracked here until you deposit it." /> : (
            <ActionForm action={depositTdsAction} className="mb-5">
              <Table head={<><th className={th}></th><th className={th}>Date</th><th className={th}>Deductee</th><th className={th}>Section</th><th className={`${th} text-right`}>Paid</th><th className={`${th} text-right`}>TDS</th><th className={th}>Qtr</th><th className={th}>Status</th></>}>
                {rows.map((r) => <tr key={r.id}><td className={td}>{r.status === "deducted" && <input type="checkbox" name="id" value={r.id} className="size-4 accent-brand" aria-label="Select" />}</td><td className={`${td} whitespace-nowrap`}>{fmtDate(r.txn_date)}</td><td className={td}>{r.party_name}<span className="block text-[12px] text-muted">{r.pan}</span></td><td className={td}>{r.section}</td><td className={`${td} text-right`}><Money v={r.amount_paid} /></td><td className={`${td} text-right font-semibold`}><Money v={r.tds_amount} /></td><td className={td}>{r.quarter}</td><td className={td}><StatusBadge s={r.status} />{r.challan_no && <span className="block text-[11.5px] text-muted">{r.challan_no}</span>}</td></tr>)}
              </Table>
              {due.length > 0 && (
                <div className="mt-3 rounded-2xl border border-line bg-white p-4">
                  <p className="mb-2 text-[13px] font-semibold">Tick the rows you deposited, then record the challan</p>
                  <FormGrid cols={4}><Field label="Date deposited"><input type="date" name="date" defaultValue={todayISO()} className={inputCls} /></Field>
                    <Field label="Paid from"><select name="bankId" className={selectCls}>{banks.filter((b) => b.is_active).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
                    <Field label="Challan no."><input name="challan" maxLength={40} className={inputCls} /></Field><div className="self-end"><SubmitButton>Record deposit</SubmitButton></div></FormGrid>
                </div>
              )}
            </ActionForm>
          )}
        </>
      ) : (
        <>
          <Panel title="Add TDS a customer deducted from your payment" className="mb-4">
            <ActionForm action={addTdsReceivedAction} resetOnSuccess>
              <FormGrid cols={4}><Field label="Customer / deductor"><input name="partyName" required className={inputCls} /></Field><Field label="Their PAN / TAN"><input name="pan" maxLength={10} className={`${inputCls} uppercase`} /></Field>
                <Field label="Section"><select name="section" className={selectCls}>{rates.map((r) => <option key={r.section} value={r.section}>{r.section} · {r.label}</option>)}</select></Field>
                <Field label="Date"><input type="date" name="date" defaultValue={todayISO()} className={inputCls} /></Field>
                <Field label="Amount paid to you"><input name="amountPaid" required inputMode="decimal" className={inputCls} /></Field><Field label="TDS rate %"><input name="rate" required inputMode="decimal" className={inputCls} /></Field>
                <Field label="Certificate / 26AS ref"><input name="certNo" className={inputCls} /></Field><div className="self-end"><SubmitButton>Save</SubmitButton></div></FormGrid>
            </ActionForm>
          </Panel>
          {rows.length > 0 && <Table head={<><th className={th}>Date</th><th className={th}>Deductor</th><th className={th}>Section</th><th className={`${th} text-right`}>Paid</th><th className={`${th} text-right`}>TDS</th><th className={th}>Qtr</th></>}>{rows.map((r) => <tr key={r.id}><td className={td}>{fmtDate(r.txn_date)}</td><td className={td}>{r.party_name}</td><td className={td}>{r.section}</td><td className={`${td} text-right`}><Money v={r.amount_paid} /></td><td className={`${td} text-right font-semibold`}><Money v={r.tds_amount} /></td><td className={td}>{r.quarter}</td></tr>)}</Table>}
        </>
      )}
      <details className="mt-5 rounded-2xl border border-line bg-white p-4"><summary className="cursor-pointer text-[13px] font-semibold">TDS rates in force</summary>
        <ul className="mt-2 grid gap-1 text-[12.5px] sm:grid-cols-2">{rates.map((r) => <li key={r.section} className="flex justify-between gap-3"><span>{r.section} · {r.label}</span><span className="tabular-nums text-muted">{r.rate}%{r.threshold ? ` above ₹${r.threshold.toLocaleString("en-IN")}` : ""}</span></li>)}</ul>
        <p className="mt-2 text-[11.5px] text-muted">{disclaimer} Rates come from a dated table maintained by Sky staff.</p></details>
    </>
  );
}
