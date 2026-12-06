import "server-only";
import { query, one } from "@/lib/db";
import type { Owner } from "../types";
import type { BillFilters, BillStatus } from "./filters";
import { billsWhere, NOTE_TYPES, REF_JOIN, REV_SIGN_SQL, scopeWhere, SORT_SQL, STATUS_SQL, type Scope } from "./sql";

// Reads for "All bills": KPIs, charts, table, ageing, presets. All filtered by the scope (owner) first.

export type BillRow = {
  id: number;
  ownerRole: string;
  ownerId: number;
  ownerName: string;
  docType: string;
  status: BillStatus;
  invoiceNo: string | null;
  invoiceDate: string;
  dueDate: string | null;
  customerName: string;
  customerGstin: string;
  customerMobile: string;
  customerEmail: string;
  grandTotal: number;
  paidAmount: number;
  balance: number;
  tax: number;
  paymentStatus: "pending" | "partial" | "paid";
  paymentMethod: string;
  isReturned: boolean;
  isDeleted: boolean;
  refInvoiceId: number | null;
  daysOverdue: number;
  reminders: number;
  lastReminderAt: string | null;
};

const n = (v: unknown) => Number(v ?? 0) || 0;
const OWNER_NAME = `CASE WHEN i.owner_role = 'admin' THEN 'Sky Brand' ELSE COALESCE(NULLIF(e.business_name,''), NULLIF(e.name,''), CONCAT(i.owner_role, ' #', i.owner_id)) END`;
const OWNER_JOIN = "LEFT JOIN eb_vendor_list e ON i.owner_role = 'entrepreneur' AND e.id = i.owner_id";

type Raw = Record<string, unknown>;
const mapRow = (r: Raw): BillRow => ({
  id: n(r.id),
  ownerRole: String(r.owner_role),
  ownerId: n(r.owner_id),
  ownerName: String(r.owner_name ?? ""),
  docType: String(r.doc_type),
  status: String(r.eff_status) as BillStatus,
  invoiceNo: (r.invoice_no as string | null) ?? null,
  invoiceDate: String(r.invoice_date).slice(0, 10),
  dueDate: r.due_date ? String(r.due_date).slice(0, 10) : null,
  customerName: String(r.customer_name ?? ""),
  customerGstin: String(r.customer_gstin ?? ""),
  customerMobile: String(r.customer_mobile ?? ""),
  customerEmail: String(r.customer_email ?? ""),
  grandTotal: n(r.grand_total),
  paidAmount: n(r.paid_amount),
  balance: Math.max(0, Math.round((n(r.grand_total) - n(r.paid_amount)) * 100) / 100),
  tax: n(r.cgst_total) + n(r.sgst_total) + n(r.igst_total) + n(r.cess_total),
  paymentStatus: r.payment_status as BillRow["paymentStatus"],
  paymentMethod: String(r.payment_method ?? ""),
  isReturned: Boolean(r.is_returned),
  isDeleted: Boolean(r.is_deleted),
  refInvoiceId: r.ref_invoice_id ? n(r.ref_invoice_id) : null,
  daysOverdue: Math.max(0, n(r.days_overdue)),
  reminders: n(r.reminders),
  lastReminderAt: r.last_reminder ? String(r.last_reminder) : null,
});

const ROW_COLS = `i.id, i.owner_role, i.owner_id, ${OWNER_NAME} AS owner_name, i.doc_type, (${STATUS_SQL}) AS eff_status, i.invoice_no, i.invoice_date, i.due_date,
  i.customer_name, i.customer_gstin, i.customer_mobile, i.customer_email, i.grand_total, i.paid_amount, i.cgst_total, i.sgst_total, i.igst_total, i.cess_total,
  i.payment_status, i.payment_method, i.is_returned, i.is_deleted, i.ref_invoice_id,
  CASE WHEN i.due_date IS NOT NULL AND i.payment_status <> 'paid' THEN DATEDIFF(CURDATE(), i.due_date) ELSE 0 END AS days_overdue,
  (SELECT COUNT(*) FROM inv_reminders r WHERE r.invoice_id = i.id) AS reminders,
  (SELECT MAX(r.created_at) FROM inv_reminders r WHERE r.invoice_id = i.id) AS last_reminder`;

