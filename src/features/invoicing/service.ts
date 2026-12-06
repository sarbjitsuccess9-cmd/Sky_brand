import "server-only";
import { randomBytes } from "node:crypto";
import type { PoolConnection } from "mysql2/promise";
import { exec, one, query, transaction } from "@/lib/db";
import { isIntraState, stateCodeFromName, stateFromAddress, validateGstin, validatePan } from "./gst";
import { calcTotals, financialYear, formatInvoiceNo, num, paymentStatusFor, r2, todayISO } from "./money";
import { catalogSchema, customerFullSchema, designSchema, firstIssue, invoiceInputSchema, paymentSchema, productSchema, profileSchema } from "./schema";
import { getInvoice, getProfile, sellerSnapshot } from "./queries";
import { orderCustomers, ownedOrders } from "./orders";
import { isHex } from "./templates";
import { DOC_TYPES, type CustomerInput, type DocType, type InvoiceInput, type LineInput, type Owner } from "./types";
import type { InvoicingAccess } from "./owner";

// Writes of the invoicing module. Every function takes the InvoicingAccess (owner + actor) and filters by owner.
// Docs: docs/modules/invoicing.md → "Service layer".

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
export type Fail = { ok: false; error: string; path?: string };
export type SaveOk = { ok: true; id: number; invoiceNo: string | null; status: "draft" | "issued" | "cancelled" };
export type Done<T = object> = ({ ok: true } & T) | Fail;
const fail = (error: string, path?: string): Fail => ({ ok: false, error, path });
class Abort extends Error {
  constructor(public msg: string, public path?: string) {
    super(msg);
  }
}
const OWN = "owner_role = ? AND owner_id = ?";

async function audit(conn: PoolConnection | undefined, a: InvoicingAccess, invoiceId: number | null, action: string, summary: string, detail?: unknown) {
  await exec(
    "INSERT INTO inv_audit (owner_role, owner_id, invoice_id, action, actor_role, actor_id, summary, detail) VALUES (?,?,?,?,?,?,?,?)",
    [a.owner.role, a.owner.id, invoiceId, action, a.actor.role, a.actor.id, summary.slice(0, 255), detail ? JSON.stringify(detail) : null],
    conn,
  );
}

/** Lenient version of the input for auto-saved drafts — keeps whatever the person has typed so far. */
export function looseInput(raw: unknown): InvoiceInput {
  const r = (raw ?? {}) as R;
  const s = (v: unknown, max = 500) => String(v ?? "").slice(0, max);
  const c = (r.customer ?? {}) as R;
  const docType = (r.docType in DOC_TYPES ? r.docType : "tax_invoice") as DocType;
  const lines: LineInput[] = (Array.isArray(r.lines) ? r.lines : []).slice(0, 500).map((l: R) => ({
    kind: l.kind === "charge" ? "charge" : "item", name: s(l.name, 255), description: s(l.description, 255), hsn: s(l.hsn, 10).replace(/\D/g, ""), qty: Math.max(0, num(l.qty, 1)),
    unit: s(l.unit || "pcs", 12), rate: Math.max(0, num(l.rate)), discType: l.discType === "amt" ? "amt" : "pct", discValue: Math.max(0, num(l.discValue)),
    gstRate: Math.min(100, Math.max(0, num(l.gstRate))), cessRate: Math.min(100, Math.max(0, num(l.cessRate))), productId: l.productId ? Number(l.productId) : null, catalogId: l.catalogId ? Number(l.catalogId) : null,
  }));
  const date = (v: unknown, d: string | null) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? String(v) : d);
  return {
    docType, invoiceDate: date(r.invoiceDate, todayISO())!, dueDate: date(r.dueDate, null),
    customer: { id: c.id ? Number(c.id) : null, name: s(c.name, 190), gstin: s(c.gstin, 15).toUpperCase(), pan: s(c.pan, 10).toUpperCase(), mobile: s(c.mobile, 20), email: s(c.email, 150), stateCode: s(c.stateCode, 2), billing: s(c.billing), shipping: s(c.shipping) },
    placeOfSupply: s(r.placeOfSupply, 2), reverseCharge: !!r.reverseCharge, lines,
    paymentMethod: ["upi", "card", "cash", "bank", "cheque", "credit", "later"].includes(r.paymentMethod) ? r.paymentMethod : "",
    paymentStatus: ["pending", "partial", "paid"].includes(r.paymentStatus) ? r.paymentStatus : "pending", paidAmount: Math.max(0, num(r.paidAmount)), paymentRef: s(r.paymentRef, 120),
    notes: s(r.notes, 2000), terms: s(r.terms, 4000), template: s(r.template, 32), designOverride: r.designOverride && typeof r.designOverride === "object" ? r.designOverride : null,
    refInvoiceId: r.refInvoiceId ? Number(r.refInvoiceId) : null, refReason: s(r.refReason, 255),
  };
}

async function upsertCustomer(conn: PoolConnection, owner: Owner, c: CustomerInput): Promise<number | null> {
  if (!c.name.trim()) return null;
  let id: number | null = null;
  if (c.id) id = (await one<R>(`SELECT id FROM inv_customers WHERE id = ? AND ${OWN}`, [c.id, owner.role, owner.id], conn))?.id ?? null;
  if (!id && c.gstin) id = (await one<R>(`SELECT id FROM inv_customers WHERE ${OWN} AND gstin = ? AND is_deleted = 0 LIMIT 1`, [owner.role, owner.id, c.gstin], conn))?.id ?? null;
  if (!id && c.mobile) id = (await one<R>(`SELECT id FROM inv_customers WHERE ${OWN} AND mobile = ? AND name = ? AND is_deleted = 0 LIMIT 1`, [owner.role, owner.id, c.mobile, c.name], conn))?.id ?? null;
  const vals = [c.name.trim(), c.gstin, c.pan, c.mobile, c.email, c.stateCode, c.billing, c.shipping];
  if (id) {
    await exec("UPDATE inv_customers SET name=?, gstin=?, pan=?, mobile=?, email=?, state_code=?, billing_address=?, shipping_address=?, is_deleted=0 WHERE id = ?", [...vals, id], conn);
    return id;
  }
  return (await exec("INSERT INTO inv_customers (owner_role, owner_id, name, gstin, pan, mobile, email, state_code, billing_address, shipping_address) VALUES (?,?,?,?,?,?,?,?,?,?)", [owner.role, owner.id, ...vals], conn)).insertId;
}

