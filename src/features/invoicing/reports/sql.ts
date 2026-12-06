import "server-only";
import type { Owner } from "../types";
import type { BillFilters } from "./filters";

// SQL building blocks shared by the dashboard, reports, exports and the REST API.
// Every query goes through `scopeWhere` so it is always filtered by the owner (staff "all owners" is opt-in).

export const NOTE_TYPES = "('credit_note','refund_voucher')";

/** Derived chip: cancelled > draft > returned > paid > overdue > partial > issued (unpaid). */
export const STATUS_SQL = `CASE
  WHEN i.status = 'cancelled' THEN 'cancelled'
  WHEN i.status = 'draft' THEN 'draft'
  WHEN i.is_returned = 1 THEN 'returned'
  WHEN i.payment_status = 'paid' THEN 'paid'
  WHEN i.due_date IS NOT NULL AND i.due_date < CURDATE() THEN 'overdue'
  WHEN i.payment_status = 'partial' THEN 'partial'
  ELSE 'issued' END`;

/** +1 for sales, −1 for credit notes, 0 for returned sales / notes against returned sales / drafts / cancelled. Needs `LEFT JOIN inv_invoices ri ON ri.id = i.ref_invoice_id`. */
export const REV_SIGN_SQL = `CASE
  WHEN i.status <> 'issued' OR i.is_returned = 1 THEN 0
  WHEN i.doc_type IN ${NOTE_TYPES} THEN (CASE WHEN ri.is_returned = 1 THEN 0 ELSE -1 END)
  ELSE 1 END`;
export const REF_JOIN = "LEFT JOIN inv_invoices ri ON ri.id = i.ref_invoice_id";

export const likeEsc = (s: string) => `%${s.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

export type Scope = { kind: "owner"; owner: Owner } | { kind: "all" };

export function scopeWhere(scope: Scope): { sql: string; params: unknown[] } {
  return scope.kind === "all" ? { sql: "1=1", params: [] } : { sql: "i.owner_role = ? AND i.owner_id = ?", params: [scope.owner.role, scope.owner.id] };
}

const pad = (n: number) => String(n).padStart(2, "0");

/** WHERE for "All bills". `skip` lets the outstanding / ageing panel ignore parts it does not use. */
export function billsWhere(scope: Scope, f: BillFilters, opts: { ignoreStatus?: boolean } = {}): { sql: string; params: unknown[] } {
  const s = scopeWhere(scope);
  const w: string[] = [s.sql, "i.is_deleted = ?"];
  const p: unknown[] = [...s.params, f.trash ? 1 : 0];
  if (f.q) {
    const l = likeEsc(f.q);
    w.push("(i.customer_name LIKE ? OR i.invoice_no LIKE ? OR i.customer_gstin LIKE ? OR i.customer_mobile LIKE ?)");
    p.push(l, l, l, l);
  }
  if (f.gstin) { w.push("i.customer_gstin LIKE ?"); p.push(likeEsc(f.gstin)); }
  if (f.product) { w.push("EXISTS (SELECT 1 FROM inv_invoice_items it WHERE it.invoice_id = i.id AND it.name LIKE ?)"); p.push(likeEsc(f.product)); }
  if (!opts.ignoreStatus && f.status !== "all") { w.push(`(${STATUS_SQL}) = ?`); p.push(f.status); }
  if (f.pay) { w.push("i.payment_status = ?"); p.push(f.pay); }
  if (f.ret) w.push(f.ret === "returned" ? "i.is_returned = 1" : "i.is_returned = 0");
  if (f.docType) { w.push("i.doc_type = ?"); p.push(f.docType); }
  if (f.customerId) { w.push("i.customer_id = ?"); p.push(Number(f.customerId)); }
  if (f.min) { w.push("i.grand_total >= ?"); p.push(Number(f.min)); }
  if (f.max) { w.push("i.grand_total <= ?"); p.push(Number(f.max)); }
  // period: explicit range wins, then FY, then year / month / week
  if (f.from || f.to) {
    if (f.from) { w.push("i.invoice_date >= ?"); p.push(f.from); }
    if (f.to) { w.push("i.invoice_date <= ?"); p.push(f.to); }
  } else if (f.fy) {
    const y = Number(f.fy);
    w.push("i.invoice_date >= ? AND i.invoice_date < ?");
    p.push(`${y}-04-01`, `${y + 1}-04-01`);
  } else if (f.year || f.month || f.week) {
    const y = Number(f.year || new Date().getFullYear());
    if (f.week) { w.push("YEARWEEK(i.invoice_date, 3) = ?"); p.push(y * 100 + Number(f.week)); }
    else {
      w.push("i.invoice_date >= ? AND i.invoice_date <= ?");
      if (f.month) {
        const m = Number(f.month);
        const last = new Date(y, m, 0).getDate();
        p.push(`${y}-${pad(m)}-01`, `${y}-${pad(m)}-${pad(last)}`);
      } else p.push(`${y}-01-01`, `${y}-12-31`);
    }
  }
  return { sql: w.join(" AND "), params: p };
}

export const SORT_SQL: Record<string, string> = {
  date: "i.invoice_date",
  no: "i.invoice_no",
  customer: "i.customer_name",
  amount: "i.grand_total",
  due: "i.due_date",
  balance: "(i.grand_total - i.paid_amount)",
};

/** Report period: from/to or financial year ("2026") or month ("2026-11") — always resolves to concrete dates. */
export type Period = { from: string; to: string; label: string };
export function resolvePeriod(p: { from?: string; to?: string; fy?: string; month?: string; quarter?: string }, today = new Date()): Period {
  const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  if (p.from && p.to) return { from: p.from, to: p.to, label: `${p.from} to ${p.to}` };
  if (p.month && /^\d{4}-\d{2}$/.test(p.month)) {
    const [y, m] = p.month.split("-").map(Number) as [number, number];
    return { from: `${y}-${pad(m)}-01`, to: iso(new Date(y, m, 0)), label: new Date(y, m - 1, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" }) };
  }
  const curFy = today.getMonth() >= 3 ? today.getFullYear() : today.getFullYear() - 1;
  const fy = p.fy && /^\d{4}$/.test(p.fy) ? Number(p.fy) : curFy;
  if (p.quarter && /^[1-4]$/.test(p.quarter)) {
    const q = Number(p.quarter);
    const startM = 3 + (q - 1) * 3; // Apr=3
    const start = new Date(fy, startM, 1);
    const end = new Date(fy, startM + 3, 0);
    return { from: iso(start), to: iso(end), label: `Q${q} FY ${fy}-${String((fy + 1) % 100).padStart(2, "0")}` };
  }
  return { from: `${fy}-04-01`, to: `${fy + 1}-03-31`, label: `FY ${fy}-${String((fy + 1) % 100).padStart(2, "0")}` };
}
