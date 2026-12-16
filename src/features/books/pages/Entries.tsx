import Link from "next/link";
import { ActionForm, ConfirmButton, Empty, Field, Filters, FormGrid, Money, Pager, SubmitButton, StatusBadge, Table, areaCls, inputCls, q1, selectCls, selSm, td, th } from "../components/kit";
import { AmountGst } from "../components/ClientBits";
import { listAccounts, listBanks, listParties } from "../core";
import { listEntries } from "../queries";
import { saveEntryAction, voidEntryAction } from "../actions";
import { ENTRY_KINDS, entryKindLabel, fmtDate, todayISO, type EntryKind } from "../types";
import { pageNo, type Ctx } from "./ctx";

export async function EntryForm({ c, kind }: { c: Ctx; kind: EntryKind }) {
  const [accts, banks, parties] = await Promise.all([listAccounts(c.a.owner), listBanks(c.a.owner), listParties(c.a.owner)]);
  const k = ENTRY_KINDS.find((e) => e.id === kind)!;
  const cats = accts.filter((x) => x.is_active && (kind === "income" ? x.type === "income" && x.subtype !== "sales_return" && x.subtype !== "round" : kind === "expense" ? x.type === "expense" : false));
  const customers = parties.filter((p) => p.kind !== "supplier");
  const suppliers = parties.filter((p) => p.kind === "supplier" || p.kind === "both" || p.kind === "other");
  const bankOpts = banks.filter((b) => b.is_active).map((b) => <option key={b.id} value={b.id}>{b.name}</option>);
  const gst = kind === "income" || kind === "expense";
  return (
    <ActionForm action={saveEntryAction} resetOnSuccess className="mb-5 rounded-2xl border border-line bg-white p-4">
      <input type="hidden" name="kind" value={kind} />
      <h2 className="font-display text-[16px] font-bold">{k.label}</h2>
      <p className="mb-3 text-[12.5px] text-muted">{k.hint}</p>
      <FormGrid>
        <Field label="Date"><input type="date" name="date" defaultValue={todayISO()} required className={inputCls} /></Field>
        {(kind === "income" || kind === "receipt") && <Field label="Customer" hint={kind === "income" ? "Leave blank for a cash sale" : undefined}><select name="partyId" required={kind === "receipt"} className={selectCls} defaultValue=""><option value="">{kind === "income" ? "Walk-in / not needed" : "Choose a customer…"}</option>{customers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>}
        {(kind === "expense" || kind === "payment") && <Field label="Supplier" hint={kind === "expense" ? "Needed only if you haven't paid yet" : undefined}><select name="partyId" required={kind === "payment"} className={selectCls} defaultValue=""><option value="">{kind === "expense" ? "Not needed" : "Choose a supplier…"}</option>{suppliers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>}
        {(kind === "income" || kind === "expense") && <Field label={kind === "income" ? "What is it for?" : "What did you spend on?"}><select name="accountId" required className={selectCls} defaultValue=""><option value="">Choose…</option>{cats.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>}
        {kind !== "transfer" && <Field label={kind === "income" || kind === "receipt" || kind === "capital" ? "Money came into" : "Paid from"} hint={kind === "income" ? "Choose 'Not received yet' to add it to what the customer owes" : kind === "expense" ? "Choose 'Not paid yet' to add it to what you owe the supplier" : undefined}>
          <select name="bankId" required={kind !== "income" && kind !== "expense"} className={selectCls} defaultValue={banks.find((b) => b.is_default)?.id ?? ""}>{(kind === "income" || kind === "expense") && <option value="">{kind === "income" ? "Not received yet" : "Not paid yet"}</option>}{bankOpts}</select></Field>}
        {kind === "transfer" && <><Field label="From"><select name="bankId" required className={selectCls}>{bankOpts}</select></Field><Field label="To"><select name="toBankId" required className={selectCls}>{bankOpts}</select></Field></>}
        {gst ? <AmountGst showItc={kind === "expense"} /> : <Field label="Amount"><input name="amount" inputMode="decimal" required placeholder="0.00" className={inputCls} /></Field>}
        <Field label="Reference" hint="Invoice no., UPI ref, cheque no."><input name="ref" maxLength={80} className={inputCls} /></Field>
        <Field label="Note" className="sm:col-span-2"><textarea name="note" maxLength={255} className={areaCls} rows={2} /></Field>
      </FormGrid>
      <div className="mt-3 flex gap-2"><SubmitButton>Save entry</SubmitButton><Link href={`${c.base}/entries`} className="inline-flex h-10 items-center rounded-full px-4 text-[13px] font-semibold text-muted hover:bg-mist">Cancel</Link></div>
    </ActionForm>
  );
}

export async function Entries(c: Ctx) {
  const { a, base, sp } = c;
  const newKind = q1(sp.new) as EntryKind;
  const f = { q: q1(sp.q), kind: q1(sp.kind), from: q1(sp.from), to: q1(sp.to), bank: Number(q1(sp.bank)) || undefined, status: q1(sp.status), page: pageNo(sp.page) };
  const [list, banks] = await Promise.all([listEntries(a.owner, f), listBanks(a.owner)]);
  const params = { q: f.q, kind: f.kind, from: f.from, to: f.to, bank: q1(sp.bank), status: f.status };
  return (
    <>
      <div className="mb-4 flex flex-wrap gap-1.5">
        {ENTRY_KINDS.map((k) => <Link key={k.id} href={`${base}/entries?new=${k.id}`} className={`rounded-full px-3 py-1.5 text-[12.5px] font-semibold ring-1 ring-inset ${newKind === k.id ? "bg-brand text-white ring-brand" : "bg-white text-ink ring-line hover:ring-ink"}`}>+ {k.label.split(" (")[0]}</Link>)}
      </div>
      {ENTRY_KINDS.some((k) => k.id === newKind) && <EntryForm c={c} kind={newKind} />}
      <Filters action={`${base}/entries`} q={f.q}>
        <select name="kind" defaultValue={f.kind} className={selSm}><option value="">All kinds</option>{ENTRY_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label.split(" (")[0]}</option>)}</select>
        <select name="bank" defaultValue={q1(sp.bank)} className={selSm}><option value="">All accounts</option>{banks.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
        <input type="date" name="from" defaultValue={f.from} aria-label="From" className={selSm} /><input type="date" name="to" defaultValue={f.to} aria-label="To" className={selSm} />
        <select name="status" defaultValue={f.status} className={selSm}><option value="">Live &amp; cancelled</option><option value="posted">Live</option><option value="void">Cancelled</option></select>
      </Filters>
      {list.rows.length === 0 ? <Empty title="No entries match" body="Add a sale, an expense or a payment to see it here. Bills you issue are posted automatically and show in Reports." /> : (
        <>
          <Table head={<><th className={th}>Date</th><th className={th}>Type</th><th className={th}>Details</th><th className={th}>Account</th><th className={`${th} text-right`}>GST</th><th className={`${th} text-right`}>Amount</th><th className={th}></th></>}>
            {list.rows.map((e) => (
              <tr key={e.id} className={e.status === "void" ? "opacity-50" : ""}>
                <td className={`${td} whitespace-nowrap`}>{fmtDate(e.entry_date)}</td>
                <td className={td}>{entryKindLabel(e.kind).split(" (")[0]} {e.status === "void" && <StatusBadge s="void" />}</td>
                <td className={`${td} max-w-[280px]`}><span className="block truncate font-medium">{e.party_name ?? e.account_name ?? "-"}</span><span className="block truncate text-[12px] text-muted">{e.note || e.ref || ""}</span></td>
                <td className={td}>{e.kind === "transfer" ? `${e.bank_name} → ${e.to_bank_name}` : e.bank_name ?? <span className="text-warn">On credit</span>}</td>
                <td className={`${td} text-right`}>{e.gst_amount ? <Money v={e.gst_amount} /> : "-"}</td>
                <td className={`${td} text-right font-semibold`}><Money v={e.total} /></td>
                <td className={`${td} text-right`}>{e.status === "posted" && a.perms.delete && (
                  <ActionForm action={voidEntryAction}><input type="hidden" name="id" value={e.id} /><ConfirmButton confirmLabel="Cancel entry?">Cancel</ConfirmButton></ActionForm>)}</td>
              </tr>
            ))}
          </Table>
          <Pager page={list.page} total={list.total} pageSize={list.pageSize} basePath={`${base}/entries`} params={params} />
        </>
      )}
      <p className="mt-3 text-[12px] text-muted">Entries are never edited - cancelling posts a reversal so your trail stays clean. Download everything from Reports, Day book.</p>
    </>
  );
}
