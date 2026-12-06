// Pure editor state (shared by the server pages and the client editor — must not be a "use client" module).
import type { DocType, InvoiceInput, LineInput, PaymentMethod, PaymentStatus } from "../types";

export type EditorState = {
  docType: DocType;
  invoiceDate: string;
  dueDate: string;
  customer: InvoiceInput["customer"];
  sameShip: boolean;
  placeOfSupply: string;
  reverseCharge: boolean;
  lines: (LineInput & { key: string })[];
  showCess: boolean;
  paymentMethod: PaymentMethod | "";
  paymentStatus: PaymentStatus;
  paidAmount: number;
  paymentRef: string;
  notes: string;
  terms: string;
  template: string;
  refInvoiceId: number | null;
  refReason: string;
};

const uid = () => Math.random().toString(36).slice(2, 9);
export const emptyLine = (kind: "item" | "charge" = "item", name = "", gstRate = 18): EditorState["lines"][number] => ({
  key: uid(), kind, name, description: "", hsn: "", qty: 1, unit: kind === "charge" ? "svc" : "pcs", rate: 0, discType: "pct", discValue: 0, gstRate, cessRate: 0, productId: null, catalogId: null,
});
export const emptyCustomer = (): EditorState["customer"] => ({ id: null, name: "", gstin: "", pan: "", mobile: "", email: "", stateCode: "", billing: "", shipping: "" });

