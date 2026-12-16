import "server-only";
import { one, query } from "@/lib/db";
import { fyOf, r2, type Owner } from "./types";

// Read helpers for the list pages. Every query filters by the owner.
const like = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
type Paged<T> = { rows: T[]; total: number; page: number; pageSize: number };
const pg = (page?: number, size = 25) => ({ page: Math.max(1, page ?? 1), pageSize: size });

// ── day book entries ─────────────────────────────────────────────────────────────────────────────────────────────────────────
export type EntryRow = {
  id: number; kind: string; entry_date: string; party_id: number | null; party_name: string | null; account_name: string | null; bank_name: string | null; to_bank_name: string | null;
  base: number; gst_rate: number; gst_amount: number; total: number; ref: string; note: string; status: string; journal_id: number | null; bill_id: number | null; created_by: string;
};
export type EntryFilters = { q?: string; kind?: string; from?: string; to?: string; bank?: number; status?: string; page?: number; pageSize?: number };
function entryWhere(owner: Owner, f: EntryFilters) {
  const w = ["e.owner_role = ?", "e.owner_id = ?"];
  const p: unknown[] = [owner.role, owner.id];
  if (f.kind) { w.push("e.kind = ?"); p.push(f.kind); }
  if (f.from) { w.push("e.entry_date >= ?"); p.push(f.from); }
  if (f.to) { w.push("e.entry_date <= ?"); p.push(f.to); }
  if (f.bank) { w.push("(e.bank_id = ? OR e.to_bank_id = ?)"); p.push(f.bank, f.bank); }
  if (f.status) { w.push("e.status = ?"); p.push(f.status); }
  if (f.q) { w.push("(e.note LIKE ? OR e.ref LIKE ? OR pa.name LIKE ? OR ac.name LIKE ?)"); const l = like(f.q); p.push(l, l, l, l); }
  return { sql: w.join(" AND "), params: p };
}
const ENTRY_FROM = `FROM sky_books_entries e LEFT JOIN sky_books_parties pa ON pa.id = e.party_id LEFT JOIN sky_books_accounts ac ON ac.id = e.account_id
  LEFT JOIN sky_books_banks bk ON bk.id = e.bank_id LEFT JOIN sky_books_banks bk2 ON bk2.id = e.to_bank_id`;
export async function listEntries(owner: Owner, f: EntryFilters = {}): Promise<Paged<EntryRow>> {
  const { page, pageSize } = pg(f.page, f.pageSize);
  const w = entryWhere(owner, f);
  const [rows, c] = await Promise.all([
    query<EntryRow>(`SELECT e.id, e.kind, DATE_FORMAT(e.entry_date,'%Y-%m-%d') AS entry_date, e.party_id, pa.name AS party_name, ac.name AS account_name, bk.name AS bank_name, bk2.name AS to_bank_name, e.base, e.gst_rate, e.gst_amount, e.total, e.ref, e.note, e.status, e.journal_id, e.bill_id, e.created_by
      ${ENTRY_FROM} WHERE ${w.sql} ORDER BY e.entry_date DESC, e.id DESC LIMIT ? OFFSET ?`, [...w.params, pageSize, (page - 1) * pageSize]),
    one<{ n: number }>(`SELECT COUNT(*) AS n ${ENTRY_FROM} WHERE ${w.sql}`, w.params),
  ]);
  return { rows, total: Number(c?.n ?? 0), page, pageSize };
}
export async function exportEntries(owner: Owner, f: EntryFilters) {
  return (await listEntries(owner, { ...f, page: 1, pageSize: 5000 })).rows;
}

