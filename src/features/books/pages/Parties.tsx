import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, ConfirmButton, Details, Empty, Field, Filters, FormGrid, Money, Pager, SubmitButton, Table, inputCls, q1, selectCls, selSm, td, th } from "../components/kit";
import { partyById } from "../core";
import { listPartyBalances, partyLedger } from "../queries";
import { archivePartyAction, savePartyAction } from "../actions";
import { tdsRates } from "../tax";
import { fmtDate, todayISO } from "../types";
import { GST_STATES } from "@/features/invoicing/gst";
import { pageNo, type Ctx } from "./ctx";

function PartyForm({ p, tds }: { p?: { id: number; kind: string; name: string; gstin: string; pan: string; mobile: string; email: string; state_code: string; tds_section: string | null; notes: string }; tds: { section: string; label: string }[] }) {
  return (
    <ActionForm action={savePartyAction} resetOnSuccess={!p} className="space-y-3">
      {p && <input type="hidden" name="id" value={p.id} />}
      <FormGrid>
        <Field label="Name"><input name="name" required defaultValue={p?.name} maxLength={190} className={inputCls} /></Field>
        <Field label="Is a"><select name="kind" defaultValue={p?.kind ?? "customer"} className={selectCls}><option value="customer">Customer</option><option value="supplier">Supplier</option><option value="both">Both</option><option value="other">Other (staff, partners)</option></select></Field>
        <Field label="GSTIN"><input name="gstin" defaultValue={p?.gstin} maxLength={15} className={`${inputCls} uppercase`} /></Field>
        <Field label="PAN"><input name="pan" defaultValue={p?.pan} maxLength={10} className={`${inputCls} uppercase`} /></Field>
        <Field label="Mobile"><input name="mobile" defaultValue={p?.mobile} className={inputCls} /></Field>
        <Field label="Email"><input type="email" name="email" defaultValue={p?.email} className={inputCls} /></Field>
        <Field label="State"><select name="stateCode" defaultValue={p?.state_code ?? ""} className={selectCls}><option value="">-</option>{GST_STATES.filter((s) => !s.legacy).map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}</select></Field>
        <Field label="Usual TDS section"><select name="tdsSection" defaultValue={p?.tds_section ?? ""} className={selectCls}><option value="">None</option>{tds.map((t) => <option key={t.section} value={t.section}>{t.section} · {t.label}</option>)}</select></Field>
        <Field label="Notes"><input name="notes" defaultValue={p?.notes} maxLength={255} className={inputCls} /></Field>
      </FormGrid>
      <SubmitButton>{p ? "Save changes" : "Add party"}</SubmitButton>
    </ActionForm>
  );
}

export async function Parties(c: Ctx) {
  const { a, base, sp, rest } = c;
  const tds = await tdsRates(todayISO());
  if (rest[1]) {
    const pid = Number(rest[1]);
    const p = await partyById(a.owner, pid);
    if (!p) notFound();
    const led = await partyLedger(a.owner, pid);
    let run = 0;
    return (
      <>
        <p className="mb-3 text-[13px]"><Link href={`${base}/parties`} className="font-semibold text-brand">← All parties</Link></p>
        <h2 className="font-display text-xl font-bold">{p.name}</h2>
        <p className="mb-4 text-[13px] text-muted">{[p.gstin, p.pan, p.mobile, p.email].filter(Boolean).join(" · ") || "No contact details yet"}</p>
        <Details title="Edit details"><PartyForm p={p} tds={tds} /></Details>
        <Table head={<><th className={th}>Date</th><th className={th}>Entry</th><th className={`${th} text-right`}>Debit</th><th className={`${th} text-right`}>Credit</th><th className={`${th} text-right`}>Balance</th></>}>
          {led.length === 0 && <tr><td className={`${td} text-center text-muted`} colSpan={5}>No entries for this party yet.</td></tr>}
          {led.map((l, i) => { run += l.sub === "receivable" ? l.debit - l.credit : l.credit - l.debit; return (
            <tr key={i}><td className={`${td} whitespace-nowrap`}>{fmtDate(l.entry_date)}</td><td className={td}><span className="font-medium">{l.entry_no}</span> <span className="text-muted">{l.memo}</span></td><td className={`${td} text-right`}>{l.debit ? <Money v={l.debit} /> : ""}</td><td className={`${td} text-right`}>{l.credit ? <Money v={l.credit} /> : ""}</td><td className={`${td} text-right font-semibold`}><Money v={run} signed /></td></tr>
          ); })}
        </Table>
        <p className="mt-2 text-[12px] text-muted">{led.length ? (p.kind === "supplier" ? "Positive balance = you owe them." : "Positive balance = they owe you.") : ""}</p>
        {a.perms.delete && <ActionForm action={archivePartyAction} className="mt-4"><input type="hidden" name="id" value={p.id} /><ConfirmButton confirmLabel="Remove this party?">Remove party</ConfirmButton></ActionForm>}
      </>
    );
  }
  const f = { q: q1(sp.q), kind: q1(sp.kind), page: pageNo(sp.page) };
  const list = await listPartyBalances(a.owner, f);
  const adding = !!q1(sp.new);
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><p className="text-[13px] text-muted">Customers and suppliers. Customers from your bills are added automatically.</p><Link href={`${base}/parties?new=customer`} className="inline-flex h-10 items-center rounded-full bg-brand px-5 text-[13px] font-semibold text-white">+ Add a party</Link></div>
      {adding && <div className="mb-5 rounded-2xl border border-line bg-white p-4"><PartyForm tds={tds} /></div>}
      <Filters action={`${base}/parties`} q={f.q}><select name="kind" defaultValue={f.kind} className={selSm}><option value="">Everyone</option><option value="customer">Customers</option><option value="supplier">Suppliers</option></select></Filters>
      {list.rows.length === 0 ? <Empty title="No parties yet" body="Add a customer or supplier - or issue a bill and the customer shows up here." /> : (
        <>
          <Table head={<><th className={th}>Name</th><th className={th}>Type</th><th className={th}>GSTIN</th><th className={`${th} text-right`}>Owes you</th><th className={`${th} text-right`}>You owe</th></>}>
            {list.rows.map((p) => <tr key={p.id}><td className={td}><Link href={`${base}/parties/${p.id}`} className="font-medium hover:text-brand">{p.name}</Link><span className="block text-[12px] text-muted">{p.mobile || p.email}</span></td><td className={`${td} capitalize`}>{p.kind}</td><td className={td}>{p.gstin || "-"}</td><td className={`${td} text-right`}>{p.ar ? <Money v={p.ar} signed /> : "-"}</td><td className={`${td} text-right`}>{p.ap ? <Money v={p.ap} signed /> : "-"}</td></tr>)}
          </Table>
          <Pager page={list.page} total={list.total} pageSize={list.pageSize} basePath={`${base}/parties`} params={{ q: f.q, kind: f.kind }} />
        </>
      )}
    </>
  );
}
