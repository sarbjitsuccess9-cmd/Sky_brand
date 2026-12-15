import "server-only";
import type { PoolConnection } from "mysql2/promise";
import { exec, one, query, transaction } from "@/lib/db";
import { fyOf, isDate, r2, todayISO, type AcctType, type Owner } from "./types";

/**
 * Core of the books: settings, chart of accounts, banks and the journal. Everything that changes a number goes through `postJournal`
 * (balanced, lock-date aware, idempotent by post_key). Entries are never edited: a mistake is reversed with `reverseJournal`.
 */
export class BooksError extends Error {}

export type Settings = {
  id: number; owner_role: string; owner_id: number; business_name: string; entity_type: string; pan: string; gstin: string; gst_registered: number;
  gst_filing: "monthly" | "quarterly"; state_code: string; tds_deductor: number; audit_applicable: number; presumptive: "none" | "44AD" | "44ADA";
  tax_regime: "new" | "old"; lock_date: string | null; books_start: string | null; next_entry_no: number; company_id: number | null; seeded: number;
};
export type Account = { id: number; code: string; name: string; type: AcctType; subtype: string; sys_key: string | null; is_system: number; is_active: number };
export type Bank = { id: number; name: string; kind: string; account_id: number; last4: string; is_default: number; is_active: number };

type Db = PoolConnection | undefined;

/** First visit: creates the settings row, copies the chart of accounts, adds a cash book and a bank account. Safe to call on every request (one cheap query once set up). */
export async function ensureBooks(owner: Owner): Promise<Settings> {
  const have = await one<Settings>("SELECT * FROM sky_books_settings WHERE owner_role = ? AND owner_id = ?", [owner.role, owner.id]);
  if (have?.seeded) return have;
  if (!have) {
    const pre = await prefill(owner);
    await exec(
      `INSERT IGNORE INTO sky_books_settings (owner_role, owner_id, business_name, entity_type, pan, gstin, gst_registered, state_code, company_id) VALUES (?,?,?,?,?,?,?,?,?)`,
      [owner.role, owner.id, pre.business_name, pre.entity_type, pre.pan, pre.gstin, pre.gst_registered, pre.state_code, pre.company_id],
    );
  }
  await exec(
    `INSERT IGNORE INTO sky_books_accounts (owner_role, owner_id, code, name, type, subtype, sys_key, is_system)
     SELECT ?, ?, t.code, t.name, t.type, t.subtype, t.sys_key, 1 FROM sky_books_coa_template t WHERE t.scope IN ('all', ?)`,
    [owner.role, owner.id, owner.role === "admin" ? "admin" : "member"],
  );
  const accts = await accountMap(owner);
  const cash = accts.get("cash");
  const bank = accts.get("bank_default");
  if (cash && !(await one("SELECT id FROM sky_books_banks WHERE owner_role = ? AND owner_id = ? AND account_id = ?", [owner.role, owner.id, cash.id])))
    await exec("INSERT INTO sky_books_banks (owner_role, owner_id, name, kind, account_id, is_default) VALUES (?,?,?,?,?,0)", [owner.role, owner.id, "Cash in hand", "cash", cash.id]);
  if (bank && !(await one("SELECT id FROM sky_books_banks WHERE owner_role = ? AND owner_id = ? AND account_id = ?", [owner.role, owner.id, bank.id])))
    await exec("INSERT INTO sky_books_banks (owner_role, owner_id, name, kind, account_id, is_default) VALUES (?,?,?,?,?,1)", [owner.role, owner.id, owner.role === "admin" ? "Main bank account" : "Bank account", "bank", bank.id]);
  await exec("UPDATE sky_books_settings SET seeded = 1 WHERE owner_role = ? AND owner_id = ?", [owner.role, owner.id]);
  return (await one<Settings>("SELECT * FROM sky_books_settings WHERE owner_role = ? AND owner_id = ?", [owner.role, owner.id]))!;
}

