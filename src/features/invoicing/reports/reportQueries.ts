import "server-only";
import { query } from "@/lib/db";
import { stateName } from "../gst";
import { r2 } from "../money";
import { DOC_TYPES, type DocType } from "../types";
import { NOTE_TYPES, REF_JOIN, REV_SIGN_SQL, resolvePeriod, scopeWhere, type Period, type Scope } from "./sql";
import type { Cell, ReportDoc, ReportId, Section } from "./reportTypes";

// Report builders. Money comes from the saved bill totals (never recomputed from rates), so reports always agree with the bills.
type Raw = Record<string, unknown>;
const n = (v: unknown) => Number(v ?? 0) || 0;
const pos = (code: unknown) => (code ? `${code} · ${stateName(String(code)) || "—"}` : "—");
const RS = `(${REV_SIGN_SQL})`;
const docLabel = (t: unknown) => DOC_TYPES[t as DocType]?.label ?? String(t);
const sum = (rows: Cell[][], i: number) => r2(rows.reduce((s, r) => s + n(r[i]), 0));

export type ReportParams = { from?: string; to?: string; fy?: string; month?: string; quarter?: string; customer?: string };

function base(scope: Scope, period: Period) {
  const s = scopeWhere(scope);
  return { sql: `${s.sql} AND i.is_deleted = 0 AND i.status = 'issued' AND i.invoice_date BETWEEN ? AND ?`, params: [...s.params, period.from, period.to] };
}

const moneyCols = (labels: string[]) => labels.map((label) => ({ label, kind: "money" as const, align: "right" as const }));

export async function buildReport(scope: Scope, id: ReportId, p: ReportParams): Promise<ReportDoc> {
  const period = resolvePeriod(p);
  const doc: ReportDoc = { id, title: "", periodLabel: period.label, from: period.from, to: period.to, kpis: [], sections: [], notes: [] };
  if (id === "gstr1") await gstr1(scope, period, doc);
  else if (id === "gstr3b") await gstr3b(scope, period, doc);
  else if (id === "liability") await liability(scope, period, doc);
  else if (id === "sales") await salesRegister(scope, period, doc);
  else if (id === "collection") await collection(scope, period, doc);
  else await ledger(scope, period, doc, p.customer ?? "");
  return doc;
}

