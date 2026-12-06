import "server-only";
import { one, query, exec } from "@/lib/db";
import { stateCodeFromName } from "./gst";
import { DEFAULT_NUMBERING, num, r2 } from "./money";
import { BASE_DESIGN, resolveDesign } from "./templates";
import type {
  CustomerFull, CustomerListRow, AuditRow, CatalogRow, CustomerRow, Design, DocType, InvoiceFilters, InvoiceFull, InvoiceListItem, InvoiceRow, LineCalc, Numbering, Owner,
  OwnerProfile, OwnerRole, PaymentRow, ProductRow, ProductSuggestion, SellerSnapshot,
} from "./types";
import { DOC_TYPES } from "./types";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const parse = <T>(s: unknown, fallback: T): T => {
  if (!s || typeof s !== "string") return fallback;
  try {
    return JSON.parse(s) as T;
  } catch {
    return fallback;
  }
};
const like = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

// ---------------------------------------------------------------- business profile
/** Sky Brand's own details (from the owner's original invoice) — the starting profile of the admin owner. */
const SKY_PROFILE: Partial<OwnerProfile> = {
  businessName: "Sky Brand",
  gstin: "07CQFPJ1639F1ZZ",
  stateCode: "07",
  address: "431/64/2, BLOCK- A, Guru Nanak Marg, Kewal Park Extension, New Delhi 110033",
  phone: "8750428748",
  website: "skybrand.in",
  bankName: "STATE BANK OF INDIA",
  bankBranch: "NEW SABZI MANDI",
  bankAccount: "43422114250",
  bankIfsc: "SBIN0001707",
  defaultTerms:
    "Payment is due within the time mentioned on the invoice. Late payments may attract additional charges. Prices are exclusive of applicable taxes unless stated otherwise. Goods/services once delivered are non-refundable unless agreed. Any issues must be reported within 3–7 days of delivery. Skybrand is not responsible for delays caused by external factors. Liability is limited to the invoice amount only. All disputes are subject to Delhi jurisdiction.",
};

export const DEFAULT_TERMS = "Goods once sold will not be taken back. Payment is due by the due date. Subject to local jurisdiction.";

function mapProfile(r: R): OwnerProfile {
  const n = parse<Partial<Numbering>>(r.numbering, {});
  return {
    ownerRole: r.owner_role, ownerId: r.owner_id, businessName: r.business_name, gstin: r.gstin, pan: r.pan, gstRegistered: !!r.gst_registered,
    stateCode: r.state_code, address: r.address ?? "", phone: r.phone, email: r.email, website: r.website, bankHolder: r.bank_holder,
    bankName: r.bank_name, bankBranch: r.bank_branch, bankAccount: r.bank_account, bankIfsc: r.bank_ifsc, upiId: r.upi_id, logo: r.logo ?? "",
    signature: r.signature ?? "", defaultTerms: r.default_terms ?? "", defaultNotes: r.default_notes ?? "", defaultDueDays: r.default_due_days,
    roundOff: !!r.round_off,
    numbering: { prefix: { ...DEFAULT_NUMBERING.prefix, ...(n.prefix ?? {}) }, pad: n.pad ?? DEFAULT_NUMBERING.pad, fy: n.fy ?? DEFAULT_NUMBERING.fy },
  };
}

