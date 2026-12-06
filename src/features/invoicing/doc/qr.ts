// UPI payment QR, generated locally with the `qrcode` package — no third-party QR service.
import type { SellerSnapshot } from "../types";

/** upi://pay deep link (the format every UPI app understands). */
export function upiUri(seller: Pick<SellerSnapshot, "upiId" | "businessName">, amount: number, note: string): string {
  const p = new URLSearchParams({ pa: seller.upiId, pn: seller.businessName.slice(0, 40) || "Business", cu: "INR" });
  if (amount > 0) p.set("am", amount.toFixed(2));
  if (note) p.set("tn", note.slice(0, 40));
  return `upi://pay?${p.toString().replace(/\+/g, "%20")}`;
}

/** PNG data URL of any text. Works in the browser and on the server. */
export async function qrDataUrl(text: string, size = 220): Promise<string> {
  const QR = await import("qrcode");
  return QR.toDataURL(text, { margin: 1, width: size, errorCorrectionLevel: "M" });
}

/** Convenience: the QR for paying `balance` against a bill, or "" when the seller has no UPI id / nothing is due. */
export async function paymentQr(seller: Pick<SellerSnapshot, "upiId" | "businessName">, balance: number, invoiceNo: string): Promise<string> {
  if (!seller.upiId || balance <= 0) return "";
  return qrDataUrl(upiUri(seller, balance, invoiceNo));
}