async function upsertProducts(conn: PoolConnection, owner: Owner, lines: LineInput[]) {
  for (const l of lines) {
    if (l.kind !== "item" || !l.name.trim()) continue;
    let id: number | null = null;
    if (l.productId) id = (await one<R>(`SELECT id FROM inv_products WHERE id = ? AND ${OWN}`, [l.productId, owner.role, owner.id], conn))?.id ?? null;
    if (!id) id = (await one<R>(`SELECT id FROM inv_products WHERE ${OWN} AND LOWER(name) = LOWER(?) AND is_deleted = 0 LIMIT 1`, [owner.role, owner.id, l.name.trim()], conn))?.id ?? null;
    if (id) await exec("UPDATE inv_products SET times_used = times_used + 1 WHERE id = ?", [id], conn);
    else
      await exec(
        "INSERT INTO inv_products (owner_role, owner_id, name, hsn_sac, unit, rate, gst_rate, cess_rate, is_service, catalog_id, times_used) VALUES (?,?,?,?,?,?,?,?,?,?,1)",
        [owner.role, owner.id, l.name.trim().slice(0, 190), l.hsn, l.unit, l.rate, l.gstRate, l.cessRate, l.hsn.startsWith("99") ? 1 : 0, l.catalogId ?? null],
        conn,
      );
  }
}

/** Next number for (owner, type, FY), allocated inside the caller's transaction — no duplicates, no gaps from races. */
async function allocateNumber(conn: PoolConnection, owner: Owner, type: DocType, fy: string): Promise<number> {
  await exec("INSERT IGNORE INTO inv_counters (owner_role, owner_id, doc_type, fy, last_no) VALUES (?,?,?,?,0)", [owner.role, owner.id, type, fy], conn);
  await exec(`UPDATE inv_counters SET last_no = last_no + 1 WHERE ${OWN} AND doc_type = ? AND fy = ?`, [owner.role, owner.id, type, fy], conn);
  const r = await one<R>(`SELECT last_no FROM inv_counters WHERE ${OWN} AND doc_type = ? AND fy = ? FOR UPDATE`, [owner.role, owner.id, type, fy], conn);
  return Number(r?.last_no);
}

async function syncPaid(conn: PoolConnection | undefined, invoiceId: number) {
  const inv = await one<R>("SELECT grand_total FROM inv_invoices WHERE id = ?", [invoiceId], conn);
  const sum = r2(num((await one<R>("SELECT COALESCE(SUM(amount),0) AS s FROM inv_payments WHERE invoice_id = ?", [invoiceId], conn))?.s));
  await exec("UPDATE inv_invoices SET paid_amount = ?, payment_status = ? WHERE id = ?", [sum, paymentStatusFor(sum, num(inv?.grand_total)), invoiceId], conn);
}

const diffSummary = (before: R, after: { grand: number; taxable: number; customer: string; lines: number }) => ({
  before: { grand: num(before.grand_total), taxable: num(before.taxable_total), customer: before.customer_name },
  after: { grand: after.grand, taxable: after.taxable, customer: after.customer, lines: after.lines },
});

export type SaveOpts = { /** orders this bill covers (undefined = leave links alone) */ orderIds?: number[]; /** owner confirmed billing an already-billed order again */ confirmRebill?: boolean; id?: number; /** true = issue (allocate a number) */ issue?: boolean; /** true = auto-save: lenient, never issues */ draft?: boolean; reason?: string; source?: "ui" | "api" };