// ---------- GSTR-1 ----------
async function gstr1(scope: Scope, period: Period, doc: ReportDoc) {
  doc.title = "GST summary (GSTR-1)";
  const b = base(scope, period);
  const T = ["Taxable", "IGST", "CGST", "SGST/UTGST", "Cess"];
  const [b2b, b2cl, b2cs, rates, states, hsn, notes, docs, tot, noHsn] = await Promise.all([
    query<Raw>(`SELECT i.customer_gstin g, i.customer_name nm, i.invoice_no no, i.invoice_date d, i.place_of_supply pos, i.reverse_charge rc, i.taxable_total t, i.igst_total ig, i.cgst_total cg, i.sgst_total sg, i.cess_total ce, i.grand_total gt
      FROM inv_invoices i WHERE ${b.sql} AND i.customer_gstin <> '' AND i.doc_type NOT IN ${NOTE_TYPES} AND i.is_returned = 0 AND i.doc_type IN ('tax_invoice','receipt_voucher') ORDER BY i.invoice_date, i.id LIMIT 3000`, b.params),
    query<Raw>(`SELECT i.customer_name nm, i.invoice_no no, i.invoice_date d, i.place_of_supply pos, i.taxable_total t, i.igst_total ig, i.grand_total gt
      FROM inv_invoices i WHERE ${b.sql} AND i.customer_gstin = '' AND i.is_intra = 0 AND i.grand_total > 250000 AND i.doc_type = 'tax_invoice' AND i.is_returned = 0 ORDER BY i.invoice_date, i.id LIMIT 1000`, b.params),
    query<Raw>(`SELECT i.place_of_supply pos, it.gst_rate r, SUM(${RS} * it.taxable) t, SUM(${RS} * it.igst) ig, SUM(${RS} * it.cgst) cg, SUM(${RS} * it.sgst) sg, SUM(${RS} * it.cess) ce
      FROM inv_invoices i ${REF_JOIN} JOIN inv_invoice_items it ON it.invoice_id = i.id
      WHERE ${b.sql} AND i.customer_gstin = '' AND i.doc_type IN ('tax_invoice','receipt_voucher','credit_note','refund_voucher') AND NOT (i.is_intra = 0 AND i.grand_total > 250000 AND i.doc_type = 'tax_invoice')
      GROUP BY i.place_of_supply, it.gst_rate HAVING t <> 0 ORDER BY i.place_of_supply, it.gst_rate`, b.params),
    query<Raw>(`SELECT it.gst_rate r, SUM(${RS} * it.taxable) t, SUM(${RS} * it.igst) ig, SUM(${RS} * it.cgst) cg, SUM(${RS} * it.sgst) sg, SUM(${RS} * it.cess) ce
      FROM inv_invoices i ${REF_JOIN} JOIN inv_invoice_items it ON it.invoice_id = i.id WHERE ${b.sql} AND i.doc_type IN ('tax_invoice','receipt_voucher','credit_note','refund_voucher') GROUP BY it.gst_rate HAVING t <> 0 ORDER BY it.gst_rate`, b.params),
    query<Raw>(`SELECT i.place_of_supply pos, COUNT(DISTINCT i.id) c, SUM(${RS} * it.taxable) t, SUM(${RS} * it.igst) ig, SUM(${RS} * it.cgst) cg, SUM(${RS} * it.sgst) sg, SUM(${RS} * it.cess) ce, SUM(${RS} * it.total) v
      FROM inv_invoices i ${REF_JOIN} JOIN inv_invoice_items it ON it.invoice_id = i.id WHERE ${b.sql} GROUP BY i.place_of_supply HAVING t <> 0 ORDER BY t DESC`, b.params),
    query<Raw>(`SELECT it.hsn_sac h, MIN(it.name) nm, it.unit u, it.gst_rate r, SUM(${RS} * it.qty) q, SUM(${RS} * it.total) v, SUM(${RS} * it.taxable) t, SUM(${RS} * it.igst) ig, SUM(${RS} * it.cgst) cg, SUM(${RS} * it.sgst) sg, SUM(${RS} * it.cess) ce
      FROM inv_invoices i ${REF_JOIN} JOIN inv_invoice_items it ON it.invoice_id = i.id WHERE ${b.sql} AND i.doc_type IN ('tax_invoice','receipt_voucher','credit_note','refund_voucher')
      GROUP BY it.hsn_sac, it.unit, it.gst_rate HAVING t <> 0 ORDER BY it.hsn_sac, it.gst_rate`, b.params),
    query<Raw>(`SELECT i.invoice_no no, i.invoice_date d, i.customer_gstin g, i.customer_name nm, ri.invoice_no rno, i.ref_reason why, i.taxable_total t, i.igst_total ig, i.cgst_total cg, i.sgst_total sg, i.cess_total ce, i.grand_total gt
      FROM inv_invoices i ${REF_JOIN} WHERE ${b.sql} AND i.doc_type IN ${NOTE_TYPES} ORDER BY i.invoice_date, i.id`, b.params),
    query<Raw>(`SELECT i.doc_type t, MIN(i.invoice_no) a, MAX(i.invoice_no) z, COUNT(*) c FROM inv_invoices i WHERE ${scopeWhere(scope).sql} AND i.is_deleted = 0 AND i.status IN ('issued','cancelled') AND i.invoice_date BETWEEN ? AND ? GROUP BY i.doc_type`, [...scopeWhere(scope).params, period.from, period.to]),
    query<Raw>(`SELECT COUNT(*) c, SUM(${RS} * i.taxable_total) t, SUM(${RS} * (i.cgst_total + i.sgst_total + i.igst_total + i.cess_total)) x, SUM(${RS} * i.grand_total) v FROM inv_invoices i ${REF_JOIN} WHERE ${b.sql}`, b.params),
    query<Raw>(`SELECT COUNT(*) c FROM inv_invoices i JOIN inv_invoice_items it ON it.invoice_id = i.id WHERE ${b.sql} AND it.hsn_sac = '' AND it.gst_rate > 0 AND i.doc_type IN ('tax_invoice','receipt_voucher')`, b.params),
  ]);
  doc.kpis = [
    { label: "Documents", value: n(tot[0]?.c), kind: "num" },
    { label: "Taxable value", value: n(tot[0]?.t), kind: "money" },
    { label: "Tax collected", value: n(tot[0]?.x), kind: "money" },
    { label: "Invoice value", value: n(tot[0]?.v), kind: "money" },
  ];
  const sec = (s: Section) => doc.sections.push(s);
  const b2bRows: Cell[][] = b2b.map((r) => [String(r.g), String(r.nm), String(r.no), String(r.d).slice(0, 10), pos(r.pos), r.rc ? "Y" : "N", n(r.t), n(r.ig), n(r.cg), n(r.sg), n(r.ce), n(r.gt)]);
  sec({ id: "b2b", title: "B2B invoices (to registered buyers)", hint: "GSTR-1 table 4", columns: [{ label: "GSTIN" }, { label: "Customer" }, { label: "Invoice no" }, { label: "Date", kind: "date" }, { label: "Place of supply" }, { label: "RCM" }, ...moneyCols([...T, "Invoice value"])], rows: b2bRows, totals: ["Total", "", "", "", "", "", ...[6, 7, 8, 9, 10, 11].map((i) => sum(b2bRows, i))] });
  const b2clRows: Cell[][] = b2cl.map((r) => [String(r.no), String(r.d).slice(0, 10), String(r.nm), pos(r.pos), n(r.t), n(r.ig), n(r.gt)]);
  sec({ id: "b2cl", title: "B2C large (inter-state, above ₹2.5 lakh)", hint: "GSTR-1 table 5", columns: [{ label: "Invoice no" }, { label: "Date", kind: "date" }, { label: "Customer" }, { label: "Place of supply" }, ...moneyCols(["Taxable", "IGST", "Invoice value"])], rows: b2clRows, totals: ["Total", "", "", "", sum(b2clRows, 4), sum(b2clRows, 5), sum(b2clRows, 6)] });
  const b2csRows: Cell[][] = b2cs.map((r) => [pos(r.pos), n(r.r), n(r.t), n(r.ig), n(r.cg), n(r.sg), n(r.ce)]);
  sec({ id: "b2cs", title: "B2C small (state and rate wise, net of credit notes)", hint: "GSTR-1 table 7", columns: [{ label: "Place of supply" }, { label: "Rate", kind: "pct", align: "right" }, ...moneyCols(T)], rows: b2csRows, totals: ["Total", "", ...[2, 3, 4, 5, 6].map((i) => sum(b2csRows, i))] });
  const rateRows: Cell[][] = rates.map((r) => [n(r.r), n(r.t), n(r.ig), n(r.cg), n(r.sg), n(r.ce), r2(n(r.ig) + n(r.cg) + n(r.sg) + n(r.ce))]);
  sec({ id: "rates", title: "Rate-wise tax", columns: [{ label: "GST rate", kind: "pct", align: "right" }, ...moneyCols([...T, "Total tax"])], rows: rateRows, totals: ["Total", ...[1, 2, 3, 4, 5, 6].map((i) => sum(rateRows, i))] });
  const stRows: Cell[][] = states.map((r) => [pos(r.pos), n(r.c), n(r.t), n(r.ig), n(r.cg), n(r.sg), n(r.ce), n(r.v)]);
  sec({ id: "states", title: "State-wise supplies", hint: "Net of credit notes", columns: [{ label: "Place of supply" }, { label: "Bills", kind: "num", align: "right" }, ...moneyCols([...T, "Value"])], rows: stRows, totals: ["Total", "", ...[2, 3, 4, 5, 6, 7].map((i) => sum(stRows, i))] });
  const hsnRows: Cell[][] = hsn.map((r) => [String(r.h) || "(missing)", String(r.nm), String(r.u), n(r.r), n(r.q), n(r.v), n(r.t), n(r.ig), n(r.cg), n(r.sg), n(r.ce)]);
  sec({ id: "hsn", title: "HSN / SAC summary", hint: "GSTR-1 table 12", columns: [{ label: "HSN / SAC" }, { label: "Description" }, { label: "Unit" }, { label: "Rate", kind: "pct", align: "right" }, { label: "Qty", kind: "num", align: "right" }, ...moneyCols(["Total value", ...T])], rows: hsnRows, totals: ["Total", "", "", "", "", ...[5, 6, 7, 8, 9, 10].map((i) => sum(hsnRows, i))] });
  const cnRows: Cell[][] = notes.map((r) => [String(r.no), String(r.d).slice(0, 10), String(r.g) || "—", String(r.nm), String(r.rno ?? "—"), String(r.why ?? ""), n(r.t), n(r.ig), n(r.cg), n(r.sg), n(r.ce), n(r.gt)]);
  sec({ id: "cdn", title: "Credit and refund notes", hint: "GSTR-1 table 9", columns: [{ label: "Note no" }, { label: "Date", kind: "date" }, { label: "GSTIN" }, { label: "Customer" }, { label: "Against invoice" }, { label: "Reason" }, ...moneyCols([...T, "Value"])], rows: cnRows, totals: ["Total", "", "", "", "", "", ...[6, 7, 8, 9, 10, 11].map((i) => sum(cnRows, i))] });
  sec({ id: "docs", title: "Documents issued", hint: "GSTR-1 table 13 (issued + cancelled)", columns: [{ label: "Document" }, { label: "From" }, { label: "To" }, { label: "Count", kind: "num", align: "right" }], rows: docs.map((r) => [docLabel(r.t), String(r.a ?? "—"), String(r.z ?? "—"), n(r.c)]) });
  doc.notes.push("Tables are built from your issued bills; returned bills and notes against them are left out, as on the dashboard.");
  if (n(noHsn[0]?.c)) doc.notes.push(`${n(noHsn[0]?.c)} taxed line(s) have no HSN/SAC — add it before filing (shown as "(missing)").`);
  doc.notes.push("This is a working summary, not a filed return. Confirm figures with your CA before filing.");
}

