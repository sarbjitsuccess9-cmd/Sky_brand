"use server";

import { env } from "@/lib/env";
import { sendEmail } from "@/features/email/emailjs";
import { resolveOwner, type InvoicingAccess } from "./owner";
import * as svc from "./service";
import * as q from "./queries";
import { fmtDate, formatMoney } from "./money";
import { buildBillFromOrders, listOrdersForBilling } from "./orders";
import type { CatalogRow, CustomerRow, OrderBillRow, OrderFilters, ProductSuggestion } from "./types";

// Server actions of the bill generator. The owner always comes from the session (resolveOwner) — never from the browser.
// Each returns { ok: true, … } or { ok: false, error, path? } — no throwing across the wire.

type Fail = svc.Fail;
async function withOwner<T>(fn: (a: InvoicingAccess) => Promise<T>): Promise<T | Fail> {
  let a: InvoicingAccess;
  try {
    a = await resolveOwner();
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Please sign in again." };
  }
  try {
    return await fn(a);
  } catch (e) {
    console.error("[invoicing:action]", e);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}

export async function saveInvoiceAction(raw: unknown, opts: { id?: number; issue?: boolean; reason?: string; orderIds?: number[]; confirmRebill?: boolean }) {
  return withOwner((a) => svc.saveInvoice(a, raw, { id: opts.id, issue: opts.issue, reason: opts.reason, orderIds: opts.orderIds, confirmRebill: opts.confirmRebill }));
}
/** Lenient auto-save of a draft (every few seconds while typing). */
export async function autosaveDraftAction(raw: unknown, id?: number, orderIds?: number[]) {
  return withOwner((a) => svc.saveInvoice(a, raw, { id, draft: true, orderIds }));
}

// ---- "Create from orders"
/** Orders of this owner for the picker (search / status / dates / billed filter). */
export async function listOrdersAction(f: OrderFilters): Promise<{ rows: OrderBillRow[]; total: number } | { error: string }> {
  const r = await withOwner((a) => listOrdersForBilling(a.owner, { ...f, q: f.q?.slice(0, 80), pageSize: Math.min(500, f.pageSize ?? 20) }));
  return "rows" in r ? { rows: r.rows, total: r.total } : { error: r.error };
}
/** One order → one bill (used by the bulk runner so each row reports its own result). */
export async function billOrderAction(orderId: number, opts: { issue: boolean; inclusive: boolean; confirmRebill?: boolean }) {
  return withOwner(async (a) => {
    const b = await buildBillFromOrders(a.owner, [orderId], { inclusive: opts.inclusive });
    if ("error" in b) return { ok: false as const, error: b.error };
    return svc.saveInvoice(a, b.input, { issue: opts.issue, draft: !opts.issue, orderIds: [orderId], confirmRebill: opts.confirmRebill });
  });
}

export async function searchProductsAction(term: string): Promise<ProductSuggestion[]> {
  const r = await withOwner((a) => q.searchProducts(a.owner, term.slice(0, 80)));
  return Array.isArray(r) ? r : [];
}
export async function searchCustomersAction(term: string): Promise<CustomerRow[]> {
  const r = await withOwner((a) => q.searchCustomers(a.owner, term.slice(0, 80)));
  return Array.isArray(r) ? r : [];
}

export async function addPaymentAction(raw: unknown) {
  return withOwner((a) => svc.addPayment(a, raw));
}
export async function removePaymentAction(paymentId: number) {
  return withOwner((a) => svc.removePayment(a, paymentId));
}
export async function trashInvoiceAction(id: number) {
  return withOwner((a) => svc.setTrashed(a, id, true));
}
export async function restoreInvoiceAction(id: number) {
  return withOwner((a) => svc.setTrashed(a, id, false));
}
export async function cancelInvoiceAction(id: number, reason: string) {
  return withOwner((a) => svc.cancelInvoice(a, id, reason));
}
export async function returnedInvoiceAction(id: number, returned: boolean) {
  return withOwner((a) => svc.setReturned(a, id, returned));
}
export async function duplicateInvoiceAction(id: number) {
  return withOwner((a) => svc.duplicateInvoice(a, id));
}
export async function creditNoteAction(id: number) {
  return withOwner((a) => svc.createCreditNote(a, id));
}

export async function shareInvoiceAction(id: number, rotate = false) {
  return withOwner((a) => svc.ensureShareToken(a, id, rotate));
}
export async function revokeShareAction(id: number) {
  return withOwner((a) => svc.revokeShare(a, id));
}
/** Email the bill's public link. Without EmailJS keys, development prints it to the server console. */
export async function emailInvoiceAction(id: number, to: string, message: string) {
  return withOwner(async (a) => {
    const full = await q.getInvoice(a.owner, id);
    if (!full || full.invoice.status === "draft") return { ok: false as const, error: "Issue the bill before emailing it." };
    const tok = await svc.ensureShareToken(a, id);
    if (!tok.ok) return tok;
    const link = `${env.appUrl}/i/${tok.token}`;
    const i = full.invoice;
    const subject = `${full.seller.businessName || "Your bill"}: ${i.invoiceNo ?? "Bill"} for ₹${formatMoney(i.grandTotal)}`;
    const body = `${message.trim() ? `${message.trim()}\n\n` : ""}${i.invoiceNo} dated ${fmtDate(i.invoiceDate)} · Total ₹${formatMoney(i.grandTotal)}\nView or download your bill: ${link}`;
    const r = await sendEmail({ to, subject, templateParams: { message: body, name: i.customerName, link } });
    return { ok: true as const, sent: r.sent, devNote: r.devNote ?? null };
  });
}

export async function saveProfileAction(raw: unknown) {
  return withOwner((a) => svc.saveProfile(a, raw));
}
export async function saveDesignAction(raw: unknown) {
  return withOwner((a) => svc.saveDesign(a, raw));
}
export async function saveProductAction(raw: unknown) {
  return withOwner((a) => svc.saveProductRow(a, raw));
}
export async function deleteProductAction(id: number) {
  return withOwner((a) => svc.deleteProductRow(a, id));
}
export async function saveCustomerAction(raw: Record<string, unknown>) {
  return withOwner((a) => svc.saveCustomerRow(a, raw));
}
export async function deleteCustomerAction(id: number) {
  return withOwner((a) => svc.deleteCustomerRow(a, id));
}
export async function adoptCatalogItemAction(catalogId: number, rate: number) {
  return withOwner((a) => svc.useCatalogItem(a, catalogId, rate));
}
export async function listCatalogAction(o: { q?: string; category?: string; page?: number }): Promise<{ rows: CatalogRow[]; total: number }> {
  const r = await withOwner(() => q.listCatalog({ q: o.q?.slice(0, 80), category: o.category, page: o.page, pageSize: 30 }));
  return "rows" in r ? { rows: r.rows, total: r.total } : { rows: [], total: 0 };
}
export async function saveCatalogAction(raw: unknown) {
  return withOwner((a) => svc.saveCatalogRow(a, raw));
}
export async function deleteCatalogAction(id: number) {
  return withOwner((a) => svc.deleteCatalogRow(a, id));
}
export async function saveBrandingAction(logo: string, signature: string) {
  return withOwner((a) => svc.saveBranding(a, logo, signature));
}

export async function saveCustomerFullAction(raw: unknown) {
  return withOwner((a) => svc.saveCustomerFull(a, raw));
}
export async function mergeCustomersAction(keepId: number, ids: number[]) {
  return withOwner((a) => svc.mergeCustomers(a, keepId, ids));
}
export async function importCustomersAction(rows: Record<string, string>[]) {
  return withOwner((a) => svc.importCustomers(a, rows));
}
export async function promoteCustomersAction() {
  return withOwner((a) => svc.promoteCustomers(a));
}
