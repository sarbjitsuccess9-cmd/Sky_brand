import Link from "next/link";
import { ActionForm, ConfirmButton, Empty, Field, Filters, FormGrid, LinkTabs, Money, Pager, Panel, SubmitButton, inputCls, q1, selectCls, selSm } from "../components/kit";
import { JournalLines } from "../components/ClientBits";
import { listAccounts } from "../core";
import { bankBalances, journalLines, listJournal } from "../queries";
import { openingBalances } from "../ops";
import { addAccountAction, addBankAction, manualJournalAction, openingBalancesAction, reverseJournalAction } from "../actions";
import { ACCT_TYPES, ACCT_TYPE_LABEL, SUBTYPE_LABEL, fmtDate, todayISO } from "../types";
import { pageNo, type Ctx } from "./ctx";

export async function Banks({ a, base }: Ctx) {
  const banks = await bankBalances(a.owner);
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {banks.map((b) => (
          <div key={b.id} className="rounded-2xl border border-line bg-white p-4">
            <p className="text-[12px] font-medium capitalize text-muted">{b.kind}{b.last4 ? ` ····${b.last4}` : ""} · {b.code}</p>
            <p className="font-display text-[16px] font-bold">{b.name}</p>
            <p className="mt-2 font-display text-[24px] font-bold tabular-nums"><Money v={Number(b.balance)} signed /></p>
            <Link href={`${base}/reports?r=ledger&account=${b.account_id}`} className="mt-1 inline-block text-[12.5px] font-semibold text-brand">See every entry</Link>
          </div>
        ))}
      </div>
      <Panel title="Add a bank, UPI or wallet account" className="mt-5">
        <ActionForm action={addBankAction} resetOnSuccess>
          <FormGrid cols={4}>
            <Field label="Name"><input name="name" required maxLength={120} placeholder="HDFC current account" className={inputCls} /></Field>
            <Field label="Kind"><select name="kind" className={selectCls} defaultValue="bank"><option value="bank">Bank account</option><option value="upi">UPI</option><option value="gateway">Payment gateway</option><option value="wallet">Wallet</option><option value="cash">Cash</option></select></Field>
            <Field label="Last 4 digits (optional)"><input name="last4" maxLength={4} inputMode="numeric" className={inputCls} /></Field>
            <div className="self-end"><SubmitButton>Add account</SubmitButton></div>
          </FormGrid>
        </ActionForm>
      </Panel>
    </>
  );
}

export async function Accounts(c: Ctx) {
  const { a, base, sp } = c;
  const tab = q1(sp.tab) || "chart";
  const accts = await listAccounts(a.owner);
  const tabs = [{ key: "chart", label: "Chart of accounts" }, { key: "opening", label: "Opening balances" }, { key: "journal", label: "Journal" }, { key: "manual", label: "Manual entry" }].map((t) => ({ ...t, href: `${base}/accounts?tab=${t.key}` }));
  return (
    <>
      <LinkTabs items={tabs} active={tab} />
      {tab === "chart" && (
        <>
          {ACCT_TYPES.map((t) => (
            <Panel key={t} title={ACCT_TYPE_LABEL[t]} className="mb-3" bodyClass="p-0">
              <ul className="divide-y divide-line">{accts.filter((x) => x.type === t).map((x) => <li key={x.id} className={`flex items-center justify-between gap-3 px-4 py-2 text-[13px] ${x.is_active ? "" : "opacity-50"}`}><span className="min-w-0 truncate"><span className="mr-2 tabular-nums text-muted">{x.code}</span>{x.name}</span><span className="shrink-0 text-[11.5px] text-muted">{SUBTYPE_LABEL[x.subtype] ?? x.subtype}</span></li>)}</ul>
            </Panel>
          ))}
          <Panel title="Add your own account">
            <ActionForm action={addAccountAction} resetOnSuccess>
              <FormGrid cols={4}>
                <Field label="Code" hint="4 to 6 digits"><input name="code" required inputMode="numeric" maxLength={6} className={inputCls} /></Field>
                <Field label="Name"><input name="name" required maxLength={120} className={inputCls} /></Field>
                <Field label="Type"><select name="type" className={selectCls} defaultValue="expense">{ACCT_TYPES.map((t) => <option key={t} value={t}>{ACCT_TYPE_LABEL[t]}</option>)}</select></Field>
                <Field label="Group"><select name="subtype" className={selectCls} defaultValue="operating"><option value="operating">Operating expense</option><option value="other_income">Other income</option><option value="current_asset">Other current asset</option><option value="current_liability">Other current liability</option><option value="fixed_asset">Fixed asset</option><option value="long_term">Long-term loan</option></select></Field>
              </FormGrid>
              <div className="mt-3"><SubmitButton>Add account</SubmitButton></div>
            </ActionForm>
          </Panel>
        </>
      )}
      {tab === "opening" && <Opening c={c} />}
      {tab === "journal" && <JournalTab c={c} />}
      {tab === "manual" && (
        <Panel title="Manual journal entry">
          <p className="mb-3 text-[13px] text-muted">For adjustments the day book can&apos;t express - depreciation, loan interest, corrections. Debits must equal credits.</p>
          <ActionForm action={manualJournalAction} resetOnSuccess className="space-y-3">
            <FormGrid cols={2}><Field label="Date"><input type="date" name="date" defaultValue={todayISO()} className={inputCls} /></Field><Field label="What is it for?"><input name="memo" required maxLength={250} className={inputCls} /></Field></FormGrid>
            <JournalLines accounts={accts.filter((x) => x.is_active).map((x) => ({ id: x.id, label: `${x.code} · ${x.name}` }))} />
            <SubmitButton>Post entry</SubmitButton>
          </ActionForm>
        </Panel>
      )}
    </>
  );
}