// ---------- GSTR-3B ----------
async function gstr3b(scope: Scope, period: Period, doc: ReportDoc) {
  doc.title = "GSTR-3B totals";
  const b = base(scope, period);
  const [taxed, nil, rcm, inter] = await Promise.all([
    query<Raw>(`SELECT SUM(${RS} * it.taxable) t, SUM(${RS} * it.igst) ig, SUM(${RS} * it.cgst) cg, SUM(${RS} * it.sgst) sg, SUM(${RS} * it.cess) ce
      FROM inv_invoices i ${REF_JOIN} JOIN inv_invoice_items it ON it.invoice_id = i.id WHERE ${b.sql} AND i.reverse_charge = 0 AND i.doc_type IN ('tax_invoice','receipt_voucher','credit_note','refund_voucher') AND (it.gst_rate > 0 OR it.cess_rate > 0)`, b.params),
    query<Raw>(`SELECT SUM(${RS} * it.taxable) t FROM inv_invoices i ${REF_JOIN} JOIN inv_invoice_items it ON it.invoice_id = i.id WHERE ${b.sql} AND it.gst_rate = 0 AND it.cess_rate = 0 AND i.doc_type IN ('tax_invoice','bill_of_supply','credit_note','refund_voucher')`, b.params),
    query<Raw>(`SELECT SUM(${RS} * i.taxable_total) t, SUM(${RS} * i.igst_total) ig, SUM(${RS} * i.cgst_total) cg, SUM(${RS} * i.sgst_total) sg, SUM(${RS} * i.cess_total) ce FROM inv_invoices i ${REF_JOIN} WHERE ${b.sql} AND i.reverse_charge = 1`, b.params),
    query<Raw>(`SELECT i.place_of_supply pos, SUM(${RS} * i.taxable_total) t, SUM(${RS} * i.igst_total) ig FROM inv_invoices i ${REF_JOIN} WHERE ${b.sql} AND i.customer_gstin = '' AND i.is_intra = 0 GROUP BY i.place_of_supply HAVING t <> 0 ORDER BY t DESC`, b.params),
  ]);
  const a = taxed[0] ?? {};
  const row = (label: string, r: Raw): Cell[] => [label, n(r.t), n(r.ig), n(r.cg), n(r.sg), n(r.ce)];
  const out: Cell[][] = [
    row("(a) Outward taxable supplies (other than zero rated, nil rated and exempt)", a),
    ["(b) Outward taxable supplies (zero rated)", 0, 0, 0, 0, 0],
    ["(c) Other outward supplies (nil rated, exempt)", n(nil[0]?.t), 0, 0, 0, 0],
    row("(info) Supplies on reverse charge — tax paid by your buyer, not you", rcm[0] ?? {}),
  ];
  doc.sections.push({ id: "t31", title: "3.1 Outward supplies", columns: [{ label: "Nature of supply" }, ...moneyCols(["Taxable value", "IGST", "CGST", "SGST/UTGST", "Cess"])], rows: out });
  const interRows: Cell[][] = inter.map((r) => [pos(r.pos), n(r.t), n(r.ig)]);
  doc.sections.push({ id: "t32", title: "3.2 Inter-state supplies to unregistered buyers", columns: [{ label: "Place of supply" }, ...moneyCols(["Taxable value", "IGST"])], rows: interRows, totals: ["Total", sum(interRows, 1), sum(interRows, 2)] });
  doc.sections.push({ id: "t4", title: "4 Eligible ITC", hint: "Not tracked here", columns: [{ label: "Details" }, ...moneyCols(["IGST", "CGST", "SGST/UTGST", "Cess"])], rows: [["ITC available — add from your purchase register", 0, 0, 0, 0]] });
  const pay: Cell[][] = [["Tax payable on outward supplies", n(a.ig), n(a.cg), n(a.sg), n(a.ce)], ["Less: ITC", 0, 0, 0, 0], ["Net tax to pay in cash", n(a.ig), n(a.cg), n(a.sg), n(a.ce)]];
  doc.sections.push({ id: "t61", title: "6.1 Payment of tax", columns: [{ label: "Description" }, ...moneyCols(["IGST", "CGST", "SGST/UTGST", "Cess"])], rows: pay });
  const total = r2(n(a.ig) + n(a.cg) + n(a.sg) + n(a.ce));
  doc.kpis = [{ label: "Taxable supplies", value: n(a.t), kind: "money" }, { label: "Tax payable", value: total, kind: "money" }, { label: "IGST", value: n(a.ig), kind: "money" }, { label: "CGST + SGST", value: r2(n(a.cg) + n(a.sg)), kind: "money" }];
  doc.notes.push("ITC from purchases is not tracked in this module, so net tax equals tax on your sales. Reduce it by your eligible ITC before paying.");
  doc.notes.push("A working summary, not a filed return. Confirm with your CA.");
}