async function prefill(owner: Owner) {
  const blank = { business_name: "", entity_type: "proprietor", pan: "", gstin: "", gst_registered: 0, state_code: "", company_id: null as number | null };
  try {
    if (owner.role === "admin") {
      const c = await one<{ id: number; legal_name: string; trade_name: string | null; pan: string | null }>("SELECT id, legal_name, trade_name, pan FROM sky_companies WHERE is_active = 1 ORDER BY id LIMIT 1");
      if (!c) return { ...blank, business_name: "Sky Brand", entity_type: "company" };
      const g = await one<{ gstin: string; state_code: string | null }>("SELECT gstin, state_code FROM sky_company_gstins WHERE company_id = ? AND is_active = 1 ORDER BY is_primary DESC, id LIMIT 1", [c.id]);
      return { business_name: c.trade_name || c.legal_name, entity_type: "company", pan: c.pan ?? "", gstin: g?.gstin ?? "", gst_registered: g ? 1 : 0, state_code: g?.state_code ?? "", company_id: c.id };
    }
    const inv = await one<{ business_name: string; gstin: string; pan: string; gst_registered: number; state_code: string }>("SELECT business_name, gstin, pan, gst_registered, state_code FROM inv_owners WHERE owner_role = 'entrepreneur' AND owner_id = ?", [owner.id]);
    if (inv) return { ...blank, business_name: inv.business_name, gstin: inv.gstin, pan: inv.pan, gst_registered: inv.gst_registered ? 1 : 0, state_code: inv.state_code };
    const e = await one<{ business_name: string | null; name: string }>("SELECT business_name, name FROM eb_vendor_list WHERE id = ?", [owner.id]);
    return { ...blank, business_name: e?.business_name || e?.name || "" };
  } catch {
    return blank;
  }
}

export async function getSettings(owner: Owner): Promise<Settings> {
  return ensureBooks(owner);
}

// ── accounts ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export async function listAccounts(owner: Owner, db?: Db): Promise<Account[]> {
  return query<Account>("SELECT id, code, name, type, subtype, sys_key, is_system, is_active FROM sky_books_accounts WHERE owner_role = ? AND owner_id = ? ORDER BY code", [owner.role, owner.id], db);
}
/** sys_key → account (keys like "cash", "ar", "ap", "gst_out_cgst", "sales"). */
export async function accountMap(owner: Owner, db?: Db): Promise<Map<string, Account>> {
  const m = new Map<string, Account>();
  for (const a of await listAccounts(owner, db)) if (a.sys_key) m.set(a.sys_key, a);
  return m;
}
export async function accountById(owner: Owner, id: number, db?: Db): Promise<Account | null> {
  return one<Account>("SELECT id, code, name, type, subtype, sys_key, is_system, is_active FROM sky_books_accounts WHERE id = ? AND owner_role = ? AND owner_id = ?", [id, owner.role, owner.id], db);
}
/** Required system account (throws a friendly error if the chart was edited oddly). */
export const need = (m: Map<string, Account>, key: string): Account => {
  const a = m.get(key);
  if (!a) throw new BooksError(`The account "${key}" is missing from your chart of accounts.`);
  return a;
};

export async function listBanks(owner: Owner, includeInactive = false): Promise<(Bank & { code: string })[]> {
  return query<Bank & { code: string }>(
    `SELECT b.*, a.code FROM sky_books_banks b JOIN sky_books_accounts a ON a.id = b.account_id WHERE b.owner_role = ? AND b.owner_id = ? ${includeInactive ? "" : "AND b.is_active = 1"} ORDER BY b.kind = 'cash' DESC, b.is_default DESC, b.id`,
    [owner.role, owner.id],
  );
}
export async function bankById(owner: Owner, id: number | null | undefined): Promise<Bank | null> {
  if (!id) return null;
  return one<Bank>("SELECT * FROM sky_books_banks WHERE id = ? AND owner_role = ? AND owner_id = ?", [id, owner.role, owner.id]);
}
/** The bank/cash account money moves through for an invoicing payment method. */
export async function bankForMethod(owner: Owner, method: string): Promise<Bank | null> {
  const banks = await listBanks(owner);
  if (method === "cash") return banks.find((b) => b.kind === "cash") ?? banks[0] ?? null;
  return banks.find((b) => b.is_default) ?? banks.find((b) => b.kind !== "cash") ?? banks[0] ?? null;
}

// ── journal ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export type JLine = { accountId: number; debit?: number; credit?: number; partyId?: number | null; note?: string };
export type JInput = {
  date: string; memo: string; source: string; lines: JLine[]; postKey?: string | null; partyId?: number | null; ref?: string; by?: string;
  isClosing?: boolean; reverses?: number | null; skipLock?: boolean;
};