// ── bills ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export type BillRow = {
  id: number; party_id: number; party_name: string; bill_no: string; bill_date: string; due_date: string | null; account_name: string; base: number; gst_amount: number; tds_section: string | null; tds_amount: number;
  total: number; paid: number; status: string; note: string; owing: number; overdue: number;
};
export async function listBills(owner: Owner, f: { q?: string; status?: string; page?: number; pageSize?: number } = {}): Promise<Paged<BillRow>> {
  const { page, pageSize } = pg(f.page, f.pageSize);
  const w = ["b.owner_role = ?", "b.owner_id = ?"];
  const p: unknown[] = [owner.role, owner.id];
  if (f.status === "due") w.push("b.status IN ('open','part')");
  else if (f.status === "overdue") w.push("b.status IN ('open','part') AND b.due_date < CURDATE()");
  else if (f.status) { w.push("b.status = ?"); p.push(f.status); }
  if (f.q) { w.push("(b.bill_no LIKE ? OR pa.name LIKE ? OR b.note LIKE ?)"); const l = like(f.q); p.push(l, l, l); }
  const from = "FROM sky_books_bills b JOIN sky_books_parties pa ON pa.id = b.party_id JOIN sky_books_accounts ac ON ac.id = b.account_id";
  const [rows, c] = await Promise.all([
    query<BillRow>(`SELECT b.id, b.party_id, pa.name AS party_name, b.bill_no, DATE_FORMAT(b.bill_date,'%Y-%m-%d') AS bill_date, DATE_FORMAT(b.due_date,'%Y-%m-%d') AS due_date, ac.name AS account_name, b.base, b.gst_amount, b.tds_section, b.tds_amount, b.total, b.paid, b.status, b.note,
      (b.total - b.tds_amount - b.paid) AS owing, (b.status IN ('open','part') AND b.due_date < CURDATE()) AS overdue ${from} WHERE ${w.join(" AND ")} ORDER BY (b.status IN ('paid','void')), b.due_date IS NULL, b.due_date, b.id DESC LIMIT ? OFFSET ?`, [...p, pageSize, (page - 1) * pageSize]),
    one<{ n: number }>(`SELECT COUNT(*) AS n ${from} WHERE ${w.join(" AND ")}`, p),
  ]);
  return { rows: rows.map((r) => ({ ...r, owing: r2(Number(r.owing)), overdue: Number(r.overdue) })), total: Number(c?.n ?? 0), page, pageSize };
}
export async function billTotals(owner: Owner) {
  const r = await one<{ owing: number | null; overdue: number | null; n: number }>(
    `SELECT SUM(total - tds_amount - paid) AS owing, SUM(CASE WHEN due_date < CURDATE() THEN total - tds_amount - paid ELSE 0 END) AS overdue, COUNT(*) AS n FROM sky_books_bills WHERE owner_role = ? AND owner_id = ? AND status IN ('open','part')`, [owner.role, owner.id]);
  return { owing: r2(Number(r?.owing ?? 0)), overdue: r2(Number(r?.overdue ?? 0)), open: Number(r?.n ?? 0) };
}