/** The owner's business profile; created on first use (entrepreneurs: prefilled from their Engine profile, admin: Sky Brand's details). */
export async function getProfile(owner: Owner): Promise<OwnerProfile> {
  const row = await one<R>("SELECT * FROM inv_owners WHERE owner_role = ? AND owner_id = ?", [owner.role, owner.id]);
  if (row) return mapProfile(row);
  let seed: Partial<OwnerProfile> = {};
  if (owner.role === "admin") seed = SKY_PROFILE;
  else if (owner.role === "entrepreneur") {
    const e = await one<R>("SELECT * FROM eb_vendor_list WHERE id = ?", [owner.id]);
    if (e) {
      const addr = [e.business_address, e.business_city, e.business_pincode].filter(Boolean).join(", ");
      seed = {
        businessName: e.business_name || e.name || "", gstin: String(e.gstin ?? "").toUpperCase(), pan: String(e.pan_number ?? "").toUpperCase(),
        gstRegistered: Boolean(e.gstin), stateCode: (String(e.gstin ?? "").slice(0, 2).match(/^\d{2}$/) ? String(e.gstin).slice(0, 2) : "") || stateCodeFromName(e.business_state),
        address: addr, phone: e.mobile ?? "", email: e.email ?? "", website: e.website_url ?? "", bankHolder: e.bank_account_holder_name ?? "",
        bankName: e.bank_name ?? "", bankBranch: e.bank_branch ?? "", bankAccount: e.bank_account_number ?? "", bankIfsc: e.bank_ifsc_code ?? "", upiId: e.upi_id ?? "",
      };
    }
  }
  const p: OwnerProfile = {
    ownerRole: owner.role, ownerId: owner.id, businessName: "", gstin: "", pan: "", gstRegistered: true, stateCode: "", address: "", phone: "", email: "", website: "",
    bankHolder: "", bankName: "", bankBranch: "", bankAccount: "", bankIfsc: "", upiId: "", logo: "", signature: "", defaultTerms: DEFAULT_TERMS, defaultNotes: "",
    defaultDueDays: 15, numbering: DEFAULT_NUMBERING, roundOff: true, ...seed,
  };
  await exec(
    `INSERT IGNORE INTO inv_owners (owner_role, owner_id, business_name, gstin, pan, gst_registered, state_code, address, phone, email, website, bank_holder, bank_name, bank_branch,
       bank_account, bank_ifsc, upi_id, default_terms, default_notes, default_due_days, numbering, round_off) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [owner.role, owner.id, p.businessName, p.gstin, p.pan, p.gstRegistered ? 1 : 0, p.stateCode, p.address, p.phone, p.email, p.website, p.bankHolder, p.bankName, p.bankBranch,
      p.bankAccount, p.bankIfsc, p.upiId, p.defaultTerms, p.defaultNotes, p.defaultDueDays, JSON.stringify(p.numbering), 1],
  );
  return p;
}

export const sellerSnapshot = (p: OwnerProfile): SellerSnapshot => ({
  businessName: p.businessName, gstin: p.gstin, pan: p.pan, gstRegistered: p.gstRegistered, stateCode: p.stateCode, address: p.address, phone: p.phone, email: p.email,
  website: p.website, bankHolder: p.bankHolder, bankName: p.bankName, bankBranch: p.bankBranch, bankAccount: p.bankAccount, bankIfsc: p.bankIfsc, upiId: p.upiId,
  logo: p.logo, signature: p.signature,
});

// ---------------------------------------------------------------- designs
export async function getSavedDesign(owner: Owner): Promise<Partial<Design> | null> {
  const r = await one<R>("SELECT template, settings FROM inv_designs WHERE owner_role = ? AND owner_id = ?", [owner.role, owner.id]);
  if (!r) return null;
  return { ...parse<Partial<Design>>(r.settings, {}), template: r.template } as Partial<Design>;
}
/** The design a bill is drawn with: owner default (+ per-invoice override). 'sky-classic' only resolves for the admin owner. */
export async function getEffectiveDesign(owner: Owner, override?: Partial<Design> | null, template?: string | null): Promise<Design> {
  const saved = await getSavedDesign(owner);
  return resolveDesign({ saved, override, template: template || undefined, isAdmin: owner.role === "admin" });
}
export { BASE_DESIGN };

// ---------------------------------------------------------------- customers
const mapCustomer = (r: R): CustomerRow => ({
  id: r.id, name: r.name, businessName: r.business_name ?? "", tags: r.tags ?? "", creditLimit: r.credit_limit == null ? null : num(r.credit_limit), paymentTermsDays: r.payment_terms_days ?? null,
  birthday: r.birthday ?? null, anniversary: r.anniversary ?? null, preferredTemplate: r.preferred_template ?? "", source: r.source ?? "bill", gstin: r.gstin, pan: r.pan, mobile: r.mobile, email: r.email, stateCode: r.state_code, billing: r.billing_address ?? "", shipping: r.shipping_address ?? "", notes: r.notes ?? "",
});
/** Autocomplete by name / mobile / GSTIN, most recently used first. */
export async function searchCustomers(owner: Owner, q: string, limit = 8): Promise<CustomerRow[]> {
  const t = q.trim();
  const rows = t
    ? await query<R>(
        `SELECT * FROM inv_customers WHERE owner_role = ? AND owner_id = ? AND is_deleted = 0 AND (name LIKE ? OR mobile LIKE ? OR gstin LIKE ?) ORDER BY (name LIKE ?) DESC, updated_at DESC LIMIT ?`,
        [owner.role, owner.id, like(t), like(t), like(t.toUpperCase()), `${t.replace(/[\\%_]/g, "")}%`, limit],
      )
    : await query<R>("SELECT * FROM inv_customers WHERE owner_role = ? AND owner_id = ? AND is_deleted = 0 ORDER BY updated_at DESC LIMIT ?", [owner.role, owner.id, limit]);
  return rows.map(mapCustomer);
}
export async function getCustomer(owner: Owner, id: number) {
  const r = await one<R>("SELECT * FROM inv_customers WHERE id = ? AND owner_role = ? AND owner_id = ? AND is_deleted = 0", [id, owner.role, owner.id]);
  return r ? mapCustomer(r) : null;
}
const BILL_TYPES = "('tax_invoice','bill_of_supply','kacha','receipt_voucher')";
export async function listCustomers(owner: Owner, o: { q?: string; tag?: string; page?: number; pageSize?: number } = {}) {
  const pageSize = o.pageSize ?? 20;
  const page = Math.max(1, o.page ?? 1);
  const w = ["c.owner_role = ?", "c.owner_id = ?", "c.is_deleted = 0"];
  const p: unknown[] = [owner.role, owner.id];
  if (o.q?.trim()) {
    w.push("(c.name LIKE ? OR c.business_name LIKE ? OR c.mobile LIKE ? OR c.gstin LIKE ? OR c.email LIKE ? OR c.tags LIKE ?)");
    const l = like(o.q.trim());
    p.push(l, l, l, like(o.q.trim().toUpperCase()), l, l);
  }
  if (o.tag) (w.push("FIND_IN_SET(?, REPLACE(c.tags, ', ', ',')) > 0"), p.push(o.tag));
  const total = Number((await one<R>(`SELECT COUNT(*) AS n FROM inv_customers c WHERE ${w.join(" AND ")}`, p))?.n ?? 0);
  const rows = await query<R>(
    `SELECT c.*, (SELECT COUNT(*) FROM inv_invoices i WHERE i.customer_id = c.id AND i.is_deleted = 0 AND i.status = 'issued') AS bills,
            (SELECT COALESCE(SUM(i.grand_total),0) FROM inv_invoices i WHERE i.customer_id = c.id AND i.is_deleted = 0 AND i.status = 'issued' AND i.doc_type IN ${BILL_TYPES}) AS billed,
            (SELECT COALESCE(SUM(i.grand_total - i.paid_amount),0) FROM inv_invoices i WHERE i.customer_id = c.id AND i.is_deleted = 0 AND i.status = 'issued' AND i.doc_type IN ${BILL_TYPES}) AS outstanding
     FROM inv_customers c WHERE ${w.join(" AND ")} ORDER BY c.name LIMIT ? OFFSET ?`,
    [...p, pageSize, (page - 1) * pageSize],
  );
  return { total, page, pageSize, rows: rows.map((r) => ({ ...mapCustomer(r), bills: Number(r.bills), billed: num(r.billed), outstanding: Math.max(0, num(r.outstanding)) })) as CustomerListRow[] };
}
/** All tags in use (for the filter chips). */
export async function customerTags(owner: Owner): Promise<string[]> {
  const rows = await query<R>("SELECT tags FROM inv_customers WHERE owner_role = ? AND owner_id = ? AND is_deleted = 0 AND tags <> ''", [owner.role, owner.id]);
  return [...new Set(rows.flatMap((r) => String(r.tags).split(",").map((t) => t.trim()).filter(Boolean)))].sort();
}
/** Groups of customers that look like the same person (same GSTIN, same mobile, or same name). */
export async function customerDuplicates(owner: Owner): Promise<CustomerRow[][]> {
  const rows = (await query<R>("SELECT * FROM inv_customers WHERE owner_role = ? AND owner_id = ? AND is_deleted = 0 ORDER BY id", [owner.role, owner.id])).map(mapCustomer);
  const groups: CustomerRow[][] = [];
  const used = new Set<number>();
  for (const key of ["gstin", "mobile", "name"] as const) {
    const m = new Map<string, CustomerRow[]>();
    for (const c of rows) {
      const k = String(c[key]).trim().toLowerCase().replace(key === "mobile" ? /\D/g : /$^/, "");
      if (k && !used.has(c.id)) m.set(k, [...(m.get(k) ?? []), c]);
    }
    for (const g of m.values()) if (g.length > 1) { groups.push(g); g.forEach((c) => used.add(c.id)); }
  }
  return groups;
}
export async function getCustomerFull(owner: Owner, id: number): Promise<CustomerFull | null> {
  const c = await getCustomer(owner, id);
  if (!c) return null;
  const a = await query<R>("SELECT id, label, address, state_code FROM inv_customer_addresses WHERE customer_id = ? AND owner_role = ? AND owner_id = ? ORDER BY id", [id, owner.role, owner.id]);
  return { ...c, addresses: a.map((r) => ({ id: r.id, label: r.label, address: r.address, stateCode: r.state_code })) };
}
/** Everything the customer page shows: money, bills, payments and orders. */
export async function getCustomerActivity(owner: Owner, c: CustomerRow) {
  const bills = await listInvoices(owner, { customerId: c.id, pageSize: 100 });
  const t = await one<R>(
    `SELECT COALESCE(SUM(CASE WHEN doc_type IN ${BILL_TYPES} THEN grand_total END),0) AS billed, COALESCE(SUM(CASE WHEN doc_type IN ${BILL_TYPES} THEN paid_amount END),0) AS paid,
            COALESCE(SUM(CASE WHEN doc_type IN ('credit_note','refund_voucher') THEN grand_total END),0) AS credits
     FROM inv_invoices WHERE owner_role = ? AND owner_id = ? AND customer_id = ? AND is_deleted = 0 AND status = 'issued'`,
    [owner.role, owner.id, c.id],
  );
  const pays = await query<R>(
    `SELECT p.id, p.amount, p.method, p.paid_on, p.reference, i.id AS invoice_id, i.invoice_no FROM inv_payments p JOIN inv_invoices i ON i.id = p.invoice_id
     WHERE i.owner_role = ? AND i.owner_id = ? AND i.customer_id = ? AND i.is_deleted = 0 ORDER BY p.paid_on DESC, p.id DESC LIMIT 30`,
    [owner.role, owner.id, c.id],
  );
  const billed = num(t?.billed), paid = num(t?.paid), credits = num(t?.credits);
  return {
    bills, billed, paid, credits, outstanding: Math.max(0, r2(billed - paid - credits)),
    payments: pays.map((r) => ({ id: r.id as number, amount: num(r.amount), method: r.method as string, paidOn: r.paid_on as string, reference: r.reference as string, invoiceId: r.invoice_id as number, invoiceNo: r.invoice_no as string | null })),
  };
}

// ---------------------------------------------------------------- products & catalog
const mapProduct = (r: R): ProductRow => ({
  id: r.id, name: r.name, description: r.description ?? "", hsn: r.hsn_sac, unit: r.unit, rate: num(r.rate), gstRate: num(r.gst_rate), cessRate: num(r.cess_rate),
  isService: !!r.is_service, catalogId: r.catalog_id ?? null, timesUsed: r.times_used,
});
const mapCatalog = (r: R): CatalogRow => ({
  id: r.id, name: r.name, category: r.category, hsn: r.hsn_sac, gstRate: num(r.gst_rate), cessRate: num(r.cess_rate), unit: r.unit, isService: !!r.is_service,
  keywords: r.keywords ?? "", rateAsOf: r.rate_as_of ?? null, verify: !!r.verify, isActive: !!r.is_active,
});

/** Autocomplete: the owner's own products first (most used first), then the default catalog. */
export async function searchProducts(owner: Owner, q: string, limit = 10): Promise<ProductSuggestion[]> {
  const t = q.trim();
  const mine = await query<R>(
    t
      ? `SELECT * FROM inv_products WHERE owner_role = ? AND owner_id = ? AND is_deleted = 0 AND (name LIKE ? OR hsn_sac LIKE ?) ORDER BY (name LIKE ?) DESC, times_used DESC, name LIMIT ?`
      : `SELECT * FROM inv_products WHERE owner_role = ? AND owner_id = ? AND is_deleted = 0 ORDER BY times_used DESC, updated_at DESC LIMIT ?`,
    t ? [owner.role, owner.id, like(t), like(t), `${t.replace(/[\\%_]/g, "")}%`, limit] : [owner.role, owner.id, limit],
  );
  const out: ProductSuggestion[] = mine.map((r) => ({ source: "mine", id: r.id, name: r.name, hsn: r.hsn_sac, unit: r.unit, rate: num(r.rate), gstRate: num(r.gst_rate), cessRate: num(r.cess_rate), isService: !!r.is_service, description: r.description }));
  if (t.length >= 2 && out.length < limit) {
    const words = t.split(/\s+/).filter(Boolean).slice(0, 4);
    const cond = words.map(() => "(name LIKE ? OR keywords LIKE ? OR category LIKE ? OR hsn_sac LIKE ?)").join(" AND ");
    const params = words.flatMap((w) => [like(w), like(w), like(w), like(w)]);
    const cat = await query<R>(
      `SELECT * FROM inv_catalog WHERE is_active = 1 AND ${cond} ORDER BY (name LIKE ?) DESC, CHAR_LENGTH(name) LIMIT ?`,
      [...params, `${t.replace(/[\\%_]/g, "")}%`, limit - out.length],
    );
    const seen = new Set(out.map((m) => m.name.toLowerCase()));
    for (const r of cat) if (!seen.has(String(r.name).toLowerCase())) out.push({ source: "catalog", id: r.id, name: r.name, hsn: r.hsn_sac, unit: r.unit, rate: 0, gstRate: num(r.gst_rate), cessRate: num(r.cess_rate), isService: !!r.is_service, category: r.category, verify: !!r.verify });
  }
  return out;
}
export async function listProducts(owner: Owner, o: { q?: string; page?: number; pageSize?: number } = {}) {
  const pageSize = o.pageSize ?? 25;
  const page = Math.max(1, o.page ?? 1);
  const w = ["owner_role = ?", "owner_id = ?", "is_deleted = 0"];
  const p: unknown[] = [owner.role, owner.id];
  if (o.q?.trim()) {
    w.push("(name LIKE ? OR hsn_sac LIKE ?)");
    p.push(like(o.q.trim()), like(o.q.trim()));
  }
  const total = Number((await one<R>(`SELECT COUNT(*) AS n FROM inv_products WHERE ${w.join(" AND ")}`, p))?.n ?? 0);
  const rows = await query<R>(`SELECT * FROM inv_products WHERE ${w.join(" AND ")} ORDER BY name LIMIT ? OFFSET ?`, [...p, pageSize, (page - 1) * pageSize]);
  return { total, page, pageSize, rows: rows.map(mapProduct) };
}
export async function listCatalog(o: { q?: string; category?: string; page?: number; pageSize?: number; includeInactive?: boolean } = {}) {
  const pageSize = o.pageSize ?? 40;
  const page = Math.max(1, o.page ?? 1);
  const w: string[] = [o.includeInactive ? "1=1" : "is_active = 1"];
  const p: unknown[] = [];
  if (o.category) {
    w.push("category = ?");
    p.push(o.category);
  }
  if (o.q?.trim()) {
    w.push("(name LIKE ? OR keywords LIKE ? OR hsn_sac LIKE ?)");
    p.push(like(o.q.trim()), like(o.q.trim()), like(o.q.trim()));
  }
  const total = Number((await one<R>(`SELECT COUNT(*) AS n FROM inv_catalog WHERE ${w.join(" AND ")}`, p))?.n ?? 0);
  const rows = await query<R>(`SELECT * FROM inv_catalog WHERE ${w.join(" AND ")} ORDER BY category, name LIMIT ? OFFSET ?`, [...p, pageSize, (page - 1) * pageSize]);
  return { total, page, pageSize, rows: rows.map(mapCatalog) };
}
export async function catalogCategories(): Promise<{ category: string; n: number }[]> {
  return (await query<R>("SELECT category, COUNT(*) AS n FROM inv_catalog WHERE is_active = 1 GROUP BY category ORDER BY category")).map((r) => ({ category: r.category, n: Number(r.n) }));
}

// ---------------------------------------------------------------- invoices
export const mapInvoice = (r: R): InvoiceRow => ({
  id: r.id, ownerRole: r.owner_role as OwnerRole, ownerId: r.owner_id, docType: r.doc_type as DocType, status: r.status, invoiceNo: r.invoice_no, fy: r.fy,
  invoiceDate: r.invoice_date, dueDate: r.due_date, customerId: r.customer_id, customerName: r.customer_name, customerGstin: r.customer_gstin, customerPan: r.customer_pan,
  customerMobile: r.customer_mobile, customerEmail: r.customer_email, customerStateCode: r.customer_state_code, billing: r.billing_address ?? "", shipping: r.shipping_address ?? "",
  placeOfSupply: r.place_of_supply, sellerStateCode: r.seller_state_code, isIntra: !!r.is_intra, reverseCharge: !!r.reverse_charge, subtotal: num(r.subtotal),
  discountTotal: num(r.discount_total), chargesTotal: num(r.charges_total), taxableTotal: num(r.taxable_total), cgstTotal: num(r.cgst_total), sgstTotal: num(r.sgst_total),
  igstTotal: num(r.igst_total), cessTotal: num(r.cess_total), roundOff: num(r.round_off), grandTotal: num(r.grand_total), paymentMethod: r.payment_method,
  paymentStatus: r.payment_status, paidAmount: num(r.paid_amount), notes: r.notes ?? "", terms: r.terms ?? "", template: r.template, refInvoiceId: r.ref_invoice_id,
  refReason: r.ref_reason, isReturned: !!r.is_returned, isDeleted: !!r.is_deleted, issuedAt: r.issued_at, createdAt: r.created_at, updatedAt: r.updated_at,
});
const mapItem = (r: R): LineCalc => ({
  kind: r.kind, name: r.name, description: r.description ?? "", hsn: r.hsn_sac, qty: num(r.qty), unit: r.unit, rate: num(r.rate), discType: r.disc_type, discValue: num(r.disc_value),
  gstRate: num(r.gst_rate), cessRate: num(r.cess_rate), productId: r.product_id, catalogId: r.catalog_id, gross: num(r.gross), discount: num(r.discount), taxable: num(r.taxable),
  cgst: num(r.cgst), sgst: num(r.sgst), igst: num(r.igst), cess: num(r.cess), total: num(r.total),
});
const mapPayment = (r: R): PaymentRow => ({ id: r.id, invoiceId: r.invoice_id, amount: num(r.amount), method: r.method, paidOn: r.paid_on, reference: r.reference, note: r.note, createdAt: r.created_at });

async function hydrate(row: R): Promise<InvoiceFull> {
  const [items, pays, ref] = await Promise.all([
    query<R>("SELECT * FROM inv_invoice_items WHERE invoice_id = ? ORDER BY sort_order, id", [row.id]),
    query<R>("SELECT * FROM inv_payments WHERE invoice_id = ? ORDER BY paid_on, id", [row.id]),
    row.ref_invoice_id ? one<R>("SELECT invoice_no FROM inv_invoices WHERE id = ?", [row.ref_invoice_id]) : Promise.resolve(null),
  ]);
  return {
    invoice: mapInvoice(row),
    items: items.map(mapItem),
    payments: pays.map(mapPayment),
    seller: parse<SellerSnapshot>(row.seller_snapshot, {} as SellerSnapshot),
    designOverride: parse<Partial<Design> | null>(row.design_override, null),
    refInvoiceNo: ref?.invoice_no ?? null,
  };
}
/** One invoice with lines + payments, only if it belongs to `owner` (trashed ones included). */
export async function getInvoice(owner: Owner, id: number): Promise<InvoiceFull | null> {
  const row = await one<R>("SELECT * FROM inv_invoices WHERE id = ? AND owner_role = ? AND owner_id = ?", [id, owner.role, owner.id]);
  return row ? hydrate(row) : null;
}
/** Public share view: returns the invoice + its owner (for the design) and counts the view. */
export async function getInvoiceByToken(token: string): Promise<(InvoiceFull & { owner: Owner }) | null> {
  if (!/^[a-f0-9]{32}$/.test(token)) return null;
  const t = await one<R>("SELECT * FROM inv_share_tokens WHERE token = ? AND is_revoked = 0", [token]);
  if (!t) return null;
  const row = await one<R>("SELECT * FROM inv_invoices WHERE id = ? AND is_deleted = 0", [t.invoice_id]);
  if (!row) return null;
  await exec("UPDATE inv_share_tokens SET views = views + 1, last_viewed_at = NOW() WHERE id = ?", [t.id]);
  return { ...(await hydrate(row)), owner: { role: row.owner_role, id: row.owner_id } };
}
export async function getShareToken(owner: Owner, invoiceId: number) {
  const r = await one<R>("SELECT token, views, last_viewed_at FROM inv_share_tokens WHERE invoice_id = ? AND owner_role = ? AND owner_id = ? AND is_revoked = 0 ORDER BY id DESC LIMIT 1", [invoiceId, owner.role, owner.id]);
  return r ? { token: String(r.token), views: Number(r.views), lastViewedAt: r.last_viewed_at as string | null } : null;
}

export type InvoiceList = { rows: InvoiceListItem[]; total: number; page: number; pageSize: number };
/** Paginated list for the owner. Used by the bills dashboard and the API. */
export async function listInvoices(owner: Owner, f: InvoiceFilters = {}): Promise<InvoiceList> {
  const pageSize = Math.min(200, f.pageSize ?? 20);
  const page = Math.max(1, f.page ?? 1);
  const w = ["owner_role = ?", "owner_id = ?", f.trash ? "is_deleted = 1" : "is_deleted = 0"];
  const p: unknown[] = [owner.role, owner.id];
  if (f.status && f.status !== "all") {
    w.push("status = ?");
    p.push(f.status);
  }
  if (f.docType) {
    w.push("doc_type = ?");
    p.push(f.docType);
  }
  if (f.customerId) {
    w.push("customer_id = ?");
    p.push(f.customerId);
  }
  if (f.paymentStatus === "overdue") w.push("status = 'issued' AND payment_status <> 'paid' AND due_date IS NOT NULL AND due_date < CURDATE()");
  else if (f.paymentStatus) {
    w.push("payment_status = ?");
    p.push(f.paymentStatus);
  }
  if (f.from) {
    w.push("invoice_date >= ?");
    p.push(f.from);
  }
  if (f.to) {
    w.push("invoice_date <= ?");
    p.push(f.to);
  }
  if (f.q?.trim()) {
    w.push("(invoice_no LIKE ? OR customer_name LIKE ? OR customer_gstin LIKE ? OR customer_mobile LIKE ?)");
    const l = like(f.q.trim());
    p.push(l, l, l, l);
  }
  const where = w.join(" AND ");
  const total = Number((await one<R>(`SELECT COUNT(*) AS n FROM inv_invoices WHERE ${where}`, p))?.n ?? 0);
  const rows = await query<R>(
    `SELECT *, (status = 'issued' AND payment_status <> 'paid' AND due_date IS NOT NULL AND due_date < CURDATE()) AS overdue
     FROM inv_invoices WHERE ${where} ORDER BY invoice_date DESC, id DESC LIMIT ? OFFSET ?`,
    [...p, pageSize, (page - 1) * pageSize],
  );
  return {
    total, page, pageSize,
    rows: rows.map((r) => {
      const i = mapInvoice(r);
      return {
        id: i.id, docType: i.docType, status: i.status, invoiceNo: i.invoiceNo, invoiceDate: i.invoiceDate, dueDate: i.dueDate, customerName: i.customerName, customerGstin: i.customerGstin,
        grandTotal: i.grandTotal, paidAmount: i.paidAmount, paymentStatus: i.paymentStatus, isReturned: i.isReturned, isDeleted: i.isDeleted, taxableTotal: i.taxableTotal,
        cgstTotal: i.cgstTotal, sgstTotal: i.sgstTotal, igstTotal: i.igstTotal, cessTotal: i.cessTotal, createdAt: i.createdAt, updatedAt: i.updatedAt, overdue: !!r.overdue,
      };
    }),
  };
}

export async function listAudit(owner: Owner, invoiceId: number, limit = 50): Promise<AuditRow[]> {
  const rows = await query<R>("SELECT * FROM inv_audit WHERE owner_role = ? AND owner_id = ? AND invoice_id = ? ORDER BY id DESC LIMIT ?", [owner.role, owner.id, invoiceId, limit]);
  return rows.map((r) => ({ id: Number(r.id), invoiceId: r.invoice_id, action: r.action, actorRole: r.actor_role, actorId: r.actor_id, summary: r.summary, detail: r.detail, createdAt: r.created_at }));
}

/** Preview of the next number for a type (not reserved). */
export async function peekNextNumber(owner: Owner, docType: DocType, fyLong: string): Promise<number> {
  const r = await one<R>("SELECT last_no FROM inv_counters WHERE owner_role = ? AND owner_id = ? AND doc_type = ? AND fy = ?", [owner.role, owner.id, docType, fyLong]);
  return Number(r?.last_no ?? 0) + 1;
}
export const docTypeLabel = (t: DocType) => DOC_TYPES[t]?.label ?? t;
export const roundMoney = r2;
