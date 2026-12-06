import type { NextRequest } from "next/server";
import { query, one } from "@/lib/db";
import { apiAuth, apiError, isRes, json, pageParams, readJson } from "@/features/invoicing/reports/api";
import { scopeWhere } from "@/features/invoicing/reports/sql";
import { addPayment } from "@/features/invoicing/service";

export const dynamic = "force-dynamic";

/** GET /api/invoicing/payments?invoiceId=&from=&to=&page=&size= — receipts, newest first. */
export async function GET(req: NextRequest) {
  const c = await apiAuth(req);
  if (isRes(c)) return c;
  const url = new URL(req.url);
  const { page, size } = pageParams(url);
  const s = scopeWhere(c.scope);
  const w = [s.sql, "i.is_deleted = 0"];
  const p: unknown[] = [...s.params];
  const invoiceId = Number(url.searchParams.get("invoiceId"));
  if (invoiceId > 0) { w.push("p.invoice_id = ?"); p.push(invoiceId); }
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) { w.push("p.paid_on >= ?"); p.push(from); }
  if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) { w.push("p.paid_on <= ?"); p.push(to); }
  const where = w.join(" AND ");
  const [rows, cnt] = await Promise.all([
    query(`SELECT p.id, p.invoice_id AS invoiceId, i.invoice_no AS invoiceNo, i.customer_name AS customerName, p.amount, p.method, p.paid_on AS paidOn, p.reference, p.note, p.created_at AS createdAt
      FROM inv_payments p JOIN inv_invoices i ON i.id = p.invoice_id WHERE ${where} ORDER BY p.paid_on DESC, p.id DESC LIMIT ? OFFSET ?`, [...p, size, (page - 1) * size]),
    one<{ c: number }>(`SELECT COUNT(*) AS c FROM inv_payments p JOIN inv_invoices i ON i.id = p.invoice_id WHERE ${where}`, p),
  ]);
  const total = Number(cnt?.c ?? 0);
  return json(rows, { page, size, total, pages: Math.max(1, Math.ceil(total / size)) });
}

/** POST /api/invoicing/payments { invoiceId, amount, method, paidOn, reference?, note? } — partial payments welcome. */
export async function POST(req: NextRequest) {
  const c = await apiAuth(req, "write");
  if (isRes(c)) return c;
  const body = await readJson(req);
  if (isRes(body)) return body;
  const r = await addPayment(c.access, body);
  if (!r.ok) return apiError(422, "invalid", r.error);
  return json({ recorded: true }, undefined, { status: 201 });
}
