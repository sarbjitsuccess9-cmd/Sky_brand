import { addDaysISO, todayISO } from "../money";
import { emptyCustomer, emptyLine, type EditorState } from "../components/editorState";
import { DOC_TYPES, type DocType, type InvoiceFull, type OwnerProfile } from "../types";

/** A blank bill with the owner's defaults (terms, notes, due days). */
export function blankState(profile: OwnerProfile, docType: DocType = "tax_invoice"): EditorState {
  const gst = DOC_TYPES[docType].gst && profile.gstRegistered;
  const today = todayISO();
  return {
    docType, invoiceDate: today, dueDate: DOC_TYPES[docType].isNote ? "" : addDaysISO(today, profile.defaultDueDays), customer: emptyCustomer(), sameShip: true, placeOfSupply: "",
    reverseCharge: false, lines: [emptyLine("item", "", gst ? 18 : 0)], showCess: false, paymentMethod: "", paymentStatus: "pending", paidAmount: 0, paymentRef: "",
    notes: profile.defaultNotes, terms: profile.defaultTerms, template: "", refInvoiceId: null, refReason: "",
  };
}

/** A saved bill (draft or issued) → editor state. */
export function stateFromFull(full: InvoiceFull): EditorState {
  const i = full.invoice;
  const k = () => Math.random().toString(36).slice(2, 9);
  return {
    docType: i.docType, invoiceDate: i.invoiceDate, dueDate: i.dueDate ?? "",
    customer: { id: i.customerId, name: i.customerName, gstin: i.customerGstin, pan: i.customerPan, mobile: i.customerMobile, email: i.customerEmail, stateCode: i.customerStateCode, billing: i.billing, shipping: i.shipping },
    sameShip: !i.shipping || i.shipping === i.billing, placeOfSupply: i.placeOfSupply, reverseCharge: i.reverseCharge,
    lines: full.items.length ? full.items.map((l) => ({ key: k(), kind: l.kind, name: l.name, description: l.description, hsn: l.hsn, qty: l.qty, unit: l.unit, rate: l.rate, discType: l.discType, discValue: l.discValue, gstRate: l.gstRate, cessRate: l.cessRate, productId: l.productId, catalogId: l.catalogId })) : [emptyLine()],
    showCess: full.items.some((l) => l.cessRate > 0), paymentMethod: (i.paymentMethod as EditorState["paymentMethod"]) || "",
    paymentStatus: i.paymentStatus, paidAmount: i.paymentStatus === "partial" ? i.paidAmount : 0, paymentRef: "", notes: i.notes, terms: i.terms, template: i.template, refInvoiceId: i.refInvoiceId, refReason: i.refReason,
  };
}