async function Opening({ c }: { c: Ctx }) {
  const accts = (await listAccounts(c.a.owner)).filter((x) => x.is_active && ["asset", "liability", "equity"].includes(x.type) && x.sys_key !== "opening_equity" && x.sys_key !== "retained");
  const op = await openingBalances(c.a.owner);
  return (
    <Panel title="Where you start from">
      <p className="mb-3 text-[13px] text-muted">Enter balances on the date you start using these books - what you hold (cash, bank, stock, dues to you) and what you owe. Anything left over goes to opening-balance equity so the books balance. Saving again replaces the earlier opening entry.</p>
      <ActionForm action={openingBalancesAction} className="space-y-4">
        <Field label="Balances as on" className="max-w-xs"><input type="date" name="date" defaultValue={op.date ?? `${new Date().getFullYear()}-04-01`} className={inputCls} /></Field>
        {(["asset", "liability", "equity"] as const).map((t) => (
          <fieldset key={t} className="min-w-0 rounded-2xl border border-line p-3">
            <legend className="px-1 text-[13px] font-semibold">{ACCT_TYPE_LABEL[t]}</legend>
            <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {accts.filter((x) => x.type === t).map((x) => <label key={x.id} className="flex min-w-0 items-center justify-between gap-2 text-[13px]"><span className="min-w-0 truncate">{x.code} · {x.name}</span><input name={`bal_${x.id}`} inputMode="decimal" defaultValue={op.map.get(x.id) || ""} placeholder="0" className={`${inputCls} !h-9 w-28 shrink-0 text-right`} /></label>)}
            </div>
          </fieldset>
        ))}
        <SubmitButton>Save opening balances</SubmitButton>
      </ActionForm>
    </Panel>
  );
}

async function JournalTab({ c }: { c: Ctx }) {
  const { a, base, sp } = c;
  const f = { q: q1(sp.q), source: q1(sp.source), page: pageNo(sp.page) };
  const list = await listJournal(a.owner, f);
  const lines = await Promise.all(list.rows.map((j) => journalLines(a.owner, j.id)));
  return (
    <>
      <Filters action={`${base}/accounts`} q={f.q}><input type="hidden" name="tab" value="journal" /><select name="source" defaultValue={f.source} className={selSm}><option value="">All sources</option>{["manual", "entry", "bill", "invoice", "payment", "payout", "opening", "closing", "return", "tds", "reversal"].map((s) => <option key={s} value={s}>{s}</option>)}</select></Filters>
      {list.rows.length === 0 ? <Empty title="No journal entries yet" body="Every sale, bill and payment becomes a balanced entry here." /> : (
        <div className="space-y-2">
          {list.rows.map((j, i) => (
            <details key={j.id} className="group rounded-2xl border border-line bg-white">
              <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-[13px] [&::-webkit-details-marker]:hidden">
                <span className="min-w-0"><b className="mr-2">{j.entry_no}</b><span className="text-muted">{fmtDate(j.entry_date)}</span><span className="block truncate text-ink">{j.memo}</span></span>
                <span className="flex items-center gap-2"><span className="rounded-full bg-mist px-2 py-0.5 text-[11px] text-muted">{j.source}</span>{j.reversed_by ? <span className="text-[11px] text-sale">reversed</span> : null}<Money v={j.total} className="font-semibold" /></span>
              </summary>
              <div className="border-t border-line px-4 py-2">
                <table className="w-full text-[12.5px]"><tbody>{lines[i].map((l, k) => <tr key={k}><td className="py-1">{l.code} · {l.name}{l.party ? <span className="text-muted"> ({l.party})</span> : null}</td><td className="w-24 text-right tabular-nums">{l.debit ? l.debit.toFixed(2) : ""}</td><td className="w-24 text-right tabular-nums">{l.credit ? l.credit.toFixed(2) : ""}</td></tr>)}</tbody></table>
                {!j.reversed_by && !j.reverses_id && !j.is_closing && !["opening", "closing"].includes(j.source) && a.perms.delete && (
                  <ActionForm action={reverseJournalAction} className="mt-1"><input type="hidden" name="id" value={j.id} /><ConfirmButton confirmLabel="Reverse this entry?">Reverse</ConfirmButton></ActionForm>
                )}
              </div>
            </details>
          ))}
        </div>
      )}
      <Pager page={list.page} total={list.total} pageSize={list.pageSize} basePath={`${base}/accounts`} params={{ tab: "journal", q: f.q, source: f.source }} />
    </>
  );
}