export async function assertUnlocked(owner: Owner, date: string, db?: Db) {
  const s = await one<{ lock_date: string | null }>("SELECT lock_date FROM sky_books_settings WHERE owner_role = ? AND owner_id = ?", [owner.role, owner.id], db);
  if (s?.lock_date && date <= s.lock_date) throw new BooksError(`Your books are locked up to ${s.lock_date}. Pick a later date, or ask for the year to be reopened.`);
}

/** Posts one balanced journal entry. Returns the existing entry when `postKey` was already used (so auto-posting can run twice safely). */
export async function postJournal(owner: Owner, j: JInput, outer?: PoolConnection): Promise<{ id: number; existing: boolean }> {
  if (!isDate(j.date)) throw new BooksError("That date doesn't look right.");
  const lines = j.lines.map((l) => ({ ...l, debit: r2(l.debit ?? 0), credit: r2(l.credit ?? 0) })).filter((l) => l.debit > 0 || l.credit > 0);
  if (lines.length < 2) throw new BooksError("An entry needs at least two lines.");
  if (lines.some((l) => l.debit < 0 || l.credit < 0 || (l.debit > 0 && l.credit > 0))) throw new BooksError("Each line is either a debit or a credit.");
  const dr = r2(lines.reduce((s, l) => s + l.debit, 0));
  const cr = r2(lines.reduce((s, l) => s + l.credit, 0));
  if (Math.abs(dr - cr) > 0.009) throw new BooksError(`The entry doesn't balance: debits ${dr.toFixed(2)} and credits ${cr.toFixed(2)}.`);
  if (j.postKey) {
    const ex = await one<{ id: number }>("SELECT id FROM sky_books_journal WHERE owner_role = ? AND owner_id = ? AND post_key = ?", [owner.role, owner.id, j.postKey], outer);
    if (ex) return { id: ex.id, existing: true };
  }
  const run = async (conn: PoolConnection) => {
    if (!j.skipLock) await assertUnlocked(owner, j.date, conn);
    const own = await query<{ id: number }>("SELECT id FROM sky_books_accounts WHERE owner_role = ? AND owner_id = ? AND id IN (?)", [owner.role, owner.id, [...new Set(lines.map((l) => l.accountId))]], conn);
    if (own.length !== new Set(lines.map((l) => l.accountId)).size) throw new BooksError("One of the accounts doesn't belong to these books.");
    const s = await one<{ next_entry_no: number }>("SELECT next_entry_no FROM sky_books_settings WHERE owner_role = ? AND owner_id = ? FOR UPDATE", [owner.role, owner.id], conn);
    const seq = s?.next_entry_no ?? 1;
    await exec("UPDATE sky_books_settings SET next_entry_no = ? WHERE owner_role = ? AND owner_id = ?", [seq + 1, owner.role, owner.id], conn);
    const r = await exec(
      `INSERT INTO sky_books_journal (owner_role, owner_id, seq, entry_no, entry_date, fy, memo, source, post_key, party_id, ref_text, is_closing, reverses_id, total, created_by)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [owner.role, owner.id, seq, `JV-${String(seq).padStart(5, "0")}`, j.date, fyOf(j.date), j.memo.slice(0, 255), j.source, j.postKey ?? null, j.partyId ?? null, (j.ref ?? "").slice(0, 80), j.isClosing ? 1 : 0, j.reverses ?? null, dr, (j.by ?? "auto").slice(0, 40)],
      conn,
    );
    for (const l of lines) await exec("INSERT INTO sky_books_lines (journal_id, account_id, party_id, debit, credit, note) VALUES (?,?,?,?,?,?)", [r.insertId, l.accountId, l.partyId ?? j.partyId ?? null, l.debit, l.credit, (l.note ?? "").slice(0, 160)], conn);
    return r.insertId;
  };
  const id = outer ? await run(outer) : await transaction(run);
  return { id, existing: false };
}

/** Reverses an entry (swapped debits and credits) and links the two. */
export async function reverseJournal(owner: Owner, journalId: number, o: { date?: string; memo?: string; by?: string; postKey?: string | null } = {}): Promise<number> {
  const j = await one<{ id: number; memo: string; entry_date: string; source: string; reversed_by: number | null; reverses_id: number | null; party_id: number | null; is_closing: number }>(
    "SELECT id, memo, entry_date, source, reversed_by, reverses_id, party_id, is_closing FROM sky_books_journal WHERE id = ? AND owner_role = ? AND owner_id = ?", [journalId, owner.role, owner.id]);
  if (!j) throw new BooksError("That entry wasn't found.");
  if (j.reversed_by) throw new BooksError("That entry was already reversed.");
  if (j.reverses_id) throw new BooksError("A reversal can't be reversed - post a new entry instead.");
  const lines = await query<{ account_id: number; party_id: number | null; debit: number; credit: number; note: string }>("SELECT account_id, party_id, debit, credit, note FROM sky_books_lines WHERE journal_id = ?", [journalId]);
  const date = o.date && isDate(o.date) ? o.date : todayISO();
  const res = await postJournal(owner, {
    date: date < j.entry_date ? j.entry_date : date, memo: o.memo ?? `Reversal of ${j.memo}`, source: "reversal", postKey: o.postKey ?? `rev:${journalId}`, partyId: j.party_id, by: o.by,
    isClosing: !!j.is_closing, reverses: journalId, skipLock: !!j.is_closing,
    lines: lines.map((l) => ({ accountId: l.account_id, partyId: l.party_id, debit: l.credit, credit: l.debit, note: l.note })),
  });
  await exec("UPDATE sky_books_journal SET reversed_by = ? WHERE id = ?", [res.id, journalId]);
  return res.id;
}

/** Closing balance of one account up to a date (debit-positive; flip the sign for credit-normal accounts when displaying). */
export async function accountBalance(owner: Owner, accountId: number, upTo?: string): Promise<number> {
  const r = await one<{ b: number | null }>(
    `SELECT SUM(l.debit - l.credit) AS b FROM sky_books_lines l JOIN sky_books_journal j ON j.id = l.journal_id
     WHERE j.owner_role = ? AND j.owner_id = ? AND l.account_id = ? ${upTo ? "AND j.entry_date <= ?" : ""}`,
    upTo ? [owner.role, owner.id, accountId, upTo] : [owner.role, owner.id, accountId],
  );
  return r2(Number(r?.b ?? 0));
}

// ── parties ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export type Party = { id: number; kind: string; name: string; gstin: string; pan: string; mobile: string; email: string; state_code: string; inv_customer_id: number | null; tds_section: string | null; notes: string; is_active: number };
export async function listParties(owner: Owner, kind?: "customer" | "supplier"): Promise<Party[]> {
  const w = kind ? "AND kind IN (?, 'both')" : "";
  return query<Party>(`SELECT * FROM sky_books_parties WHERE owner_role = ? AND owner_id = ? AND is_active = 1 ${w} ORDER BY name`, kind ? [owner.role, owner.id, kind] : [owner.role, owner.id]);
}
export async function partyById(owner: Owner, id: number | null | undefined): Promise<Party | null> {
  if (!id) return null;
  return one<Party>("SELECT * FROM sky_books_parties WHERE id = ? AND owner_role = ? AND owner_id = ?", [id, owner.role, owner.id]);
}
/** Find or create a party mirroring an invoicing customer. */
export async function partyForInvoiceCustomer(owner: Owner, c: { id: number | null; name: string; gstin?: string; pan?: string; mobile?: string; email?: string; state?: string }): Promise<number | null> {
  if (c.id) {
    const ex = await one<{ id: number }>("SELECT id FROM sky_books_parties WHERE owner_role = ? AND owner_id = ? AND inv_customer_id = ?", [owner.role, owner.id, c.id]);
    if (ex) return ex.id;
  }
  const name = (c.name || "").trim();
  if (!name) return null;
  const byName = await one<{ id: number }>("SELECT id FROM sky_books_parties WHERE owner_role = ? AND owner_id = ? AND name = ? AND is_active = 1 LIMIT 1", [owner.role, owner.id, name]);
  if (byName) {
    if (c.id) await exec("UPDATE sky_books_parties SET inv_customer_id = ? WHERE id = ? AND inv_customer_id IS NULL", [c.id, byName.id]);
    return byName.id;
  }
  const r = await exec("INSERT INTO sky_books_parties (owner_role, owner_id, kind, name, gstin, pan, mobile, email, state_code, inv_customer_id) VALUES (?,?,?,?,?,?,?,?,?,?)", [owner.role, owner.id, "customer", name.slice(0, 190), c.gstin ?? "", c.pan ?? "", c.mobile ?? "", c.email ?? "", c.state ?? "", c.id ?? null]);
  return r.insertId;
}

/** Posting dates must be real dates inside the books' lifetime. */
export const cleanDate = (s: string | undefined | null, fallback = todayISO()) => (s && isDate(s) ? s : fallback);