/** Create or update a bill. Drafts are lenient; issuing validates fully and allocates the number in the same transaction. */
export async function saveInvoice(a: InvoicingAccess, raw: unknown, opts: SaveOpts = {}): Promise<SaveOk | Fail> {
  const { owner } = a;
  let input: InvoiceInput;
  if (opts.draft) input = looseInput(raw);
  else {
    const p = invoiceInputSchema.safeParse(raw);
    if (!p.success) {
      const i = firstIssue(p.error);
      return fail(i.message, i.path);
    }
    input = p.data as InvoiceInput;
  }
  const profile = await getProfile(owner);
  const t = DOC_TYPES[input.docType];
  const gst = t.gst && profile.gstRegistered;
  if (!opts.draft && t.gst && !profile.gstRegistered && input.docType === "tax_invoice")
    return fail("Your business is set as not GST-registered, so a tax invoice isn't possible — use a bill of supply, or turn GST on in Settings.", "docType");
  if (opts.issue && gst && (!profile.gstin || !validateGstin(profile.gstin).ok)) return fail("Add your valid GSTIN in Settings before issuing a GST bill.", "settings");
  if (opts.issue && gst && !profile.stateCode) return fail("Choose your state in Settings — it decides CGST/SGST or IGST.", "settings");
  if (opts.issue && !profile.businessName.trim()) return fail("Add your business name in Settings first — it prints on every bill.", "settings");

  const intra = gst ? isIntraState(profile.stateCode, input.placeOfSupply) : true;
  const lines = input.lines.filter((l) => !opts.draft || l.name.trim() || l.rate > 0);
  const totals = calcTotals(lines, { intra, gst, reverseCharge: input.reverseCharge && gst, roundOff: profile.roundOff });
  if (!opts.draft && input.paymentStatus === "partial" && (input.paidAmount <= 0 || input.paidAmount >= totals.grand))
    return fail("For a part payment, enter an amount that's more than 0 and less than the total.", "paidAmount");
  const date = input.invoiceDate;
  const fyLong = financialYear(date, "long");

  try {
    return await transaction(async (conn): Promise<SaveOk> => {
      const existing = opts.id ? await one<R>(`SELECT * FROM inv_invoices WHERE id = ? AND ${OWN} FOR UPDATE`, [opts.id, owner.role, owner.id], conn) : null;
      if (opts.id && !existing) throw new Abort("That bill wasn't found.");
      if (existing?.is_deleted) throw new Abort("This bill is in the trash — restore it first.");
      const wasIssued = existing && existing.status !== "draft";
      if (wasIssued) {
        if (opts.draft) throw new Abort("Issued bills can't be auto-saved over.");
        if (existing.status === "cancelled") throw new Abort("A cancelled bill can't be edited.");
        if (existing.doc_type !== input.docType) throw new Abort("The type of an issued bill can't change — issue a credit note instead.", "docType");
        if (existing.fy !== fyLong) throw new Abort(`The bill date must stay inside the financial year ${existing.fy}, because its number is already issued.`, "invoiceDate");
        if ((opts.reason ?? "").trim().length < 3) throw new Abort("Tell us why you're changing an issued bill — it's kept in the audit log.", "reason");
      }
      let invoiceNo: string | null = existing?.invoice_no ?? null;
      let seq = Number(existing?.seq ?? 0);
      const willIssue = !wasIssued && Boolean(opts.issue) && !opts.draft;
      if (willIssue && !invoiceNo) {
        seq = await allocateNumber(conn, owner, input.docType, fyLong);
        invoiceNo = formatInvoiceNo(profile.numbering, input.docType, fyLong, seq);
        if (t.gst && invoiceNo.length > 16) throw new Abort(`The number ${invoiceNo} is longer than the 16 characters GST allows — shorten the prefix or use the short financial year in Settings.`, "settings");
      }
      const customerId = input.saveCustomer === false && !input.customer.id ? null : await upsertCustomer(conn, owner, input.customer);
      const snap = wasIssued ? existing.seller_snapshot : JSON.stringify(sellerSnapshot(profile));
      const status = wasIssued ? existing.status : willIssue ? "issued" : "draft";
      const cols = [
        input.docType, status, invoiceNo, wasIssued ? existing.fy : fyLong, seq, date, input.dueDate ?? null, customerId, input.customer.name.trim(), input.customer.gstin, input.customer.pan,
        input.customer.mobile, input.customer.email, input.customer.stateCode, input.customer.billing, input.customer.shipping, gst ? input.placeOfSupply : input.customer.stateCode || input.placeOfSupply,
        profile.stateCode, intra ? 1 : 0, input.reverseCharge && gst ? 1 : 0, totals.subtotal, totals.discount, totals.charges, totals.taxable, totals.cgst, totals.sgst, totals.igst, totals.cess,
        totals.roundOff, totals.grand, input.paymentMethod, input.notes, input.terms, input.template, input.designOverride ? JSON.stringify(input.designOverride) : null, snap,
        input.refInvoiceId ?? null, input.refReason ?? "",
      ];
      const set = `doc_type=?, status=?, invoice_no=?, fy=?, seq=?, invoice_date=?, due_date=?, customer_id=?, customer_name=?, customer_gstin=?, customer_pan=?, customer_mobile=?, customer_email=?,
        customer_state_code=?, billing_address=?, shipping_address=?, place_of_supply=?, seller_state_code=?, is_intra=?, reverse_charge=?, subtotal=?, discount_total=?, charges_total=?, taxable_total=?,
        cgst_total=?, sgst_total=?, igst_total=?, cess_total=?, round_off=?, grand_total=?, payment_method=?, notes=?, terms=?, template=?, design_override=?, seller_snapshot=?, ref_invoice_id=?, ref_reason=?`;
      let id = existing?.id as number | undefined;
      if (id) {
        await exec(`UPDATE inv_invoices SET ${set}${willIssue ? ", issued_at = NOW()" : ""} WHERE id = ?`, [...cols, id], conn);
        await exec("DELETE FROM inv_invoice_items WHERE invoice_id = ?", [id], conn);
      } else {
        id = (await exec(`INSERT INTO inv_invoices SET ${set}, owner_role = ?, owner_id = ?, source = ?${willIssue ? ", issued_at = NOW()" : ""}`, [...cols, owner.role, owner.id, opts.source ?? "ui"], conn)).insertId;
      }
      if (totals.lines.length) {
        const ph = totals.lines.map(() => "(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").join(",");
        await exec(
          `INSERT INTO inv_invoice_items (invoice_id, sort_order, kind, name, description, hsn_sac, qty, unit, rate, disc_type, disc_value, gst_rate, cess_rate, gross, discount, taxable, cgst, sgst, igst, cess, total, product_id) VALUES ${ph}`,
          totals.lines.flatMap((l, i) => [id, i, l.kind, l.name.trim(), l.description ?? "", l.hsn, l.qty, l.unit, l.rate, l.discType, l.discValue, l.gstRate, l.cessRate, l.gross, l.discount, l.taxable, l.cgst, l.sgst, l.igst, l.cess, l.total, l.productId ?? null]),
          conn,
        );
      }
      if (!opts.draft && input.saveProducts !== false) await upsertProducts(conn, owner, lines);

      // Orders this bill covers: ownership check, "already billed" guard (unless confirmed), link rows, returned flag.
      if (opts.orderIds) {
        const ids = [...new Set(opts.orderIds.filter((n) => Number.isInteger(n) && n > 0))];
        if (ids.length) {
          const mine = await ownedOrders(owner, ids, conn);
          if (mine.length !== ids.length) throw new Abort("One of those orders isn't yours to bill.", "orders");
          if (!opts.draft && !opts.confirmRebill) {
            const dup = await query<R>(
              `SELECT o.code, i.invoice_no FROM inv_invoice_orders l JOIN inv_invoices i ON i.id = l.invoice_id JOIN order_list o ON o.id = l.order_id
               WHERE l.owner_role = ? AND l.owner_id = ? AND l.order_id IN (?) AND l.invoice_id <> ? AND i.is_deleted = 0 AND i.status IN ('draft','issued') LIMIT 3`,
              [owner.role, owner.id, ids, id], conn,
            );
            if (dup.length) throw new Abort(`${dup.map((d) => `${d.code} is already on ${d.invoice_no ?? "a draft bill"}`).join(", ")}. Bill it again?`, "rebill");
          }
          if (mine.some((o) => o.status === 6)) await exec("UPDATE inv_invoices SET is_returned = 1 WHERE id = ?", [id], conn);
        }
        await exec("DELETE FROM inv_invoice_orders WHERE invoice_id = ?", [id], conn);
        if (ids.length) await exec(`INSERT INTO inv_invoice_orders (invoice_id, owner_role, owner_id, order_id) VALUES ${ids.map(() => "(?,?,?,?)").join(",")}`, ids.flatMap((o) => [id, owner.role, owner.id, o]), conn);
      }

      // Payments: on issue, the "paid now" amount becomes a real payment record. Drafts only remember the intent.
      if (willIssue) {
        const have = await one<R>("SELECT COUNT(*) AS n FROM inv_payments WHERE invoice_id = ?", [id], conn);
        const paid = input.paymentStatus === "paid" ? totals.grand : input.paymentStatus === "partial" ? Math.min(input.paidAmount, totals.grand) : 0;
        if (Number(have?.n) === 0 && paid > 0)
          await exec("INSERT INTO inv_payments (invoice_id, owner_role, owner_id, amount, method, paid_on, reference) VALUES (?,?,?,?,?,?,?)", [id, owner.role, owner.id, paid, input.paymentMethod || "cash", date, input.paymentRef ?? ""], conn);
        await syncPaid(conn, id);
      } else if (wasIssued) await syncPaid(conn, id);
      else {
        const paid = input.paymentStatus === "paid" ? totals.grand : input.paymentStatus === "partial" ? Math.min(input.paidAmount, totals.grand) : 0;
        await exec("UPDATE inv_invoices SET paid_amount = ?, payment_status = ? WHERE id = ?", [paid, input.paymentStatus, id], conn);
      }

      if (willIssue) await audit(conn, a, id, "issued", `Issued ${invoiceNo}`, { grand: totals.grand });
      else if (wasIssued) await audit(conn, a, id, "edited", `Edited ${invoiceNo}: ${opts.reason!.trim()}`, { reason: opts.reason!.trim(), ...diffSummary(existing, { grand: totals.grand, taxable: totals.taxable, customer: input.customer.name, lines: totals.lines.length }) });
      else if (!existing && !opts.draft) await audit(conn, a, id, "created", "Draft created");
      return { ok: true, id, invoiceNo, status: status as SaveOk["status"] };
    });
  } catch (e) {
    if (e instanceof Abort) return fail(e.msg, e.path);
    console.error("[invoicing] saveInvoice", e);
    return fail("We couldn't save that bill. Please try again.");
  }
}

