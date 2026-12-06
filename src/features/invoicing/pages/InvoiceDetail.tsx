import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, History } from "lucide-react";
import { Badge } from "@/components/ui/Bits";
import { PageHeader } from "@/features/engine/shared/ui";
import type { InvoicingAccess } from "../owner";
import { getInvoice, getShareToken, listAudit } from "../queries";
import { docPropsFor } from "../render";
import { InvoiceDoc } from "../doc/InvoiceDoc";
import { Fit } from "../components/Fit";
import { InvoiceActions } from "../components/InvoiceActions";
import { fmtDate, formatMoney, r2 } from "../money";
import { DOC_TYPES, invoicingBase } from "../types";
import { InvoicingTabs } from "./Tabs";

const tone = { paid: "ok", partial: "gold", pending: "sale" } as const;

/** One bill: preview, actions (edit / PDF / share / credit note), payments and audit trail. */
export async function InvoiceDetailPage({ access, id }: { access: InvoicingAccess; id: number }) {
  const { owner } = access;
  const base = invoicingBase(owner);
  const full = await getInvoice(owner, id);
  if (!full) notFound();
  const [props, audit, share] = await Promise.all([docPropsFor(owner, full), listAudit(owner, id, 12), getShareToken(owner, id)]);
  const i = full.invoice;
  const balance = r2(Math.max(0, i.grandTotal - i.paidAmount));
  const T = DOC_TYPES[i.docType];
  return (
    <>
      <PageHeader
        eyebrow={`Sell · ${T.label}`}
        title={i.invoiceNo ?? "Draft bill"}
        description={`${i.customerName || "Walk-in customer"} · ${fmtDate(i.invoiceDate)} · ₹${formatMoney(i.grandTotal)}`}
        actions={<Link href={base} className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line px-3.5 text-[13px] font-semibold hover:bg-mist"><ArrowLeft className="size-4" /> All bills</Link>}
      />
      <InvoicingTabs base={base} active="bills" admin={owner.role === "admin"} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Badge tone={i.status === "issued" ? "brand" : "muted"}>{i.status}</Badge>
        {i.status === "issued" ? <Badge tone={tone[i.paymentStatus]}>{i.paymentStatus === "partial" ? "part paid" : i.paymentStatus}</Badge> : null}
        {i.isReturned ? <Badge tone="sale">returned</Badge> : null}
        {i.isDeleted ? <Badge tone="muted">in trash</Badge> : null}
        {full.refInvoiceNo && i.refInvoiceId ? <Link href={`${base}/${i.refInvoiceId}`} className="text-[13px] font-semibold text-brand">Against {full.refInvoiceNo}</Link> : null}
      </div>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,520px)]">
        <div className="min-w-0 space-y-4 xl:order-1">
          <InvoiceActions
            base={base} id={id} status={i.status} invoiceNo={i.invoiceNo} docLabel={T.label} canCredit={T.gst && !T.isNote} isDeleted={i.isDeleted} isReturned={i.isReturned}
            customer={{ name: i.customerName, mobile: i.customerMobile, email: i.customerEmail }} sellerName={full.seller.businessName} grand={i.grandTotal} balance={balance}
            payments={full.payments} hasShare={Boolean(share)} views={share?.views ?? 0}
          />
          <section className="rounded-2xl border border-line bg-white p-4 sm:p-5">
            <h3 className="mb-3 flex items-center gap-2 font-display text-[16px] font-bold"><History className="size-4 text-brand" /> Activity</h3>
            {audit.length === 0 ? <p className="text-[13.5px] text-muted">Nothing yet.</p> : (
              <ol className="space-y-2.5">
                {audit.map((a) => (
                  <li key={a.id} className="flex items-start gap-3 text-[13.5px]"><span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-brand" /><span className="min-w-0"><span className="block">{a.summary}</span><span className="text-[12px] text-faint">{a.createdAt.slice(0, 16).replace("T", " ")}</span></span></li>
                ))}
              </ol>
            )}
          </section>
        </div>
        <div className="overflow-hidden rounded-xl border border-line bg-[#eef1f6] p-2 xl:sticky xl:top-20 xl:order-2">
          <Fit><InvoiceDoc {...props} /></Fit>
        </div>
      </div>
    </>
  );
}