// ── parties ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export type PartyRow = { id: number; kind: string; name: string; gstin: string; mobile: string; email: string; inv_customer_id: number | null; ar: number; ap: number };
export async function listPartyBalances(owner: Owner, f: { q?: string; kind?: string; page?: number; pageSize?: number } = {}): Promise<Paged<PartyRow>> {
  const { page, pageSize } = pg(f.page, f.pageSize);
  const w = ["p.owner_role = ?", "p.owner_id = ?", "p.is_active = 1"];
  const p: unknown[] = [owner.role, owner.id];
  if (f.kind) { w.push("p.kind IN (?, 'both')"); p.push(f.kind); }
  if (f.q) { w.push("(p.name LIKE ? OR p.gstin LIKE ? OR p.mobile LIKE ? OR p.email LIKE ?)"); const l = like(f.q); p.push(l, l, l, l); }
  const rows = await query<PartyRow>(
    `SELECT p.id, p.kind, p.name, p.gstin, p.mobile, p.email, p.inv_customer_id,
       COALESCE((SELECT SUM(l.debit - l.credit) FROM sky_books_lines l JOIN sky_books_accounts a ON a.id = l.account_id AND a.subtype = 'receivable' WHERE l.party_id = p.id), 0) AS ar,
       COALESCE((SELECT SUM(l.credit - l.debit) FROM sky_books_lines l JOIN sky_books_accounts a ON a.id = l.account_id AND a.subtype = 'payable' WHERE l.party_id = p.id), 0) AS ap
     FROM sky_books_parties p WHERE ${w.join(" AND ")} ORDER BY p.name LIMIT ? OFFSET ?`, [...p, pageSize, (page - 1) * pageSize]);
  const c = await one<{ n: number }>(`SELECT COUNT(*) AS n FROM sky_books_parties p WHERE ${w.join(" AND ")}`, p);
  return { rows: rows.map((r) => ({ ...r, ar: r2(Number(r.ar)), ap: r2(Number(r.ap)) })), total: Number(c?.n ?? 0), page, pageSize };
}
export async function partyLedger(owner: Owner, partyId: number) {
  return query<{ entry_date: string; entry_no: string; memo: string; ref_text: string; sub: string; debit: number; credit: number }>(
    `SELECT DATE_FORMAT(j.entry_date,'%Y-%m-%d') AS entry_date, j.entry_no, j.memo, j.ref_text, a.subtype AS sub, l.debit, l.credit FROM sky_books_lines l JOIN sky_books_journal j ON j.id = l.journal_id
     JOIN sky_books_accounts a ON a.id = l.account_id AND a.subtype IN ('receivable','payable') WHERE j.owner_role = ? AND j.owner_id = ? AND l.party_id = ? ORDER BY j.entry_date, j.id, l.id LIMIT 1000`, [owner.role, owner.id, partyId]);
}

// ── banks ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export async function bankBalances(owner: Owner) {
  return query<{ id: number; name: string; kind: string; code: string; account_id: number; last4: string; is_default: number; is_active: number; balance: number }>(
    `SELECT b.id, b.name, b.kind, a.code, b.account_id, b.last4, b.is_default, b.is_active,
       COALESCE((SELECT SUM(l.debit - l.credit) FROM sky_books_lines l JOIN sky_books_journal j ON j.id = l.journal_id WHERE l.account_id = b.account_id), 0) AS balance
     FROM sky_books_banks b JOIN sky_books_accounts a ON a.id = b.account_id WHERE b.owner_role = ? AND b.owner_id = ? ORDER BY b.kind = 'cash' DESC, b.is_default DESC, b.id`, [owner.role, owner.id]);
}