// ---------------------------------------------------------------- payments
export async function addPayment(a: InvoicingAccess, raw: unknown): Promise<Done> {
  const p = paymentSchema.safeParse(raw);
  if (!p.success) return fail(firstIssue(p.error).message);
  const d = p.data;
  const inv = await one<R>(`SELECT id, status, grand_total, paid_amount, invoice_no FROM inv_invoices WHERE id = ? AND ${OWN} AND is_deleted = 0`, [d.invoiceId, a.owner.role, a.owner.id]);
  if (!inv) return fail("That bill wasn't found.");
  if (inv.status !== "issued") return fail("Payments can only be recorded on issued bills.");
  const due = r2(num(inv.grand_total) - num(inv.paid_amount));
  if (d.amount > due + 0.005) return fail(`That's more than the ₹${due.toFixed(2)} still due.`);
  await transaction(async (conn) => {
    await exec("INSERT INTO inv_payments (invoice_id, owner_role, owner_id, amount, method, paid_on, reference, note) VALUES (?,?,?,?,?,?,?,?)", [d.invoiceId, a.owner.role, a.owner.id, d.amount, d.method, d.paidOn, d.reference, d.note], conn);
    await syncPaid(conn, d.invoiceId);
    await audit(conn, a, d.invoiceId, "payment_added", `Payment ₹${d.amount.toFixed(2)} (${d.method}) on ${inv.invoice_no}`);
  });
  return { ok: true };
}
export async function removePayment(a: InvoicingAccess, paymentId: number): Promise<Done> {
  const p = await one<R>(`SELECT p.id, p.invoice_id, p.amount FROM inv_payments p JOIN inv_invoices i ON i.id = p.invoice_id WHERE p.id = ? AND i.owner_role = ? AND i.owner_id = ?`, [paymentId, a.owner.role, a.owner.id]);
  if (!p) return fail("That payment wasn't found.");
  await transaction(async (conn) => {
    await exec("DELETE FROM inv_payments WHERE id = ?", [paymentId], conn);
    await syncPaid(conn, p.invoice_id);
    await audit(conn, a, p.invoice_id, "payment_removed", `Payment ₹${num(p.amount).toFixed(2)} removed`);
  });
  return { ok: true };
}