// ---------- tax liability by month ----------
async function liability(scope: Scope, period: Period, doc: ReportDoc) {
  doc.title = "Tax liability by month";
  const b = base(scope, period);
  const rows = await query<Raw>(`SELECT DATE_FORMAT(i.invoice_date, '%Y-%m') k, COUNT(*) c, SUM(${RS} * i.taxable_total) t, SUM(${RS} * i.igst_total) ig, SUM(${RS} * i.cgst_total) cg, SUM(${RS} * i.sgst_total) sg, SUM(${RS} * i.cess_total) ce
    FROM inv_invoices i ${REF_JOIN} WHERE ${b.sql} AND i.reverse_charge = 0 AND i.doc_type IN ('tax_invoice','receipt_voucher','credit_note','refund_voucher') GROUP BY k ORDER BY k`, b.params);
  const out: Cell[][] = rows.map((r) => {
    const [y, m] = String(r.k).split("-").map(Number) as [number, number];
    return [new Date(y, m - 1, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" }), n(r.c), n(r.t), n(r.ig), n(r.cg), n(r.sg), n(r.ce), r2(n(r.ig) + n(r.cg) + n(r.sg) + n(r.ce))];
  });
  doc.sections.push({ id: "liab", title: "Monthly tax collected", columns: [{ label: "Month" }, { label: "Documents", kind: "num", align: "right" }, ...moneyCols(["Taxable", "IGST", "CGST", "SGST/UTGST", "Cess", "Total tax"])], rows: out, totals: ["Total", ...[1].map((i) => sum(out, i)), ...[2, 3, 4, 5, 6, 7].map((i) => sum(out, i))] });
  doc.kpis = [{ label: "Taxable value", value: sum(out, 2), kind: "money" }, { label: "Total tax", value: sum(out, 7), kind: "money" }, { label: "Months", value: out.length, kind: "num" }];
  doc.notes.push("Tax collected on tax invoices, net of credit notes. Reverse-charge supplies are excluded.");
}

// ---------- sales register ----------
async function salesRegister(scope: Scope, period: Period, doc: ReportDoc) {
  doc.title = "Sales register";
  const b = base(scope, period);
  const LIMIT = 5000;
  const rows = await query<Raw>(`SELECT i.invoice_date d, i.invoice_no no, i.doc_type t, i.customer_name nm, i.customer_gstin g, i.place_of_supply pos, i.taxable_total tx, i.cgst_total cg, i.sgst_total sg, i.igst_total ig, i.cess_total ce, i.round_off ro, i.grand_total gt, i.paid_amount pd, i.payment_status ps, i.is_returned rt
    FROM inv_invoices i ${REF_JOIN} WHERE ${b.sql} ORDER BY i.invoice_date, i.id LIMIT ${LIMIT}`, b.params);
  const out: Cell[][] = rows.map((r) => {
    const sign = ["credit_note", "refund_voucher"].includes(String(r.t)) ? -1 : 1;
    const f = (x: unknown) => r2(n(x) * sign);
    return [String(r.d).slice(0, 10), String(r.no), docLabel(r.t), String(r.nm) || "Walk-in", String(r.g) || "—", pos(r.pos), f(r.tx), f(r.cg), f(r.sg), f(r.ig), f(r.ce), f(r.gt), r2(n(r.gt) - n(r.pd)), r.rt ? "returned" : String(r.ps)];
  });
  doc.sections.push({
    id: "register", title: "All issued bills", truncated: rows.length >= LIMIT,
    columns: [{ label: "Date", kind: "date" }, { label: "Bill no" }, { label: "Type" }, { label: "Customer" }, { label: "GSTIN" }, { label: "Place of supply" }, ...moneyCols(["Taxable", "CGST", "SGST", "IGST", "Cess", "Total", "Balance"]), { label: "Status" }],
    rows: out, totals: ["Total", "", "", "", "", "", ...[6, 7, 8, 9, 10, 11, 12].map((i) => sum(out, i)), ""],
  });
  doc.kpis = [{ label: "Bills", value: out.length, kind: "num" }, { label: "Taxable value", value: sum(out, 6), kind: "money" }, { label: "Total", value: sum(out, 11), kind: "money" }, { label: "Balance due", value: sum(out, 12), kind: "money" }];
  doc.notes.push("Credit notes appear as negative amounts. Returned bills are listed with their original amounts and status \"returned\".");
}

// ---------- payment collection ----------
export type CollectionRow = { date: string; invoiceNo: string; customer: string; method: string; amount: number; reference: string };
async function collection(scope: Scope, period: Period, doc: ReportDoc) {
  doc.title = "Payment collection";
  const s = scopeWhere(scope);
  const [pays, billing] = await Promise.all([
    query<Raw>(`SELECT p.paid_on d, i.invoice_no no, i.customer_name nm, p.method m, p.amount a, p.reference ref FROM inv_payments p JOIN inv_invoices i ON i.id = p.invoice_id
      WHERE ${s.sql} AND i.is_deleted = 0 AND p.paid_on BETWEEN ? AND ? ORDER BY p.paid_on, p.id LIMIT 5000`, [...s.params, period.from, period.to]),
    // Bills saved as already paid (no payment rows): count the difference on the bill date so totals match the dashboard.
    query<Raw>(`SELECT i.invoice_date d, i.invoice_no no, i.customer_name nm, COALESCE(NULLIF(i.payment_method, ''), 'other') m, (i.paid_amount - COALESCE(ps.s, 0)) a
      FROM inv_invoices i LEFT JOIN (SELECT invoice_id, SUM(amount) s FROM inv_payments GROUP BY invoice_id) ps ON ps.invoice_id = i.id
      WHERE ${s.sql} AND i.is_deleted = 0 AND i.status = 'issued' AND i.doc_type NOT IN ${NOTE_TYPES} AND i.invoice_date BETWEEN ? AND ? AND i.paid_amount - COALESCE(ps.s, 0) > 0.004 ORDER BY i.invoice_date LIMIT 5000`, [...s.params, period.from, period.to]),
  ]);
  const all: CollectionRow[] = [
    ...pays.map((r) => ({ date: String(r.d).slice(0, 10), invoiceNo: String(r.no ?? ""), customer: String(r.nm || "Walk-in"), method: String(r.m), amount: n(r.a), reference: String(r.ref ?? "") })),
    ...billing.map((r) => ({ date: String(r.d).slice(0, 10), invoiceNo: String(r.no ?? ""), customer: String(r.nm || "Walk-in"), method: String(r.m), amount: n(r.a), reference: "At billing" })),
  ].sort((a, b) => a.date.localeCompare(b.date));
  const byMethod = new Map<string, { c: number; a: number }>();
  const byDay = new Map<string, number>();
  for (const r of all) {
    const m = byMethod.get(r.method) ?? { c: 0, a: 0 };
    m.c++; m.a = r2(m.a + r.amount); byMethod.set(r.method, m);
    byDay.set(r.date, r2((byDay.get(r.date) ?? 0) + r.amount));
  }
  const mRows: Cell[][] = [...byMethod.entries()].sort((a, b) => b[1].a - a[1].a).map(([m, v]) => [m, v.c, v.a]);
  doc.sections.push({ id: "by-method", title: "By method", columns: [{ label: "Method" }, { label: "Receipts", kind: "num", align: "right" }, ...moneyCols(["Amount"])], rows: mRows, totals: ["Total", sum(mRows, 1), sum(mRows, 2)] });
  const dRows: Cell[][] = [...byDay.entries()].map(([d, a]) => [d, a]);
  doc.sections.push({ id: "by-day", title: "By day", columns: [{ label: "Date", kind: "date" }, ...moneyCols(["Collected"])], rows: dRows, totals: ["Total", sum(dRows, 1)] });
  const rRows: Cell[][] = all.map((r) => [r.date, r.invoiceNo, r.customer, r.method, r.reference, r.amount]);
  doc.sections.push({ id: "receipts", title: "Every receipt", columns: [{ label: "Date", kind: "date" }, { label: "Bill no" }, { label: "Customer" }, { label: "Method" }, { label: "Reference" }, ...moneyCols(["Amount"])], rows: rRows, totals: ["Total", "", "", "", "", sum(rRows, 5)] });
  doc.kpis = [{ label: "Collected", value: sum(rRows, 5), kind: "money" }, { label: "Receipts", value: rRows.length, kind: "num" }, { label: "Days with money in", value: dRows.length, kind: "num" }];
}

// ---------- customer ledger ----------
export async function ledgerCustomers(scope: Scope): Promise<{ name: string; balance: number }[]> {
  const s = scopeWhere(scope);
  const rows = await query<Raw>(`SELECT COALESCE(NULLIF(i.customer_name, ''), 'Walk-in') nm, SUM(CASE WHEN i.is_returned = 0 AND i.doc_type NOT IN ${NOTE_TYPES} THEN i.grand_total - i.paid_amount ELSE 0 END) bal
    FROM inv_invoices i WHERE ${s.sql} AND i.is_deleted = 0 AND i.status = 'issued' GROUP BY nm ORDER BY bal DESC, nm LIMIT 300`, s.params);
  return rows.map((r) => ({ name: String(r.nm), balance: n(r.bal) }));
}

async function ledger(scope: Scope, period: Period, doc: ReportDoc, customer: string) {
  doc.title = "Customer ledger";
  if (!customer) {
    doc.notes.push("Pick a customer to see their bills, payments and running balance.");
    return;
  }
  const s = scopeWhere(scope);
  const nameCond = customer === "Walk-in" ? "(i.customer_name = '' OR i.customer_name = 'Walk-in')" : "i.customer_name = ?";
  const np = customer === "Walk-in" ? [] : [customer];
  const [inv, pays] = await Promise.all([
    query<Raw>(`SELECT i.id, i.invoice_date d, i.invoice_no no, i.doc_type t, i.grand_total gt, i.paid_amount pd, i.is_returned rt FROM inv_invoices i WHERE ${s.sql} AND i.is_deleted = 0 AND i.status = 'issued' AND ${nameCond} ORDER BY i.invoice_date, i.id LIMIT 3000`, [...s.params, ...np]),
    query<Raw>(`SELECT p.invoice_id iid, p.paid_on d, p.amount a, p.method m, p.reference ref, i.invoice_no no FROM inv_payments p JOIN inv_invoices i ON i.id = p.invoice_id WHERE ${s.sql} AND i.is_deleted = 0 AND i.status = 'issued' AND ${nameCond} ORDER BY p.paid_on, p.id`, [...s.params, ...np]),
  ]);
  type E = { d: string; ref: string; what: string; debit: number; credit: number; ord: number };
  const ev: E[] = [];
  const paidRows = new Map<number, number>();
  for (const p of pays) { paidRows.set(n(p.iid), r2((paidRows.get(n(p.iid)) ?? 0) + n(p.a))); ev.push({ d: String(p.d).slice(0, 10), ref: String(p.no ?? ""), what: `Payment received · ${p.m}${p.ref ? ` · ${p.ref}` : ""}`, debit: 0, credit: n(p.a), ord: 2 }); }
  for (const i of inv) {
    const isNote = ["credit_note", "refund_voucher"].includes(String(i.t));
    const d = String(i.d).slice(0, 10);
    ev.push({ d, ref: String(i.no ?? ""), what: docLabel(i.t), debit: isNote ? 0 : n(i.gt), credit: isNote ? n(i.gt) : 0, ord: 1 });
    if (i.rt && !isNote) ev.push({ d, ref: String(i.no ?? ""), what: "Marked returned", debit: 0, credit: n(i.gt) - n(i.pd), ord: 3 });
    const gap = r2(n(i.pd) - (paidRows.get(n(i.id)) ?? 0));
    if (!isNote && gap > 0.004) ev.push({ d, ref: String(i.no ?? ""), what: "Payment received at billing", debit: 0, credit: gap, ord: 2 });
  }
  ev.sort((a, b) => a.d.localeCompare(b.d) || a.ord - b.ord);
  let bal = 0;
  let opening = 0;
  const rows: Cell[][] = [];
  for (const e of ev) {
    bal = r2(bal + e.debit - e.credit);
    if (e.d < period.from) { opening = bal; continue; }
    if (e.d > period.to) continue;
    rows.push([e.d, e.ref, e.what, e.debit || null, e.credit || null, bal]);
  }
  const cols = [{ label: "Date", kind: "date" as const }, { label: "Ref" }, { label: "Particulars" }, ...moneyCols(["Billed", "Received", "Balance"])];
  doc.sections.push({ id: "ledger", title: `Ledger · ${customer}`, hint: `Opening balance ${opening.toFixed(2)}`, columns: cols, rows: [["", "", "Opening balance", null, null, opening], ...rows], totals: ["Total", "", "", sum(rows, 3), sum(rows, 4), bal] });
  doc.kpis = [{ label: "Billed", value: sum(rows, 3), kind: "money" }, { label: "Received", value: sum(rows, 4), kind: "money" }, { label: "Closing balance", value: bal, kind: "money" }];
  doc.notes.push(`Closing balance is what ${customer} owes you (negative means you owe them).`);
}
