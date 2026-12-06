import { r2 } from "../money";
import type { DocData, InvoiceFull, TaxRateRow, Totals } from "../types";

/** Stored invoice → what the templates draw. Totals come straight from the saved columns, so a printed bill always equals the stored one. */
export function docFromFull(full: InvoiceFull): DocData {
  const i = full.invoice;
  const lines = full.items;
  const map = new Map<number, TaxRateRow>();
  for (const l of lines) {
    const r = map.get(l.gstRate) ?? { rate: l.gstRate, taxable: 0, cgst: 0, sgst: 0, igst: 0, cess: 0 };
    r.taxable = r2(r.taxable + l.taxable); r.cgst = r2(r.cgst + l.cgst); r.sgst = r2(r.sgst + l.sgst); r.igst = r2(r.igst + l.igst); r.cess = r2(r.cess + l.cess);
    map.set(l.gstRate, r);
  }
  const totals: Totals = {
    lines,
    qty: r2(lines.filter((l) => l.kind === "item").reduce((s, l) => s + l.qty, 0)),
    subtotal: i.subtotal, discount: i.discountTotal, charges: i.chargesTotal, taxable: i.taxableTotal,
    cgst: i.cgstTotal, sgst: i.sgstTotal, igst: i.igstTotal, cess: i.cessTotal, tax: r2(i.cgstTotal + i.sgstTotal + i.igstTotal + i.cessTotal),
    roundOff: i.roundOff, grand: i.grandTotal, byRate: [...map.values()].sort((a, b) => a.rate - b.rate),
  };
  return {
    docType: i.docType, status: i.status, invoiceNo: i.invoiceNo ?? "", invoiceDate: i.invoiceDate, dueDate: i.dueDate, seller: full.seller,
    customer: { name: i.customerName, gstin: i.customerGstin, pan: i.customerPan, mobile: i.customerMobile, email: i.customerEmail, stateCode: i.customerStateCode, billing: i.billing, shipping: i.shipping },
    placeOfSupply: i.placeOfSupply, isIntra: i.isIntra, reverseCharge: i.reverseCharge, totals, paymentMethod: i.paymentMethod, paymentStatus: i.paymentStatus, paidAmount: i.paidAmount,
    notes: i.notes, terms: i.terms, refInvoiceNo: full.refInvoiceNo, refReason: i.refReason, isReturned: i.isReturned,
  };
}