// ---------------------------------------------------------------- lifecycle
export async function setTrashed(a: InvoicingAccess, id: number, trashed: boolean): Promise<Done> {
  const r = await exec(`UPDATE inv_invoices SET is_deleted = ?, deleted_at = ${trashed ? "NOW()" : "NULL"} WHERE id = ? AND ${OWN}`, [trashed ? 1 : 0, id, a.owner.role, a.owner.id]);
  if (!r.affectedRows) return fail("That bill wasn't found.");
  await audit(undefined, a, id, trashed ? "trashed" : "restored", trashed ? "Moved to trash" : "Restored from trash");
  return { ok: true };
}
export async function cancelInvoice(a: InvoicingAccess, id: number, reason: string): Promise<Done> {
  if (reason.trim().length < 3) return fail("Tell us why you're cancelling — it's kept in the audit log.");
  const r = await exec(`UPDATE inv_invoices SET status = 'cancelled' WHERE id = ? AND ${OWN} AND status = 'issued'`, [id, a.owner.role, a.owner.id]);
  if (!r.affectedRows) return fail("Only issued bills can be cancelled.");
  await audit(undefined, a, id, "cancelled", `Cancelled: ${reason.trim()}`, { reason: reason.trim() });
  return { ok: true };
}
export async function setReturned(a: InvoicingAccess, id: number, returned: boolean): Promise<Done> {
  const r = await exec(`UPDATE inv_invoices SET is_returned = ? WHERE id = ? AND ${OWN}`, [returned ? 1 : 0, id, a.owner.role, a.owner.id]);
  if (!r.affectedRows) return fail("That bill wasn't found.");
  await audit(undefined, a, id, "returned", returned ? "Marked as returned" : "Return flag removed");
  return { ok: true };
}