export async function listBills(scope: Scope, f: BillFilters, opts: { limit?: number; offset?: number } = {}): Promise<{ rows: BillRow[]; total: number; pages: number }> {
  const w = billsWhere(scope, f);
  const size = opts.limit ?? f.size;
  const offset = opts.offset ?? (f.page - 1) * f.size;
  const sortCol = SORT_SQL[f.sort] ?? SORT_SQL.date!;
  const dir = f.dir === "asc" ? "ASC" : "DESC";
  const [rows, cnt] = await Promise.all([
    query<Raw>(`SELECT ${ROW_COLS} FROM inv_invoices i ${OWNER_JOIN} WHERE ${w.sql} ORDER BY ${sortCol} ${dir}, i.id DESC LIMIT ? OFFSET ?`, [...w.params, size, offset]),
    one<{ c: number }>(`SELECT COUNT(*) AS c FROM inv_invoices i WHERE ${w.sql}`, w.params),
  ]);
  const total = n(cnt?.c);
  return { rows: rows.map(mapRow), total, pages: Math.max(1, Math.ceil(total / f.size)) };
}

export async function getBillRow(scope: Scope, id: number): Promise<BillRow | null> {
  const s = scopeWhere(scope);
  const r = await one<Raw>(`SELECT ${ROW_COLS} FROM inv_invoices i ${OWNER_JOIN} WHERE i.id = ? AND ${s.sql}`, [id, ...s.params]);
  return r ? mapRow(r) : null;
}

// ---------- KPIs ----------
export type Kpis = {
  count: number; drafts: number; revenue: number; gst: number; taxable: number; paid: number;
  pending: number; pendingCount: number; overdue: number; overdueCount: number; returned: number; returnedCount: number;
};
const SALES_OK = `i.status = 'issued' AND i.is_returned = 0 AND i.doc_type NOT IN ${NOTE_TYPES}`;

export async function dashboardKpis(scope: Scope, f: BillFilters): Promise<Kpis> {
  const w = billsWhere(scope, f);
  const r = await one<Raw>(
    `SELECT
       SUM(i.status = 'issued') AS cnt, SUM(i.status = 'draft') AS drafts,
       COALESCE(SUM((${REV_SIGN_SQL}) * i.grand_total), 0) AS revenue,
       COALESCE(SUM((${REV_SIGN_SQL}) * (i.cgst_total + i.sgst_total + i.igst_total + i.cess_total)), 0) AS gst,
       COALESCE(SUM((${REV_SIGN_SQL}) * i.taxable_total), 0) AS taxable,
       COALESCE(SUM(CASE WHEN ${SALES_OK} THEN i.paid_amount ELSE 0 END), 0) AS paid,
       COALESCE(SUM(CASE WHEN ${SALES_OK} AND i.payment_status <> 'paid' THEN i.grand_total - i.paid_amount ELSE 0 END), 0) AS pending,
       SUM(${SALES_OK} AND i.payment_status <> 'paid') AS pending_n,
       COALESCE(SUM(CASE WHEN ${SALES_OK} AND i.payment_status <> 'paid' AND i.due_date < CURDATE() THEN i.grand_total - i.paid_amount ELSE 0 END), 0) AS overdue,
       SUM(${SALES_OK} AND i.payment_status <> 'paid' AND i.due_date < CURDATE()) AS overdue_n,
       COALESCE(SUM(CASE WHEN i.status = 'issued' AND (i.is_returned = 1 OR i.doc_type IN ${NOTE_TYPES}) THEN i.grand_total ELSE 0 END), 0) AS returned,
       SUM(i.status = 'issued' AND (i.is_returned = 1 OR i.doc_type IN ${NOTE_TYPES})) AS returned_n
     FROM inv_invoices i ${REF_JOIN} WHERE ${w.sql}`,
    w.params,
  );
  return {
    count: n(r?.cnt), drafts: n(r?.drafts), revenue: n(r?.revenue), gst: n(r?.gst), taxable: n(r?.taxable), paid: n(r?.paid),
    pending: n(r?.pending), pendingCount: n(r?.pending_n), overdue: n(r?.overdue), overdueCount: n(r?.overdue_n), returned: n(r?.returned), returnedCount: n(r?.returned_n),
  };
}

// ---------- charts ----------
export type Point = { key: string; label: string; value: number; extra?: number };
export type Charts = {
  monthly: Point[]; weekly: Point[]; methods: Point[]; types: Point[]; gstRates: Point[]; topProducts: Point[]; topCustomers: Point[];
};
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const pad2 = (x: number) => String(x).padStart(2, "0");
const isoDate = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

