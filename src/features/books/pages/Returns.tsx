import Link from "next/link";
import { ActionForm, Badge, ConfirmButton, Empty, Field, Filters, FormGrid, Money, Panel, StatCard, StatusBadge, SubmitButton, Table, inputCls, q1, selectCls, selSm, td, th, areaCls } from "../components/kit";
import { AmountGst } from "../components/ClientBits";
import { listBanks, listParties } from "../core";
import { returnsLedger } from "../queries";
import { recordMarketplaceReturnAction, recordReturnAction, settleReturnAction, voidReturnAction } from "../actions";
import { RETURN_KINDS, fmtDate, returnKindLabel, todayISO } from "../types";
import type { Ctx } from "./ctx";

const ORIGIN: Record<string, string> = { books: "Books", invoice: "Credit note", marketplace: "Shop return", payment: "Payment", adrefund: "Ad refund" };

export async function Returns({ a, base, sp }: Ctx) {
  const f = { q: q1(sp.q), from: q1(sp.from), to: q1(sp.to) };
  const [rows, banks, parties] = await Promise.all([returnsLedger(a.owner, f), listBanks(a.owner), listParties(a.owner)]);
  const open = rows.filter((r) => r.origin === "books" && r.status === "recorded");
  const total = rows.filter((r) => r.status !== "void").reduce((s, r) => s + r.total, 0);
  const bankOpts = banks.filter((b) => b.is_active).map((b) => <option key={b.id} value={b.id}>{b.name}</option>);
  return (
    <>
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <StatCard label="Returns & credit notes" value={rows.length} hint="all sources" />
        <StatCard label="Value" value={<Money v={total} dp={0} />} tone="warn" />
        <StatCard label="Waiting to be refunded / adjusted" value={open.length} tone="sale" />
      </div>
      <Panel title="Record a return, credit note or refund" className="mb-5">
        <ActionForm action={recordReturnAction} resetOnSuccess>
          <FormGrid>
            <Field label="Type"><select name="kind" className={selectCls} defaultValue="sale_return">{RETURN_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</select></Field>
            <Field label="Date"><input type="date" name="date" defaultValue={todayISO()} className={inputCls} /></Field>
            <Field label="Customer / supplier"><select name="partyId" className={selectCls} defaultValue=""><option value="">Other</option>{parties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
            <Field label="Name (if not in the list)"><input name="partyName" maxLength={190} className={inputCls} /></Field>
            <Field label="Against bill / reference"><input name="refText" maxLength={80} className={inputCls} /></Field>
            <Field label="Refund paid / received through" hint="Leave blank to settle later"><select name="bankId" className={selectCls} defaultValue=""><option value="">Settle later</option>{bankOpts}</select></Field>
            <AmountGst label="Value of the return" />
            <Field label="Reason" className="sm:col-span-2"><textarea name="reason" maxLength={255} rows={2} className={areaCls} /></Field>
          </FormGrid>
          <div className="mt-3"><SubmitButton>Record return</SubmitButton></div>
        </ActionForm>
      </Panel>
      <Filters action={`${base}/returns`} q={f.q}><input type="date" name="from" defaultValue={f.from} aria-label="From" className={selSm} /><input type="date" name="to" defaultValue={f.to} aria-label="To" className={selSm} /></Filters>
      {rows.length === 0 ? <Empty title="No returns yet" body="Credit notes from your bills and shop returns will list here too." /> : (
        <Table head={<><th className={th}>Date</th><th className={th}>Source</th><th className={th}>Who / against</th><th className={`${th} text-right`}>GST</th><th className={`${th} text-right`}>Total</th><th className={th}>Status</th><th className={th}></th></>}>
          {rows.map((r) => (
            <tr key={r.key}>
              <td className={`${td} whitespace-nowrap`}>{fmtDate(r.date)}</td>
              <td className={td}><Badge tone={r.origin === "books" ? "brand" : "muted"}>{ORIGIN[r.origin]}</Badge><span className="mt-0.5 block text-[12px] text-muted">{returnKindLabel(r.kind).split(" (")[0]}</span></td>
              <td className={`${td} max-w-[260px]`}><span className="block truncate font-medium">{r.party || "-"}</span><span className="block truncate text-[12px] text-muted">{r.ref}{r.reason ? ` · ${r.reason}` : ""}</span></td>
              <td className={`${td} text-right`}>{r.gst ? <Money v={r.gst} /> : "-"}</td>
              <td className={`${td} text-right font-semibold`}><Money v={r.total} /></td>
              <td className={td}><StatusBadge s={r.status} /></td>
              <td className={td}>
                {r.origin === "marketplace" && !r.recorded && <ActionForm action={recordMarketplaceReturnAction}><input type="hidden" name="id" value={r.id} /><SubmitButton size="xs" variant="outline">Add to books</SubmitButton></ActionForm>}
                {r.link && <Link href={r.link} className="text-[12.5px] font-semibold text-brand">Open</Link>}
                {r.origin === "books" && r.status === "recorded" && (
                  <details className="relative inline-block">
                    <summary className="cursor-pointer list-none rounded-full bg-ok/10 px-3 py-1 text-[12px] font-semibold text-ok [&::-webkit-details-marker]:hidden">Settle</summary>
                    <ActionForm action={settleReturnAction} className="absolute right-0 z-20 mt-1 w-64 space-y-2 rounded-xl border border-line bg-white p-3 shadow-card">
                      <input type="hidden" name="id" value={r.id} /><input type="date" name="date" defaultValue={todayISO()} className={inputCls} />
                      <select name="mode" className={selectCls}><option value="refunded">Money refunded</option><option value="adjusted">Adjusted against dues</option></select>
                      <select name="bankId" className={selectCls}>{bankOpts}</select>
                      <SubmitButton size="sm">Save</SubmitButton>
                    </ActionForm>
                  </details>
                )}
                {r.origin === "books" && r.status !== "void" && a.perms.delete && <ActionForm action={voidReturnAction}><input type="hidden" name="id" value={r.id} /><ConfirmButton confirmLabel="Cancel?">Cancel</ConfirmButton></ActionForm>}
              </td>
            </tr>
          ))}
        </Table>
      )}
    </>
  );
}