function toInput(full: NonNullable<Awaited<ReturnType<typeof getInvoice>>>): InvoiceInput {
  const i = full.invoice;
  return {
    docType: i.docType, invoiceDate: todayISO(), dueDate: null,
    customer: { id: i.customerId, name: i.customerName, gstin: i.customerGstin, pan: i.customerPan, mobile: i.customerMobile, email: i.customerEmail, stateCode: i.customerStateCode, billing: i.billing, shipping: i.shipping },
    placeOfSupply: i.placeOfSupply, reverseCharge: i.reverseCharge,
    lines: full.items.map((l) => ({ kind: l.kind, name: l.name, description: l.description, hsn: l.hsn, qty: l.qty, unit: l.unit, rate: l.rate, discType: l.discType, discValue: l.discValue, gstRate: l.gstRate, cessRate: l.cessRate, productId: l.productId, catalogId: l.catalogId })),
    paymentMethod: (i.paymentMethod as InvoiceInput["paymentMethod"]) || "", paymentStatus: "pending", paidAmount: 0, notes: i.notes, terms: i.terms, template: i.template, designOverride: full.designOverride,
  };
}
export async function duplicateInvoice(a: InvoicingAccess, id: number): Promise<SaveOk | Fail> {
  const full = await getInvoice(a.owner, id);
  if (!full) return fail("That bill wasn't found.");
  const r = await saveInvoice(a, toInput(full), { draft: true });
  if (r.ok) await audit(undefined, a, r.id, "duplicated", `Copied from ${full.invoice.invoiceNo ?? `#${id}`}`);
  return r;
}
/** Draft credit note that mirrors an issued invoice (the person trims lines/quantities, then issues it). */
export async function createCreditNote(a: InvoicingAccess, id: number): Promise<SaveOk | Fail> {
  const full = await getInvoice(a.owner, id);
  if (!full || full.invoice.status !== "issued") return fail("Credit notes can only be raised against an issued bill.");
  if (!DOC_TYPES[full.invoice.docType].gst || DOC_TYPES[full.invoice.docType].isNote) return fail("A credit note needs a tax invoice, bill of supply or receipt voucher.");
  const inp = toInput(full);
  inp.docType = "credit_note";
  inp.refInvoiceId = id;
  inp.refReason = "Goods returned / correction";
  inp.paymentStatus = "pending";
  const r = await saveInvoice(a, inp, { draft: true });
  if (r.ok) await audit(undefined, a, id, "credit_note_started", "Credit note drafted");
  return r;
}

// ---------------------------------------------------------------- sharing
export async function ensureShareToken(a: InvoicingAccess, id: number, rotate = false): Promise<Done<{ token: string }>> {
  const inv = await one<R>(`SELECT id FROM inv_invoices WHERE id = ? AND ${OWN} AND is_deleted = 0`, [id, a.owner.role, a.owner.id]);
  if (!inv) return fail("That bill wasn't found.");
  if (!rotate) {
    const t = await one<R>("SELECT token FROM inv_share_tokens WHERE invoice_id = ? AND is_revoked = 0 ORDER BY id DESC LIMIT 1", [id]);
    if (t) return { ok: true, token: String(t.token) };
  } else await exec("UPDATE inv_share_tokens SET is_revoked = 1 WHERE invoice_id = ?", [id]);
  const token = randomBytes(16).toString("hex");
  await exec("INSERT INTO inv_share_tokens (invoice_id, owner_role, owner_id, token) VALUES (?,?,?,?)", [id, a.owner.role, a.owner.id, token]);
  await audit(undefined, a, id, "shared", rotate ? "Share link replaced" : "Share link created");
  return { ok: true, token };
}
export async function revokeShare(a: InvoicingAccess, id: number): Promise<Done> {
  await exec(`UPDATE inv_share_tokens SET is_revoked = 1 WHERE invoice_id = ? AND ${OWN}`, [id, a.owner.role, a.owner.id]);
  await audit(undefined, a, id, "unshared", "Share link turned off");
  return { ok: true };
}

// ---------------------------------------------------------------- profile, design, customers, products
export async function saveProfile(a: InvoicingAccess, raw: unknown): Promise<Done> {
  const p = profileSchema.safeParse(raw);
  if (!p.success) {
    const i = firstIssue(p.error);
    return fail(i.message, i.path);
  }
  await getProfile(a.owner); // make sure the row exists
  const v = p.data;
  const prefix: Record<string, string> = {};
  for (const k of Object.keys(DOC_TYPES)) prefix[k] = v.numbering.prefix[k] || DOC_TYPES[k as DocType].prefix;
  await exec(
    `UPDATE inv_owners SET business_name=?, gst_registered=?, gstin=?, pan=?, state_code=?, address=?, phone=?, email=?, website=?, bank_holder=?, bank_name=?, bank_branch=?, bank_account=?, bank_ifsc=?,
       upi_id=?, logo=?, signature=?, default_terms=?, default_notes=?, default_due_days=?, round_off=?, numbering=? WHERE ${OWN}`,
    [v.businessName, v.gstRegistered ? 1 : 0, v.gstRegistered ? v.gstin : "", v.pan, v.stateCode, v.address, v.phone, v.email, v.website, v.bankHolder, v.bankName, v.bankBranch, v.bankAccount, v.bankIfsc,
      v.upiId, v.logo, v.signature, v.defaultTerms, v.defaultNotes, v.defaultDueDays, v.roundOff ? 1 : 0, JSON.stringify({ prefix, pad: v.numbering.pad, fy: v.numbering.fy }), a.owner.role, a.owner.id],
  );
  return { ok: true };
}

export async function saveDesign(a: InvoicingAccess, raw: unknown): Promise<Done> {
  const p = designSchema.safeParse(raw);
  if (!p.success) return fail("That design has a value we can't use — " + firstIssue(p.error).message);
  const d = p.data;
  if (d.template === "sky-classic" && a.owner.role !== "admin") return fail("That design isn't available for your account.");
  for (const c of [d.primary, d.accent, d.text, d.muted]) if (!isHex(c)) return fail("Colours must look like #1463FF.");
  await exec("INSERT INTO inv_designs (owner_role, owner_id, template, settings) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE template = VALUES(template), settings = VALUES(settings)", [a.owner.role, a.owner.id, d.template, JSON.stringify(d)]);
  return { ok: true };
}

export async function saveCustomerRow(a: InvoicingAccess, raw: Record<string, unknown>): Promise<Done<{ id: number }>> {
  const { customerSchema } = await import("./schema");
  const p = customerSchema.safeParse(raw);
  if (!p.success) return fail(firstIssue(p.error).message);
  if (!p.data.name) return fail("Add the customer's name.");
  const id = await transaction((conn) => upsertCustomer(conn, a.owner, p.data as CustomerInput));
  return { ok: true, id: id! };
}
export async function deleteCustomerRow(a: InvoicingAccess, id: number): Promise<Done> {
  await exec(`UPDATE inv_customers SET is_deleted = 1 WHERE id = ? AND ${OWN}`, [id, a.owner.role, a.owner.id]);
  return { ok: true };
}

export async function saveProductRow(a: InvoicingAccess, raw: unknown): Promise<Done<{ id: number }>> {
  const p = productSchema.safeParse(raw);
  if (!p.success) return fail(firstIssue(p.error).message);
  const d = p.data;
  const vals = [d.name, d.description, d.hsn, d.unit, d.rate, d.gstRate, d.cessRate, d.isService ? 1 : 0];
  if (d.id) {
    const r = await exec(`UPDATE inv_products SET name=?, description=?, hsn_sac=?, unit=?, rate=?, gst_rate=?, cess_rate=?, is_service=?, is_deleted=0 WHERE id = ? AND ${OWN}`, [...vals, d.id, a.owner.role, a.owner.id]);
    if (!r.affectedRows) return fail("That product wasn't found.");
    return { ok: true, id: d.id };
  }
  const r = await exec("INSERT INTO inv_products (owner_role, owner_id, name, description, hsn_sac, unit, rate, gst_rate, cess_rate, is_service, catalog_id) VALUES (?,?,?,?,?,?,?,?,?,?,?)", [a.owner.role, a.owner.id, ...vals, d.catalogId ?? null]);
  return { ok: true, id: r.insertId };
}
export async function deleteProductRow(a: InvoicingAccess, id: number): Promise<Done> {
  await exec(`UPDATE inv_products SET is_deleted = 1 WHERE id = ? AND ${OWN}`, [id, a.owner.role, a.owner.id]);
  return { ok: true };
}
/** "Use" a default-catalog item: copies it into the owner's products with their own rate. */
export async function useCatalogItem(a: InvoicingAccess, catalogId: number, rate: number): Promise<Done<{ id: number }>> {
  const c = await one<R>("SELECT * FROM inv_catalog WHERE id = ? AND is_active = 1", [catalogId]);
  if (!c) return fail("That catalogue item wasn't found.");
  const dup = await one<R>(`SELECT id FROM inv_products WHERE ${OWN} AND catalog_id = ? AND is_deleted = 0 LIMIT 1`, [a.owner.role, a.owner.id, catalogId]);
  if (dup) return { ok: true, id: dup.id };
  const r = await exec("INSERT INTO inv_products (owner_role, owner_id, name, hsn_sac, unit, rate, gst_rate, cess_rate, is_service, catalog_id) VALUES (?,?,?,?,?,?,?,?,?,?)", [a.owner.role, a.owner.id, c.name, c.hsn_sac, c.unit, Math.max(0, rate), c.gst_rate, c.cess_rate, c.is_service, catalogId]);
  return { ok: true, id: r.insertId };
}

// ---------------------------------------------------------------- admin catalog
export async function saveCatalogRow(a: InvoicingAccess, raw: unknown): Promise<Done> {
  if (a.owner.role !== "admin") return fail("Only Sky staff can edit the default catalogue.");
  const p = catalogSchema.safeParse(raw);
  if (!p.success) return fail(firstIssue(p.error).message);
  const d = p.data;
  const slug = `${d.name}-${d.hsn}`.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 190);
  const vals = [d.name, d.category, d.hsn, d.gstRate, d.cessRate, d.unit, d.isService ? 1 : 0, d.keywords, d.verify ? 1 : 0, d.isActive ? 1 : 0];
  if (d.id) await exec("UPDATE inv_catalog SET name=?, category=?, hsn_sac=?, gst_rate=?, cess_rate=?, unit=?, is_service=?, keywords=?, verify=?, is_active=?, rate_as_of=CURDATE() WHERE id = ?", [...vals, d.id]);
  else {
    const dup = await one<R>("SELECT id FROM inv_catalog WHERE slug = ?", [slug]);
    if (dup) return fail("An item with this name and code already exists.");
    await exec("INSERT INTO inv_catalog (name, category, hsn_sac, gst_rate, cess_rate, unit, is_service, keywords, verify, is_active, slug, rate_as_of) VALUES (?,?,?,?,?,?,?,?,?,?,?,CURDATE())", [...vals, slug]);
  }
  return { ok: true };
}
export async function deleteCatalogRow(a: InvoicingAccess, id: number): Promise<Done> {
  if (a.owner.role !== "admin") return fail("Only Sky staff can edit the default catalogue.");
  await exec("UPDATE inv_catalog SET is_active = 0 WHERE id = ?", [id]);
  return { ok: true };
}