export async function dashboardCharts(scope: Scope, f: BillFilters): Promise<Charts> {
  const w = billsWhere(scope, f);
  const RS = `(${REV_SIGN_SQL})`;
  const [monthly, weekly, methods, types, rates, prods, custs] = await Promise.all([
    query<Raw>(`SELECT DATE_FORMAT(i.invoice_date, '%Y-%m') AS k, SUM(${RS} * i.grand_total) AS v, SUM(${RS} * (i.cgst_total + i.sgst_total + i.igst_total + i.cess_total)) AS g
      FROM inv_invoices i ${REF_JOIN} WHERE ${w.sql} GROUP BY k ORDER BY k DESC LIMIT 12`, w.params),
    query<Raw>(`SELECT DATE_FORMAT(DATE_SUB(i.invoice_date, INTERVAL WEEKDAY(i.invoice_date) DAY), '%Y-%m-%d') AS k, SUM(${RS} * i.grand_total) AS v
      FROM inv_invoices i ${REF_JOIN} WHERE ${w.sql} GROUP BY k ORDER BY k DESC LIMIT 12`, w.params),
    query<Raw>(`SELECT COALESCE(NULLIF(i.payment_method, ''), 'other') AS k, SUM(i.paid_amount) AS v FROM inv_invoices i
      WHERE ${w.sql} AND ${SALES_OK} AND i.paid_amount > 0 GROUP BY k ORDER BY v DESC LIMIT 8`, w.params),
    query<Raw>(`SELECT i.doc_type AS k, SUM(i.grand_total) AS v, COUNT(*) AS c FROM inv_invoices i
      WHERE ${w.sql} AND i.status = 'issued' GROUP BY k ORDER BY v DESC`, w.params),
    query<Raw>(`SELECT it.gst_rate AS k, SUM(${RS} * (it.cgst + it.sgst + it.igst + it.cess)) AS v, SUM(${RS} * it.taxable) AS t
      FROM inv_invoices i ${REF_JOIN} JOIN inv_invoice_items it ON it.invoice_id = i.id WHERE ${w.sql} GROUP BY it.gst_rate HAVING t <> 0 ORDER BY it.gst_rate`, w.params),
    query<Raw>(`SELECT it.name AS k, SUM(${RS} * it.total) AS v, SUM(${RS} * it.qty) AS q
      FROM inv_invoices i ${REF_JOIN} JOIN inv_invoice_items it ON it.invoice_id = i.id WHERE ${w.sql} AND it.kind = 'item' GROUP BY it.name HAVING v > 0 ORDER BY v DESC LIMIT 6`, w.params),
    query<Raw>(`SELECT COALESCE(NULLIF(i.customer_name, ''), 'Walk-in') AS k, SUM(${RS} * i.grand_total) AS v, COUNT(*) AS c
      FROM inv_invoices i ${REF_JOIN} WHERE ${w.sql} GROUP BY k HAVING v > 0 ORDER BY v DESC LIMIT 6`, w.params),
  ]);

  // Fill gaps so the bars keep an even rhythm: 12 months / 12 weeks ending at the latest bucket (or now).
  const mMap = new Map(monthly.map((r) => [String(r.k), r]));
  const lastM = monthly.length ? String(monthly[0]!.k) : `${new Date().getFullYear()}-${pad2(new Date().getMonth() + 1)}`;
  const [ly, lm] = lastM.split("-").map(Number) as [number, number];
  const monthlyOut: Point[] = [];
  for (let k = 11; k >= 0; k--) {
    const d = new Date(ly, lm - 1 - k, 1);
    const key = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
    const r = mMap.get(key);
    monthlyOut.push({ key, label: `${MONTHS[d.getMonth()]}${d.getMonth() === 0 || k === 11 ? ` ’${String(d.getFullYear()).slice(2)}` : ""}`, value: n(r?.v), extra: n(r?.g) });
  }
  const wMap = new Map(weekly.map((r) => [String(r.k), n(r.v)]));
  const lastW = weekly.length ? new Date(`${String(weekly[0]!.k)}T00:00:00`) : (() => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; })();
  const weeklyOut: Point[] = [];
  for (let k = 11; k >= 0; k--) {
    const d = new Date(lastW);
    d.setDate(d.getDate() - k * 7);
    const key = isoDate(d);
    weeklyOut.push({ key, label: `${d.getDate()} ${MONTHS[d.getMonth()]}`, value: wMap.get(key) ?? 0 });
  }
  return {
    monthly: monthlyOut,
    weekly: weeklyOut,
    methods: methods.map((r) => ({ key: String(r.k), label: String(r.k), value: n(r.v) })),
    types: types.map((r) => ({ key: String(r.k), label: String(r.k), value: n(r.v), extra: n(r.c) })),
    gstRates: rates.map((r) => ({ key: String(r.k), label: `${Number(r.k)}%`, value: n(r.v), extra: n(r.t) })),
    topProducts: prods.map((r) => ({ key: String(r.k), label: String(r.k), value: n(r.v), extra: n(r.q) })),
    topCustomers: custs.map((r) => ({ key: String(r.k), label: String(r.k), value: n(r.v), extra: n(r.c) })),
  };
}