// ── returns ledger (manual rows + invoicing credit notes + marketplace returns) ─────────────────────────────────────────────
export type LedgerReturn = { key: string; origin: "books" | "invoice" | "marketplace" | "payment" | "adrefund"; id: number; date: string; kind: string; party: string; ref: string; base: number; gst: number; total: number; status: string; reason: string; recorded: boolean; link?: string };
export async function returnsLedger(owner: Owner, f: { q?: string; from?: string; to?: string } = {}): Promise<LedgerReturn[]> {
  const out: LedgerReturn[] = [];
  const own = await query<Record<string, any>>( // eslint-disable-line @typescript-eslint/no-explicit-any
    `SELECT r.*, DATE_FORMAT(r.ret_date,'%Y-%m-%d') AS d FROM sky_books_returns r WHERE r.owner_role = ? AND r.owner_id = ? ORDER BY r.ret_date DESC, r.id DESC LIMIT 500`, [owner.role, owner.id]);
  for (const r of own) out.push({ key: `b${r.id}`, origin: "books", id: r.id, date: r.d, kind: r.kind, party: r.party_name, ref: r.ref_text, base: Number(r.base), gst: Number(r.gst_amount), total: Number(r.total), status: r.status, reason: r.reason, recorded: true });
  const notes = await query<Record<string, any>>( // eslint-disable-line @typescript-eslint/no-explicit-any
    `SELECT i.id, i.invoice_no, DATE_FORMAT(i.invoice_date,'%Y-%m-%d') AS d, i.customer_name, i.taxable_total, i.cgst_total + i.sgst_total + i.igst_total + i.cess_total AS gst, i.grand_total, i.ref_reason, i.status, ri.invoice_no AS ref_no, i.doc_type
     FROM inv_invoices i LEFT JOIN inv_invoices ri ON ri.id = i.ref_invoice_id WHERE i.owner_role = ? AND i.owner_id = ? AND i.doc_type IN ('credit_note','refund_voucher') AND i.is_deleted = 0 ORDER BY i.invoice_date DESC LIMIT 300`, [owner.role, owner.id]).catch(() => []);
  for (const n of notes) out.push({ key: `i${n.id}`, origin: "invoice", id: n.id, date: n.d, kind: n.doc_type, party: n.customer_name, ref: `${n.invoice_no ?? "Draft"}${n.ref_no ? ` against ${n.ref_no}` : ""}`, base: Number(n.taxable_total), gst: Number(n.gst), total: Number(n.grand_total), status: n.status === "issued" ? "posted" : n.status, reason: n.ref_reason, recorded: true, link: `${owner.role === "admin" ? "/admin" : "/engine"}/invoices/${n.id}` });
  if (owner.role === "entrepreneur" || owner.role === "admin") {
    const sr = await query<Record<string, any>>( // eslint-disable-line @typescript-eslint/no-explicit-any
      `SELECT s.id, s.order_id, s.product_name, s.customer_name, s.refund_amount, s.status, s.reason, DATE_FORMAT(s.created_at,'%Y-%m-%d') AS d,
        (SELECT r.id FROM sky_books_returns r WHERE r.owner_role = ? AND r.owner_id = ? AND r.source = 'seller_return' AND r.source_id = s.id LIMIT 1) AS rec
       FROM seller_returns s WHERE ${owner.role === "admin" ? "1 = 1" : "s.seller_role = 'entrepreneur' AND s.seller_id = ?"} ORDER BY s.id DESC LIMIT 200`, owner.role === "admin" ? [owner.role, owner.id] : [owner.role, owner.id, owner.id]).catch(() => []);
    for (const s of sr) out.push({ key: `m${s.id}`, origin: "marketplace", id: s.id, date: s.d, kind: "marketplace_return", party: s.customer_name ?? "", ref: `Order #${s.order_id} · ${s.product_name ?? ""}`.slice(0, 80), base: Number(s.refund_amount), gst: 0, total: Number(s.refund_amount), status: s.status, reason: s.reason, recorded: !!s.rec });
  }
  const q = f.q?.trim().toLowerCase();
  return out.filter((r) => (!q || `${r.party} ${r.ref} ${r.reason}`.toLowerCase().includes(q)) && (!f.from || r.date >= f.from) && (!f.to || r.date <= f.to)).sort((a, b) => b.date.localeCompare(a.date));
}

// ── TDS ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export type TdsRow = { id: number; direction: string; party_name: string; pan: string; section: string; txn_date: string; amount_paid: number; rate: number; tds_amount: number; bill_id: number | null; fy: number; quarter: string; deposited_on: string | null; challan_no: string; cert_no: string; status: string; note: string };
export async function listTds(owner: Owner, f: { fy?: number; direction?: string; status?: string; quarter?: string } = {}): Promise<TdsRow[]> {
  const w = ["owner_role = ?", "owner_id = ?"];
  const p: unknown[] = [owner.role, owner.id];
  if (f.fy) { w.push("fy = ?"); p.push(f.fy); }
  if (f.direction) { w.push("direction = ?"); p.push(f.direction); }
  if (f.status) { w.push("status = ?"); p.push(f.status); }
  if (f.quarter) { w.push("quarter = ?"); p.push(f.quarter); }
  return query<TdsRow>(`SELECT id, direction, party_name, pan, section, DATE_FORMAT(txn_date,'%Y-%m-%d') AS txn_date, amount_paid, rate, tds_amount, bill_id, fy, quarter, DATE_FORMAT(deposited_on,'%Y-%m-%d') AS deposited_on, challan_no, cert_no, status, note FROM sky_books_tds WHERE ${w.join(" AND ")} AND status <> 'void' ORDER BY txn_date DESC, id DESC LIMIT 1000`, p);
}