/** Logo / signature only (the Designs editor uploads them without touching the rest of the profile). */
export async function saveBranding(a: InvoicingAccess, logo: string, signature: string): Promise<Done> {
  if (logo.length > 400_000 || signature.length > 400_000) return fail("That image is too large — try a smaller one.");
  const ok = (v: string) => v === "" || /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(v);
  if (!ok(logo) || !ok(signature)) return fail("Please upload a PNG, JPG or WebP image.");
  await getProfile(a.owner);
  await exec(`UPDATE inv_owners SET logo = ?, signature = ? WHERE ${OWN}`, [logo, signature, a.owner.role, a.owner.id]);
  return { ok: true };
}

// ---------------------------------------------------------------- customers v2
const normMobile = (v: string) => v.replace(/\D/g, "").slice(-10);

/** Create/update a customer with every field and its extra shipping addresses. */
export async function saveCustomerFull(a: InvoicingAccess, raw: unknown): Promise<Done<{ id: number }>> {
  const p = customerFullSchema.safeParse(raw);
  if (!p.success) return fail(firstIssue(p.error).message);
  const d = p.data;
  if (!d.name.trim() && !d.businessName.trim()) return fail("Add the customer's name or business name.");
  if (d.gstin && !validateGstin(d.gstin).ok) return fail(validateGstin(d.gstin).error ?? "Check the GSTIN.");
  if (d.pan && !validatePan(d.pan).ok) return fail(validatePan(d.pan).error ?? "Check the PAN.");
  const tags = [...new Set(d.tags.split(",").map((t) => t.trim()).filter(Boolean))].join(", ").slice(0, 255);
  const vals = [d.name.trim() || d.businessName.trim(), d.businessName, d.gstin, d.pan, d.mobile, d.email, d.stateCode, d.billing, d.shipping, d.notes, tags, d.creditLimit, d.paymentTermsDays, d.birthday, d.anniversary, d.preferredTemplate];
  const cols = "name=?, business_name=?, gstin=?, pan=?, mobile=?, email=?, state_code=?, billing_address=?, shipping_address=?, notes=?, tags=?, credit_limit=?, payment_terms_days=?, birthday=?, anniversary=?, preferred_template=?";
  try {
    const id = await transaction(async (conn) => {
      let cid = d.id ?? 0;
      if (cid) {
        const r = await exec(`UPDATE inv_customers SET ${cols}, is_deleted = 0 WHERE id = ? AND ${OWN}`, [...vals, cid, a.owner.role, a.owner.id], conn);
        if (!r.affectedRows) throw new Abort("That customer wasn't found.");
      } else cid = (await exec(`INSERT INTO inv_customers SET ${cols}, owner_role = ?, owner_id = ?, source = ?`, [...vals, a.owner.role, a.owner.id, d.source || "manual"], conn)).insertId;
      const keep = d.addresses.map((x) => x.id).filter(Boolean) as number[];
      await exec(`DELETE FROM inv_customer_addresses WHERE customer_id = ? AND ${OWN}${keep.length ? " AND id NOT IN (?)" : ""}`, keep.length ? [cid, a.owner.role, a.owner.id, keep] : [cid, a.owner.role, a.owner.id], conn);
      for (const x of d.addresses) {
        if (x.id) await exec(`UPDATE inv_customer_addresses SET label=?, address=?, state_code=? WHERE id = ? AND customer_id = ? AND ${OWN}`, [x.label, x.address, x.stateCode, x.id, cid, a.owner.role, a.owner.id], conn);
        else await exec("INSERT INTO inv_customer_addresses (customer_id, owner_role, owner_id, label, address, state_code) VALUES (?,?,?,?,?,?)", [cid, a.owner.role, a.owner.id, x.label, x.address, x.stateCode], conn);
      }
      return cid;
    });
    return { ok: true, id };
  } catch (e) {
    if (e instanceof Abort) return fail(e.msg);
    console.error("[invoicing] saveCustomerFull", e);
    return fail("We couldn't save that customer. Please try again.");
  }
}

/** Fold duplicate customers into one: bills, addresses and any blank fields move to `keepId`; the others are removed. */
export async function mergeCustomers(a: InvoicingAccess, keepId: number, ids: number[]): Promise<Done<{ merged: number }>> {
  const others = [...new Set(ids)].filter((i) => i !== keepId);
  if (!others.length) return fail("Pick at least two customers to merge.");
  return transaction(async (conn): Promise<Done<{ merged: number }>> => {
    const rows = await query<R>(`SELECT * FROM inv_customers WHERE id IN (?) AND ${OWN} AND is_deleted = 0`, [[keepId, ...others], a.owner.role, a.owner.id], conn);
    const keep = rows.find((r) => r.id === keepId);
    if (!keep || rows.length !== others.length + 1) return fail("One of those customers wasn't found.");
    const fields = ["business_name", "gstin", "pan", "mobile", "email", "state_code", "billing_address", "shipping_address", "notes", "preferred_template"];
    const patch: Record<string, unknown> = {};
    for (const f of fields) if (!keep[f]) patch[f] = rows.find((r) => r.id !== keepId && r[f])?.[f];
    const tags = [...new Set(rows.flatMap((r) => String(r.tags ?? "").split(",").map((t) => t.trim()).filter(Boolean)))].join(", ");
    const sets = Object.keys(patch).filter((k) => patch[k] != null);
    await exec(`UPDATE inv_customers SET tags = ?${sets.map((k) => `, ${k} = ?`).join("")} WHERE id = ?`, [tags, ...sets.map((k) => patch[k]), keepId], conn);
    await exec(`UPDATE inv_invoices SET customer_id = ? WHERE customer_id IN (?) AND ${OWN}`, [keepId, others, a.owner.role, a.owner.id], conn);
    await exec(`UPDATE inv_customer_addresses SET customer_id = ? WHERE customer_id IN (?) AND ${OWN}`, [keepId, others, a.owner.role, a.owner.id], conn);
    await exec(`UPDATE inv_customers SET is_deleted = 1 WHERE id IN (?) AND ${OWN}`, [others, a.owner.role, a.owner.id], conn);
    await audit(conn, a, null, "customers_merged", `Merged ${others.length} customer(s) into #${keepId}`);
    return { ok: true, merged: others.length };
  });
}