// ---------- outstanding by customer + ageing ----------
export type AgeingRow = { customerId: number | null; name: string; mobile: string; email: string; bills: number; total: number; b0: number; b31: number; b61: number; b90: number; oldestDays: number };
export async function outstandingAgeing(scope: Scope, limit = 30): Promise<AgeingRow[]> {
  const s = scopeWhere(scope);
  const bal = "(i.grand_total - i.paid_amount)";
  const d = "DATEDIFF(CURDATE(), COALESCE(i.due_date, i.invoice_date))";
  const rows = await query<Raw>(
    `SELECT i.customer_id AS cid, COALESCE(NULLIF(i.customer_name, ''), 'Walk-in') AS name, MAX(i.customer_mobile) AS mobile, MAX(i.customer_email) AS email, COUNT(*) AS bills,
       SUM(${bal}) AS total,
       SUM(CASE WHEN ${d} <= 30 THEN ${bal} ELSE 0 END) AS b0,
       SUM(CASE WHEN ${d} BETWEEN 31 AND 60 THEN ${bal} ELSE 0 END) AS b31,
       SUM(CASE WHEN ${d} BETWEEN 61 AND 90 THEN ${bal} ELSE 0 END) AS b61,
       SUM(CASE WHEN ${d} > 90 THEN ${bal} ELSE 0 END) AS b90,
       MAX(${d}) AS oldest
     FROM inv_invoices i WHERE ${s.sql} AND ${SALES_OK} AND i.is_deleted = 0 AND i.payment_status <> 'paid'
     GROUP BY i.customer_id, name ORDER BY total DESC LIMIT ?`,
    [...s.params, limit],
  );
  return rows.map((r) => ({
    customerId: r.cid ? n(r.cid) : null, name: String(r.name), mobile: String(r.mobile ?? ""), email: String(r.email ?? ""), bills: n(r.bills),
    total: n(r.total), b0: n(r.b0), b31: n(r.b31), b61: n(r.b61), b90: n(r.b90), oldestDays: Math.max(0, n(r.oldest)),
  }));
}

export async function trashCount(scope: Scope): Promise<number> {
  const s = scopeWhere(scope);
  const r = await one<{ c: number }>(`SELECT COUNT(*) AS c FROM inv_invoices i WHERE ${s.sql} AND i.is_deleted = 1`, s.params);
  return n(r?.c);
}

// ---------- saved presets ----------
export type Preset = { id: number; name: string; query: string };
export async function listPresets(owner: Owner): Promise<Preset[]> {
  const rows = await query<Raw>("SELECT id, name, `query` FROM inv_filter_presets WHERE owner_role = ? AND owner_id = ? ORDER BY id DESC LIMIT 30", [owner.role, owner.id]);
  return rows.map((r) => ({ id: n(r.id), name: String(r.name), query: String(r.query ?? "") }));
}

/** Years that have bills — fills the Year dropdown. */
export async function invoiceYears(scope: Scope): Promise<number[]> {
  const s = scopeWhere(scope);
  const rows = await query<Raw>(`SELECT DISTINCT YEAR(i.invoice_date) AS y FROM inv_invoices i WHERE ${s.sql} ORDER BY y DESC LIMIT 12`, s.params);
  const ys = rows.map((r) => n(r.y));
  const cur = new Date().getFullYear();
  return ys.includes(cur) ? ys : [cur, ...ys];
}

export type QuickHit = { id: number; invoiceNo: string | null; customerName: string; grandTotal: number; status: BillStatus; invoiceDate: string };
export async function quickSearchBills(scope: Scope, q: string): Promise<QuickHit[]> {
  const f = { ...(await import("./filters")).DEFAULT_FILTERS, q };
  const { rows } = await listBills(scope, f, { limit: 8, offset: 0 });
  return rows.map((r) => ({ id: r.id, invoiceNo: r.invoiceNo, customerName: r.customerName, grandTotal: r.grandTotal, status: r.status, invoiceDate: r.invoiceDate }));
}
