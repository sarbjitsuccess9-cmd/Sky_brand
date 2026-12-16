import Link from "next/link";
import { ActionForm, ConfirmButton, Empty, Field, Filters, FormGrid, Money, Pager, StatCard, StatusBadge, SubmitButton, Table, areaCls, inputCls, q1, selectCls, selSm, td, th } from "../components/kit";
import { AmountGst } from "../components/ClientBits";
import { listAccounts, listBanks, listParties } from "../core";
import { billTotals, listBills } from "../queries";
import { tdsRates } from "../tax";
import { payBillAction, saveBillAction, voidBillAction } from "../actions";
import { fmtDate, todayISO } from "../types";
import { pageNo, type Ctx } from "./ctx";

export async function Bills(c: Ctx) {
  const { a, base, sp } = c;
  const f = { q: q1(sp.q), status: q1(sp.status), page: pageNo(sp.page) };
  const [list, tot, parties, accts, banks, tds] = await Promise.all([listBills(a.owner, f), billTotals(a.owner), listParties(a.owner), listAccounts(a.owner), listBanks(a.owner), tdsRates(todayISO())]);
  const suppliers = parties.filter((p) => p.kind !== "customer");
  const exp = accts.filter((x) => x.is_active && (x.type === "expense" || x.subtype === "inventory" || x.subtype === "fixed_asset"));
  const adding = q1(sp.new) === "1" || suppliers.length === 0 && q1(sp.new) !== "0" && list.total === 0;
  return (
    <>
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <StatCard label="You owe suppliers" value={<Money v={tot.owing} dp={0} />} hint={`${tot.open} open bill(s)`} />
        <StatCard label="Overdue" value={<Money v={tot.overdue} dp={0} />} tone="sale" />
        <div className="col-span-2 flex items-center justify-end sm:col-span-1"><Link href={`${base}/bills?new=1`} className="inline-flex h-10 items-center rounded-full bg-brand px-5 text-[13px] font-semibold text-white">+ Add a supplier bill</Link></div>
      </div>
      {adding && (
        <ActionForm action={saveBillAction} resetOnSuccess className="mb-5 rounded-2xl border border-line bg-white p-4">
          <h2 className="font-display text-[16px] font-bold">New supplier bill</h2>
          <p className="mb-3 text-[12.5px] text-muted">{suppliers.length === 0 ? <>Add a supplier first in <Link className="font-semibold text-brand" href={`${base}/parties?new=supplier`}>Parties</Link>.</> : "A bill you will pay later. If you deduct TDS, pick the section and we track the deposit."}</p>
          <FormGrid>
            <Field label="Supplier"><select name="partyId" required className={selectCls} defaultValue=""><option value="">Choose…</option>{suppliers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
            <Field label="Bill number"><input name="billNo" maxLength={60} className={inputCls} /></Field>
            <Field label="Bill date"><input type="date" name="date" defaultValue={todayISO()} required className={inputCls} /></Field>
            <Field label="Due date"><input type="date" name="dueDate" className={inputCls} /></Field>
            <Field label="Expense type"><select name="accountId" required className={selectCls} defaultValue=""><option value="">Choose…</option>{exp.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
            <AmountGst showItc />
            <Field label="TDS section" hint="Only if you deduct tax before paying"><select name="tdsSection" className={selectCls} defaultValue=""><option value="">No TDS</option>{tds.map((t) => <option key={t.section} value={t.section}>{t.section} · {t.label} ({t.rate}%)</option>)}</select></Field>
            <Field label="TDS rate %" hint="Leave blank to use the section rate"><input name="tdsRate" inputMode="decimal" className={inputCls} /></Field>
            <Field label="Note" className="sm:col-span-2"><textarea name="note" maxLength={255} rows={2} className={areaCls} /></Field>
          </FormGrid>
          <div className="mt-3"><SubmitButton>Save bill</SubmitButton></div>
        </ActionForm>
      )}
      <Filters action={`${base}/bills`} q={f.q}><select name="status" defaultValue={f.status} className={selSm}><option value="">All</option><option value="due">Unpaid</option><option value="overdue">Overdue</option><option value="paid">Paid</option><option value="void">Cancelled</option></select></Filters>
      {list.rows.length === 0 ? <Empty title="No bills" body="Add what suppliers bill you so you can see what is due and claim GST credit." /> : (
        <>
          <Table head={<><th className={th}>Supplier</th><th className={th}>Bill</th><th className={th}>Due</th><th className={`${th} text-right`}>Total</th><th className={`${th} text-right`}>TDS</th><th className={`${th} text-right`}>Owing</th><th className={th}>Status</th><th className={th}></th></>}>
            {list.rows.map((b) => (
              <tr key={b.id}>
                <td className={td}><Link href={`${base}/parties/${b.party_id}`} className="font-medium hover:text-brand">{b.party_name}</Link><span className="block text-[12px] text-muted">{b.account_name}</span></td>
                <td className={td}>{b.bill_no || "-"}<span className="block text-[12px] text-muted">{fmtDate(b.bill_date)}</span></td>
                <td className={`${td} whitespace-nowrap ${b.overdue ? "font-semibold text-sale" : ""}`}>{fmtDate(b.due_date) || "-"}</td>
                <td className={`${td} text-right`}><Money v={b.total} /></td>
                <td className={`${td} text-right`}>{b.tds_amount ? <Money v={b.tds_amount} /> : "-"}</td>
                <td className={`${td} text-right font-semibold`}><Money v={b.status === "void" ? 0 : b.owing} /></td>
                <td className={td}><StatusBadge s={b.status} /></td>
                <td className={td}>
                  {(b.status === "open" || b.status === "part") && (
                    <details className="relative">
                      <summary className="cursor-pointer list-none rounded-full bg-ok/10 px-3 py-1 text-center text-[12px] font-semibold text-ok [&::-webkit-details-marker]:hidden">Pay</summary>
                      <ActionForm action={payBillAction} resetOnSuccess className="absolute right-0 z-20 mt-1 w-64 space-y-2 rounded-xl border border-line bg-white p-3 shadow-card">
                        <input type="hidden" name="id" value={b.id} />
                        <input type="date" name="date" defaultValue={todayISO()} className={inputCls} />
                        <select name="bankId" className={selectCls} defaultValue={banks.find((x) => x.is_default)?.id}>{banks.filter((x) => x.is_active).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
                        <input name="amount" inputMode="decimal" defaultValue={b.owing} className={inputCls} aria-label="Amount" />
                        <SubmitButton size="sm">Record payment</SubmitButton>
                      </ActionForm>
                    </details>
                  )}
                  {b.status !== "void" && a.perms.delete && <ActionForm action={voidBillAction}><input type="hidden" name="id" value={b.id} /><ConfirmButton confirmLabel="Cancel bill?">Cancel</ConfirmButton></ActionForm>}
                </td>
              </tr>
            ))}
          </Table>
          <Pager page={list.page} total={list.total} pageSize={list.pageSize} basePath={`${base}/bills`} params={{ q: f.q, status: f.status }} />
        </>
      )}
    </>
  );
}