type ImportRow = Record<string, string>;
/** CSV import: match by GSTIN, then mobile, then email; update blanks-in-place or create. Returns per-row problems. */
export async function importCustomers(a: InvoicingAccess, rows: ImportRow[]): Promise<Done<{ created: number; updated: number; skipped: number; problems: string[] }>> {
  if (!rows.length) return fail("The file has no rows.");
  if (rows.length > 2000) return fail("Import up to 2,000 customers at a time.");
  const existing = await query<R>(`SELECT id, gstin, mobile, email FROM inv_customers WHERE ${OWN} AND is_deleted = 0`, [a.owner.role, a.owner.id]);
  let created = 0, updated = 0, skipped = 0;
  const problems: string[] = [];
  for (const [i, r] of rows.entries()) {
    const g = (k: string) => String(r[k] ?? "").trim();
    const num0 = (k: string) => (g(k) === "" || !Number.isFinite(parseFloat(g(k))) ? null : parseFloat(g(k)));
    const gstin = g("gstin").toUpperCase();
    const stateCode = /^\d{2}$/.test(g("state_code")) ? g("state_code") : stateCodeFromName(g("state")) || (gstin.length >= 2 && validateGstin(gstin).ok ? gstin.slice(0, 2) : stateFromAddress(g("billing_address")));
    const match = existing.find((e) => (gstin && e.gstin === gstin) || (normMobile(g("mobile")) && normMobile(e.mobile) === normMobile(g("mobile"))) || (g("email") && e.email && e.email.toLowerCase() === g("email").toLowerCase()));
    const res = await saveCustomerFull(a, {
      id: match?.id ?? null, name: g("name") || g("business_name"), businessName: g("business_name"), gstin: gstin && validateGstin(gstin).ok ? gstin : "", pan: g("pan").toUpperCase(), mobile: g("mobile"), email: g("email"), stateCode,
      billing: g("billing_address"), shipping: g("shipping_address"), notes: g("notes"), tags: g("tags"), creditLimit: num0("credit_limit"), paymentTermsDays: num0("payment_terms_days"),
      birthday: /^\d{4}-\d{2}-\d{2}$/.test(g("birthday")) ? g("birthday") : null, anniversary: /^\d{4}-\d{2}-\d{2}$/.test(g("anniversary")) ? g("anniversary") : null, source: "import", addresses: [],
    });
    if (!res.ok) { skipped++; if (problems.length < 20) problems.push(`Row ${i + 2}: ${res.error}`); continue; }
    if (gstin && !validateGstin(gstin).ok && problems.length < 20) problems.push(`Row ${i + 2}: GSTIN ${gstin} is invalid, so it was left blank.`);
    if (match) updated++;
    else { created++; existing.push({ id: res.id, gstin, mobile: g("mobile"), email: g("email") }); }
  }
  return { ok: true, created, updated, skipped, problems };
}

/** Promote the people behind the owner's orders and storefront enquiries to saved customers (skips ones already saved). */
export async function promoteCustomers(a: InvoicingAccess): Promise<Done<{ fromOrders: number; fromLeads: number }>> {
  const existing = await query<R>(`SELECT mobile, email, name FROM inv_customers WHERE ${OWN} AND is_deleted = 0`, [a.owner.role, a.owner.id]);
  const mobiles = new Set(existing.map((e) => normMobile(e.mobile)).filter(Boolean));
  const emails = new Set(existing.map((e) => String(e.email).toLowerCase()).filter(Boolean));
  const names = new Set(existing.map((e) => String(e.name).toLowerCase()));
  const isNew = (m: string, e: string, n: string) => !(normMobile(m) && mobiles.has(normMobile(m))) && !(e && emails.has(e.toLowerCase())) && !(!normMobile(m) && !e && names.has(n.toLowerCase()));
  let fromOrders = 0, fromLeads = 0;
  for (const c of await orderCustomers(a.owner)) {
    if (!isNew(c.mobile, c.email, c.name)) continue;
    const r = await saveCustomerFull(a, { name: c.name, mobile: c.mobile.replace(/[^\d+\s-]/g, ""), email: /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c.email) ? c.email : "", billing: c.address, shipping: c.address, stateCode: stateFromAddress(c.address), source: "order", addresses: [] });
    if (r.ok) { fromOrders++; if (c.mobile) mobiles.add(normMobile(c.mobile)); if (c.email) emails.add(c.email.toLowerCase()); names.add(c.name.toLowerCase()); }
  }
  if (a.owner.role === "entrepreneur") {
    const leads = await query<R>("SELECT name, phone, email FROM sky_store_enquiries WHERE owner_id = ? ORDER BY id DESC LIMIT 1000", [a.owner.id]);
    for (const l of leads) {
      const name = String(l.name ?? "").trim(), mobile = String(l.phone ?? "").trim(), email = String(l.email ?? "").trim();
      if (!name || !isNew(mobile, email, name)) continue;
      const r = await saveCustomerFull(a, { name, mobile: mobile.replace(/[^\d+\s-]/g, ""), email: /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ? email : "", source: "lead", addresses: [] });
      if (r.ok) { fromLeads++; if (mobile) mobiles.add(normMobile(mobile)); if (email) emails.add(email.toLowerCase()); names.add(name.toLowerCase()); }
    }
  }
  return { ok: true, fromOrders, fromLeads };
}