// ── journal ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export type JournalRow = { id: number; entry_no: string; entry_date: string; memo: string; source: string; total: number; reversed_by: number | null; reverses_id: number | null; is_closing: number; created_by: string };
export async function listJournal(owner: Owner, f: { q?: string; source?: string; page?: number; pageSize?: number } = {}): Promise<Paged<JournalRow>> {
  const { page, pageSize } = pg(f.page, f.pageSize ?? 30);
  const w = ["owner_role = ?", "owner_id = ?"];
  const p: unknown[] = [owner.role, owner.id];
  if (f.source) { w.push("source = ?"); p.push(f.source); }
  if (f.q) { w.push("(memo LIKE ? OR ref_text LIKE ? OR entry_no LIKE ?)"); const l = like(f.q); p.push(l, l, l); }
  const [rows, c] = await Promise.all([
    query<JournalRow>(`SELECT id, entry_no, DATE_FORMAT(entry_date,'%Y-%m-%d') AS entry_date, memo, source, total, reversed_by, reverses_id, is_closing, created_by FROM sky_books_journal WHERE ${w.join(" AND ")} ORDER BY entry_date DESC, id DESC LIMIT ? OFFSET ?`, [...p, pageSize, (page - 1) * pageSize]),
    one<{ n: number }>(`SELECT COUNT(*) AS n FROM sky_books_journal WHERE ${w.join(" AND ")}`, p),
  ]);
  return { rows, total: Number(c?.n ?? 0), page, pageSize };
}
export async function journalLines(owner: Owner, journalId: number) {
  return query<{ code: string; name: string; debit: number; credit: number; party: string | null }>(
    `SELECT a.code, a.name, l.debit, l.credit, p.name AS party FROM sky_books_lines l JOIN sky_books_journal j ON j.id = l.journal_id JOIN sky_books_accounts a ON a.id = l.account_id LEFT JOIN sky_books_parties p ON p.id = l.party_id
     WHERE l.journal_id = ? AND j.owner_role = ? AND j.owner_id = ? ORDER BY l.id`, [journalId, owner.role, owner.id]);
}

// ── saved statements ─────────────────────────────────────────────────────────────────────────────────────────────────────────
export async function listStatements(owner: Owner) {
  return query<{ id: number; kind: string; label: string; from_date: string | null; to_date: string; is_final: number; created_by: string; created_at: string }>(
    `SELECT id, kind, label, DATE_FORMAT(from_date,'%Y-%m-%d') AS from_date, DATE_FORMAT(to_date,'%Y-%m-%d') AS to_date, is_final, created_by, created_at FROM sky_books_statements WHERE owner_role = ? AND owner_id = ? ORDER BY id DESC LIMIT 60`, [owner.role, owner.id]);
}
export async function getStatement(owner: Owner, id: number) {
  return one<{ id: number; kind: string; label: string; payload: string; to_date: string; is_final: number; created_at: string }>("SELECT id, kind, label, payload, DATE_FORMAT(to_date,'%Y-%m-%d') AS to_date, is_final, created_at FROM sky_books_statements WHERE id = ? AND owner_role = ? AND owner_id = ?", [id, owner.role, owner.id]);
}

/** How many entries/parties exist - used to show the "set up your books" prompts. */
export async function setupState(owner: Owner) {
  const r = await one<{ j: number; o: number }>(
    `SELECT (SELECT COUNT(*) FROM sky_books_journal WHERE owner_role = ? AND owner_id = ?) AS j, (SELECT COUNT(*) FROM sky_books_journal WHERE owner_role = ? AND owner_id = ? AND post_key = 'opening') AS o`, [owner.role, owner.id, owner.role, owner.id]);
  return { entries: Number(r?.j ?? 0), hasOpening: Number(r?.o ?? 0) > 0 };
}
void fyOf;
