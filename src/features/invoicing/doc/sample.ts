import { calcTotals, todayISO, addDaysISO } from "../money";
import type { DocData, LineInput, SellerSnapshot } from "../types";

const L = (name: string, hsn: string, qty: number, unit: string, rate: number, gst: number, disc = 0): LineInput => ({
  kind: "item", name, hsn, qty, unit, rate, discType: "pct", discValue: disc, gstRate: gst, cessRate: 0, description: "",
});

/** A believable sample bill for design previews and the locked (upgrade) screen. */
export function sampleDoc(seller: SellerSnapshot, opts: { interState?: boolean } = {}): DocData {
  const lines = [L("Premium cotton shirt", "6205", 4, "pcs", 1250, 5, 5), L("Website maintenance (monthly)", "998316", 1, "month", 7500, 18), L("Packing charges", "", 1, "svc", 150, 18)];
  const posState = opts.interState ? "27" : seller.stateCode || "07";
  const intra = !opts.interState;
  const totals = calcTotals(lines, { intra, gst: true, roundOff: true });
  const d = todayISO();
  return {
    docType: "tax_invoice", status: "issued", invoiceNo: "TX/2026-27/001", invoiceDate: d, dueDate: addDaysISO(d, 15),
    seller: { ...seller, businessName: seller.businessName || "Your Business Name", address: seller.address || "12, Market Road, Your City 110001", phone: seller.phone || "98765 43210", gstin: seller.gstin || "07AAAAA0000A1Z5" },
    customer: { name: "Aarav Enterprises", gstin: "", pan: "", mobile: "99887 76655", email: "accounts@aarav.example", stateCode: posState, billing: "Plot 21, Industrial Area, Phase 2", shipping: "" },
    placeOfSupply: posState, isIntra: intra, reverseCharge: false, totals, paymentMethod: "upi", paymentStatus: "partial", paidAmount: 5000,
    notes: "Thank you for choosing us.", terms: seller.bankAccount ? "Payment due within 15 days. Goods once sold will not be taken back." : "Payment due within 15 days.", refInvoiceNo: null,
  };
}
