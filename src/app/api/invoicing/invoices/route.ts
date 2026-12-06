import type { NextRequest } from "next/server";
import { apiAuth, apiError, fileResponse, isRes, json, pageParams, readJson } from "@/features/invoicing/reports/api";
import { exportName, sectionsToCsv, sectionsToXls } from "@/features/invoicing/reports/export";
import { parseFilters } from "@/features/invoicing/reports/filters";
import { listBills, type BillRow } from "@/features/invoicing/reports/queries";
import type { Section } from "@/features/invoicing/reports/reportTypes";
import { saveInvoice } from "@/features/invoicing/service";
import { DOC_TYPES, type DocType } from "@/features/invoicing/types";

export const dynamic = "force-dynamic";

/** GET /api/invoicing/invoices — same filters as the All bills page (q, status, pay, ret, docType, fy, year, month, week, from, to, min, max, gstin, product, customerId, trash, sort, dir, page, size).
 *  Extra: ids=1,2,3 (only these) · format=csv|xls (download, up to 10 000 rows). */
export async function GET(req: NextRequest) {
  const c = await apiAuth(req);
  if (isRes(c)) return c;
  const url = new URL(req.url);
  const f = parseFilters(url.searchParams);
  const { page, size } = pageParams(url);
  const format = url.searchParams.get("format");
  if (format === "csv" || format === "xls") {
    const ids = new Set((url.searchParams.get("ids") ?? "").split(",").map(Number).filter((n) => n > 0));
    const { rows } = await listBills(c.scope, { ...f, page: 1 }, { limit: ids.size ? 10000 : 10000, offset: 0 });
    const list = ids.size ? rows.filter((r) => ids.has(r.id)) : rows;
    const s = billsSection(list, c.scope.kind === "all");
    const title = f.trash ? "Trashed bills" : "All bills";
    const sub = `Exported ${new Date().toLocaleString("en-GB")} · ${list.length} bills`;
    return format === "csv" ? fileResponse(sectionsToCsv(title, sub, [s]), exportName("bills", "csv"), "csv") : fileResponse(sectionsToXls(title, sub, [s]), exportName("bills", "xls"), "xls");
  }
  const r = await listBills(c.scope, { ...f, page, size });
  return json(r.rows, { page, size, total: r.total, pages: r.pages });
}

/** POST /api/invoicing/invoices — create a draft (default) or issue it ({ issue: true }). Body = invoice input (see docs). */
export async function POST(req: NextRequest) {
  const c = await apiAuth(req, "write");
  if (isRes(c)) return c;
  const body = await readJson(req);
  if (isRes(body)) return body;
  const { issue, ...input } = body as Record<string, unknown> & { issue?: boolean };
  if (!(String(input.docType ?? "tax_invoice") in DOC_TYPES)) return apiError(422, "bad_doc_type", "Unknown docType.");
  const r = await saveInvoice(c.access, { docType: "tax_invoice" satisfies DocType, ...input }, { issue: issue === true, source: "api" });
  if (!r.ok) return apiError(422, "invalid", r.error);
  return json({ id: r.id, invoiceNo: r.invoiceNo, status: r.status }, undefined, { status: 201 });
}

export function billsSection(rows: BillRow[], withOwner: boolean): Section {
  const cols: Section["columns"] = [
    ...(withOwner ? [{ label: "Owner" }] : []),
    { label: "Bill no" }, { label: "Date", kind: "date" }, { label: "Due", kind: "date" }, { label: "Customer" }, { label: "GSTIN" }, { label: "Type" }, { label: "Status" },
    { label: "Tax", kind: "money", align: "right" }, { label: "Total", kind: "money", align: "right" }, { label: "Paid", kind: "money", align: "right" }, { label: "Balance", kind: "money", align: "right" },
  ];
  const out = rows.map((r) => [
    ...(withOwner ? [r.ownerName] : []),
    r.invoiceNo ?? "(draft)", r.invoiceDate, r.dueDate ?? "", r.customerName || "Walk-in", r.customerGstin, DOC_TYPES[r.docType as DocType]?.label ?? r.docType, r.status, r.tax, r.grandTotal, r.paidAmount, r.balance,
  ]);
  const o = withOwner ? 1 : 0;
  const t = (i: number) => Math.round(out.reduce((s, r) => s + Number(r[i]), 0) * 100) / 100;
  return { id: "bills", title: "Bills", columns: cols, rows: out, totals: [...(withOwner ? [""] : []), "Total", "", "", "", "", "", "", t(7 + o), t(8 + o), t(9 + o), t(10 + o)] };
}
