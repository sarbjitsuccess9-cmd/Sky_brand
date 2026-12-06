import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Plus } from "lucide-react";
import { Badge } from "@/components/ui/Bits";
import { PageHeader } from "@/features/engine/shared/ui";
import type { InvoicingAccess } from "../owner";
import { getCustomerActivity, getCustomerFull } from "../queries";
import { listOrdersForBilling } from "../orders";
import { CustomerForm } from "../components/CustomerForm";
import { fmtDate, formatMoney } from "../money";
import { DOC_TYPES, invoicingBase } from "../types";
import { statusLabel } from "@/features/orders/status";
import { InvoicingTabs } from "./Tabs";

const tone = { paid: "ok", partial: "gold", pending: "sale" } as const;

/** One customer: every field editable, plus bills, payments, orders and the balance they owe. */
export async function CustomerDetailPage({ access, id }: { access: InvoicingAccess; id: number }) {
  const { owner } = access;
  const base = invoicingBase(owner);
  const c = await getCustomerFull(owner, id);
  if (!c) notFound();
  const [act, orders] = await Promise.all([getCustomerActivity(owner, c), listOrdersForBilling(owner, { q: c.mobile || c.email || c.name, billed: "all", pageSize: 20 })]);
  const over = c.creditLimit != null && act.outstanding > c.creditLimit;
  return (
    <>
      <PageHeader
        eyebrow="Sell · Customer"
        title={c.name}
        description={[c.businessName, c.mobile, c.email].filter(Boolean).join(" · ") || "Add their details below."}
        actions={
          <>
            <Link href={`${base}/customers`} className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line px-3.5 text-[13px] font-semibold hover:bg-mist"><ArrowLeft className="size-4" /> Customers</Link>
            <Link href={`${base}/new?customer=${c.id}`} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-brand px-4 text-[13px] font-semibold text-white shadow-glow"><Plus className="size-4" /> New bill</Link>
          </>
        }
      />
      <InvoicingTabs base={base} active="customers" admin={owner.role === "admin"} />
      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { l: "Billed", v: `₹${formatMoney(act.billed)}`, c: "" },
          { l: "Received", v: `₹${formatMoney(act.paid)}`, c: "text-ok" },
          { l: "Outstanding", v: `₹${formatMoney(act.outstanding)}`, c: act.outstanding > 0 ? "text-sale" : "" },
          { l: "Credit limit", v: c.creditLimit != null ? `₹${formatMoney(c.creditLimit)}` : "None", c: over ? "text-sale" : "" },
        ].map((k) => (
          <div key={k.l} className="rounded-2xl border border-line bg-white p-4"><p className="text-[11px] font-semibold uppercase tracking-wider text-faint">{k.l}</p><p className={`mt-1 font-display text-xl font-bold tabular-nums ${k.c}`}>{k.v}</p></div>
        ))}
      </div>
      {over ? <p className="mb-4 rounded-xl bg-sale/10 px-4 py-3 text-[13.5px] text-sale">This customer owes more than their credit limit.</p> : null}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,460px)]">
        <section className="rounded-2xl border border-line bg-white p-4 sm:p-5"><h2 className="mb-4 font-display text-[16px] font-bold">Details</h2><CustomerForm initial={c} isAdmin={owner.role === "admin"} /></section>
        <div className="space-y-4">
          <section className="rounded-2xl border border-line bg-white p-4">
            <h2 className="mb-3 font-display text-[16px] font-bold">Bills ({act.bills.total})</h2>
            {act.bills.rows.length === 0 ? <p className="text-[13.5px] text-muted">No bills yet.</p> : (
              <ul className="divide-y divide-line">
                {act.bills.rows.map((b) => (
                  <li key={b.id}><Link href={`${base}/${b.id}`} className="flex items-center justify-between gap-3 py-2.5 text-[13.5px] hover:text-brand">
                    <span className="min-w-0"><b className="block truncate font-mono text-[12.5px]">{b.invoiceNo ?? "Draft"}</b><span className="text-[12px] text-muted">{DOC_TYPES[b.docType].label} · {fmtDate(b.invoiceDate)}</span></span>
                    <span className="flex items-center gap-2"><b className="tabular-nums">₹{formatMoney(b.grandTotal)}</b>{b.status === "issued" ? <Badge tone={tone[b.paymentStatus]}>{b.paymentStatus === "partial" ? "part" : b.paymentStatus}</Badge> : <Badge tone="muted">{b.status}</Badge>}</span></Link></li>
                ))}
              </ul>
            )}
          </section>
          <section className="rounded-2xl border border-line bg-white p-4">
            <h2 className="mb-3 font-display text-[16px] font-bold">Payments</h2>
            {act.payments.length === 0 ? <p className="text-[13.5px] text-muted">No payments recorded.</p> : (
              <ul className="divide-y divide-line">{act.payments.map((p) => <li key={p.id} className="flex items-center justify-between py-2 text-[13.5px]"><span><b>₹{formatMoney(p.amount)}</b> <span className="text-muted">· {p.method} · {fmtDate(p.paidOn)}</span></span><Link className="font-mono text-[12px] text-brand" href={`${base}/${p.invoiceId}`}>{p.invoiceNo}</Link></li>)}</ul>
            )}
          </section>
          <section className="rounded-2xl border border-line bg-white p-4">
            <h2 className="mb-3 font-display text-[16px] font-bold">Orders</h2>
            {orders.rows.length === 0 ? <p className="text-[13.5px] text-muted">No orders found for this customer.</p> : (
              <ul className="divide-y divide-line">{orders.rows.map((o) => <li key={o.id} className="flex items-center justify-between gap-3 py-2 text-[13.5px]"><span className="min-w-0"><b className="font-mono text-[12.5px]">{o.code}</b><span className="block truncate text-[12px] text-muted">{o.firstItem} · {statusLabel(o.status)} · {fmtDate(o.date)}</span></span><span className="text-right"><b className="tabular-nums">₹{formatMoney(o.total)}</b>{o.billed ? <Link href={`${base}/${o.billed.invoiceId}`} className="block text-[11.5px] font-semibold text-brand">Billed</Link> : o.status !== 5 ? <Link href={`${base}/new?orders=${o.id}`} className="block text-[11.5px] font-semibold text-brand">Bill it</Link> : null}</span></li>)}</ul>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
