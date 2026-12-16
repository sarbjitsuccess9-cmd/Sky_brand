import "server-only";
import { exec, one, query, transaction } from "@/lib/db";
import {
  accountBalance, accountById, accountMap, assertUnlocked, bankById, BooksError, listBanks, need, partyById, postJournal, reverseJournal, type Account,
} from "./core";
import { fyOf, isDate, quarterOf, r2, type EntryKind, type Owner, type ReturnKind } from "./types";

/** Everything that creates an entry from a friendly form: day book, supplier bills, returns, TDS, opening balances, accounts. */

// ── GST split ────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export function splitGst(amount: number, rate: number, mode: "excl" | "incl", intra: boolean) {
  const r = Math.max(0, rate);
  const base = mode === "incl" ? r2(amount / (1 + r / 100)) : r2(amount);
  const gst = mode === "incl" ? r2(amount - base) : r2((base * r) / 100);
  const cgst = intra ? r2(gst / 2) : 0;
  const sgst = intra ? r2(gst - cgst) : 0;
  const igst = intra ? 0 : gst;
  return { base, gst, cgst, sgst, igst, total: r2(base + gst) };
}

type Accts = Map<string, Account>;
const outLines = (m: Accts, s: ReturnType<typeof splitGst>, side: "debit" | "credit") => {
  const l: { accountId: number; debit?: number; credit?: number; note?: string }[] = [];
  if (s.cgst) l.push({ accountId: need(m, "gst_out_cgst").id, [side]: s.cgst, note: "CGST" });
  if (s.sgst) l.push({ accountId: need(m, "gst_out_sgst").id, [side]: s.sgst, note: "SGST" });
  if (s.igst) l.push({ accountId: need(m, "gst_out_igst").id, [side]: s.igst, note: "IGST" });
  return l;
};
const inLines = (m: Accts, s: ReturnType<typeof splitGst>, side: "debit" | "credit") => {
  const l: { accountId: number; debit?: number; credit?: number; note?: string }[] = [];
  if (s.cgst) l.push({ accountId: need(m, "gst_in_cgst").id, [side]: s.cgst, note: "CGST credit" });
  if (s.sgst) l.push({ accountId: need(m, "gst_in_sgst").id, [side]: s.sgst, note: "SGST credit" });
  if (s.igst) l.push({ accountId: need(m, "gst_in_igst").id, [side]: s.igst, note: "IGST credit" });
  return l;
};

const money = (n: number, label = "Amount") => {
  if (!Number.isFinite(n) || n <= 0) throw new BooksError(`${label} must be more than 0.`);
  if (n > 99_99_99_999) throw new BooksError(`${label} is too large.`);
  return r2(n);
};

// ── day book entries ─────────────────────────────────────────────────────────────────────────────────────────────────────────
export type EntryInput = {
  kind: EntryKind; date: string; partyId?: number | null; accountId?: number | null; bankId?: number | null; toBankId?: number | null;
  amount: number; gstRate?: number; gstMode?: "excl" | "incl"; intra?: boolean; itc?: boolean; ref?: string; note?: string; billId?: number | null;
};

export async function createEntry(owner: Owner, i: EntryInput, by: string): Promise<{ id: number; journalId: number }> {
  if (!isDate(i.date)) throw new BooksError("Pick a valid date.");
  const m = await accountMap(owner);
  const amount = money(i.amount);
  const party = await partyById(owner, i.partyId);
  if (i.partyId && !party) throw new BooksError("That party wasn't found.");
  const bank = i.bankId ? await bankById(owner, i.bankId) : null;
  if (i.bankId && !bank) throw new BooksError("That bank or cash account wasn't found.");
  const intra = i.intra !== false;
  const rate = Math.min(100, Math.max(0, Number(i.gstRate) || 0));
  const lines: { accountId: number; debit?: number; credit?: number; partyId?: number | null; note?: string }[] = [];
  let base = amount, gst = 0, total = amount, memo = "";
  const cat = i.accountId ? await accountById(owner, i.accountId) : null;
  const label = (cat?.name ?? "").slice(0, 60);

  switch (i.kind) {
    case "income": {
      if (!cat || !["income", "liability"].includes(cat.type)) throw new BooksError("Pick what the money is for (an income account).");
      if (!bank && !party) throw new BooksError("Pick who owes you, or choose the account the money came into.");
      const s = splitGst(amount, rate, i.gstMode ?? "excl", intra);
      ({ base, gst, total } = s);
      lines.push({ accountId: bank ? (await accountById(owner, bank.account_id))!.id : need(m, "ar").id, debit: total, partyId: bank ? null : party!.id });
      lines.push({ accountId: cat.id, credit: s.base, note: label }, ...outLines(m, s, "credit"));
      memo = `${label || "Income"}${party ? ` · ${party.name}` : ""}`;
      break;
    }
    case "expense": {
      if (!cat || !["expense", "asset"].includes(cat.type)) throw new BooksError("Pick what you spent on (an expense account).");
      if (!bank && !party) throw new BooksError("Pick the supplier you owe, or choose the account you paid from.");
      const s = splitGst(amount, rate, i.gstMode ?? "excl", intra);
      ({ base, gst, total } = s);
      const claim = i.itc !== false && gst > 0;
      lines.push({ accountId: cat.id, debit: claim ? s.base : s.total, note: label });
      if (claim) lines.push(...inLines(m, s, "debit"));
      lines.push({ accountId: bank ? bank.account_id : need(m, "ap").id, credit: total, partyId: bank ? null : party!.id });
      memo = `${label || "Expense"}${party ? ` · ${party.name}` : ""}`;
      break;
    }
    case "receipt": {
      if (!party) throw new BooksError("Pick the customer who paid you.");
      if (!bank) throw new BooksError("Pick the account the money came into.");
      lines.push({ accountId: bank.account_id, debit: amount }, { accountId: need(m, "ar").id, credit: amount, partyId: party.id });
      memo = `Received from ${party.name}`;
      break;
    }
    case "payment": {
      if (!party) throw new BooksError("Pick the supplier you paid.");
      if (!bank) throw new BooksError("Pick the account you paid from.");
      lines.push({ accountId: need(m, "ap").id, debit: amount, partyId: party.id }, { accountId: bank.account_id, credit: amount });
      memo = `Paid to ${party.name}`;
      break;
    }
    case "transfer": {
      const to = await bankById(owner, i.toBankId);
      if (!bank || !to) throw new BooksError("Pick both accounts.");
      if (bank.id === to.id) throw new BooksError("Pick two different accounts.");
      lines.push({ accountId: to.account_id, debit: amount }, { accountId: bank.account_id, credit: amount });
      memo = `Transfer ${bank.name} → ${to.name}`;
      break;
    }
    case "capital": {
      if (!bank) throw new BooksError("Pick the account the money came into.");
      lines.push({ accountId: bank.account_id, debit: amount }, { accountId: need(m, "capital").id, credit: amount });
      memo = "Owner capital introduced";
      break;
    }
    case "drawings": {
      if (!bank) throw new BooksError("Pick the account the money left.");
      lines.push({ accountId: need(m, "drawings").id, debit: amount }, { accountId: bank.account_id, credit: amount });
      memo = "Owner drawings";
      break;
    }
    default:
      throw new BooksError("Unknown entry type.");
  }
  if (i.note) memo += ` — ${i.note.slice(0, 80)}`;
  const j = await postJournal(owner, { date: i.date, memo, source: "entry", lines, partyId: party?.id ?? null, ref: i.ref, by });
  const r = await exec(
    `INSERT INTO sky_books_entries (owner_role, owner_id, kind, entry_date, party_id, account_id, bank_id, to_bank_id, base, gst_rate, gst_amount, intra, itc, total, bill_id, ref, note, journal_id, created_by)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [owner.role, owner.id, i.kind, i.date, party?.id ?? null, cat?.id ?? null, bank?.id ?? null, i.toBankId ?? null, base, rate, gst, intra ? 1 : 0, i.itc === false ? 0 : 1, total, i.billId ?? null, (i.ref ?? "").slice(0, 80), (i.note ?? "").slice(0, 255), j.id, by],
  );
  return { id: r.insertId, journalId: j.id };
}

export async function voidEntry(owner: Owner, id: number, by: string) {
  const e = await one<{ id: number; journal_id: number | null; status: string; bill_id: number | null; total: number; kind: string }>("SELECT id, journal_id, status, bill_id, total, kind FROM sky_books_entries WHERE id = ? AND owner_role = ? AND owner_id = ?", [id, owner.role, owner.id]);
  if (!e) throw new BooksError("That entry wasn't found.");
  if (e.status === "void") throw new BooksError("That entry was already cancelled.");
  if (e.journal_id) await reverseJournal(owner, e.journal_id, { by, memo: "Cancelled entry" });
  await exec("UPDATE sky_books_entries SET status = 'void', voided_at = NOW() WHERE id = ?", [id]);
  if (e.bill_id && e.kind === "payment") await refreshBill(owner, e.bill_id);
}

// ── supplier bills ───────────────────────────────────────────────────────────────────────────────────────────────────────────
export type BillInput = {
  partyId: number; billNo?: string; date: string; dueDate?: string | null; accountId: number; amount: number; gstRate?: number; gstMode?: "excl" | "incl";
  intra?: boolean; itc?: boolean; tdsSection?: string | null; tdsRate?: number; note?: string;
};
export async function createBill(owner: Owner, i: BillInput, by: string): Promise<number> {
  const party = await partyById(owner, i.partyId);
  if (!party) throw new BooksError("Pick the supplier.");
  const acct = await accountById(owner, i.accountId);
  if (!acct || !["expense", "asset"].includes(acct.type)) throw new BooksError("Pick what the bill is for (an expense account).");
  if (!isDate(i.date)) throw new BooksError("Pick a valid bill date.");
  if (i.dueDate && (!isDate(i.dueDate) || i.dueDate < i.date)) throw new BooksError("The due date can't be before the bill date.");
  const m = await accountMap(owner);
  const s = splitGst(money(i.amount), Number(i.gstRate) || 0, i.gstMode ?? "excl", i.intra !== false);
  const claim = i.itc !== false && s.gst > 0;
  const tdsRate = i.tdsSection ? Math.min(100, Math.max(0, Number(i.tdsRate) || 0)) : 0;
  const tds = r2((s.base * tdsRate) / 100);
  const lines = [
    { accountId: acct.id, debit: claim ? s.base : s.total, note: acct.name },
    ...(claim ? inLines(m, s, "debit") : []),
    { accountId: need(m, "ap").id, credit: r2(s.total - tds), partyId: party.id },
    ...(tds > 0 ? [{ accountId: need(m, "tds_pay").id, credit: tds, note: `TDS ${i.tdsSection}` }] : []),
  ];
  const id = await transaction(async (conn) => {
    const r = await exec(
      `INSERT INTO sky_books_bills (owner_role, owner_id, party_id, bill_no, bill_date, due_date, account_id, base, gst_rate, gst_amount, intra, itc, tds_section, tds_rate, tds_amount, total, note, created_by)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [owner.role, owner.id, party.id, (i.billNo ?? "").slice(0, 60), i.date, i.dueDate || null, acct.id, s.base, Number(i.gstRate) || 0, s.gst, i.intra === false ? 0 : 1, i.itc === false ? 0 : 1, i.tdsSection || null, tdsRate, tds, s.total, (i.note ?? "").slice(0, 255), by],
      conn,
    );
    const j = await postJournal(owner, { date: i.date, memo: `Bill ${i.billNo || `#${r.insertId}`} · ${party.name}`, source: "bill", postKey: `bill:${r.insertId}`, partyId: party.id, ref: i.billNo, by, lines }, conn);
    await exec("UPDATE sky_books_bills SET journal_id = ? WHERE id = ?", [j.id, r.insertId], conn);
    if (tds > 0)
      await exec(
        `INSERT INTO sky_books_tds (owner_role, owner_id, direction, party_id, party_name, pan, section, txn_date, amount_paid, rate, tds_amount, bill_id, fy, quarter)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [owner.role, owner.id, "deducted_by_us", party.id, party.name, party.pan, i.tdsSection, i.date, s.base, tdsRate, tds, r.insertId, fyOf(i.date), quarterOf(i.date)],
        conn,
      );
    return r.insertId;
  });
  return id;
}

export async function refreshBill(owner: Owner, billId: number) {
  const b = await one<{ id: number; total: number; tds_amount: number; status: string }>("SELECT id, total, tds_amount, status FROM sky_books_bills WHERE id = ? AND owner_role = ? AND owner_id = ?", [billId, owner.role, owner.id]);
  if (!b || b.status === "void") return;
  const paid = r2(Number((await one<{ p: number | null }>("SELECT SUM(total) AS p FROM sky_books_entries WHERE bill_id = ? AND kind = 'payment' AND status = 'posted'", [billId]))?.p ?? 0));
  const owe = r2(b.total - b.tds_amount);
  await exec("UPDATE sky_books_bills SET paid = ?, status = ? WHERE id = ?", [paid, paid <= 0.004 ? "open" : paid >= owe - 0.005 ? "paid" : "part", billId]);
}

export async function payBill(owner: Owner, billId: number, p: { date: string; bankId: number; amount: number; ref?: string }, by: string) {
  const b = await one<{ id: number; party_id: number; total: number; tds_amount: number; paid: number; status: string; bill_no: string }>("SELECT id, party_id, total, tds_amount, paid, status, bill_no FROM sky_books_bills WHERE id = ? AND owner_role = ? AND owner_id = ?", [billId, owner.role, owner.id]);
  if (!b || b.status === "void") throw new BooksError("That bill wasn't found.");
  const left = r2(b.total - b.tds_amount - b.paid);
  const amt = money(p.amount, "Payment");
  if (amt > left + 0.005) throw new BooksError(`Only ${left.toFixed(2)} is still to pay on this bill.`);
  await createEntry(owner, { kind: "payment", date: p.date, partyId: b.party_id, bankId: p.bankId, amount: amt, ref: p.ref || b.bill_no, note: `Bill ${b.bill_no || b.id}`, billId }, by);
  await refreshBill(owner, billId);
}

export async function voidBill(owner: Owner, billId: number, by: string) {
  const b = await one<{ id: number; journal_id: number | null; status: string; paid: number }>("SELECT id, journal_id, status, paid FROM sky_books_bills WHERE id = ? AND owner_role = ? AND owner_id = ?", [billId, owner.role, owner.id]);
  if (!b) throw new BooksError("That bill wasn't found.");
  if (b.status === "void") throw new BooksError("That bill was already cancelled.");
  if (b.paid > 0) throw new BooksError("This bill has payments - cancel those first.");
  if (b.journal_id) await reverseJournal(owner, b.journal_id, { by, memo: "Cancelled supplier bill" });
  await exec("UPDATE sky_books_bills SET status = 'void' WHERE id = ?", [billId]);
  await exec("UPDATE sky_books_tds SET status = 'void' WHERE bill_id = ? AND status = 'deducted'", [billId]);
}

// ── returns & credit notes ───────────────────────────────────────────────────────────────────────────────────────────────────
export type ReturnInput = {
  kind: ReturnKind; date: string; partyId?: number | null; partyName?: string; refInvoiceId?: number | null; refText?: string; amount: number; gstRate?: number;
  gstMode?: "excl" | "incl"; intra?: boolean; reason?: string; bankId?: number | null; source?: string; sourceId?: number | null;
};
export async function recordReturn(owner: Owner, i: ReturnInput, by: string): Promise<number> {
  if (!isDate(i.date)) throw new BooksError("Pick a valid date.");
  const m = await accountMap(owner);
  const party = await partyById(owner, i.partyId);
  const s = splitGst(money(i.amount), Number(i.gstRate) || 0, i.gstMode ?? "excl", i.intra !== false);
  const bank = i.bankId ? await bankById(owner, i.bankId) : null;
  const sale = ["sale_return", "credit_note", "refund"].includes(i.kind);
  if (i.kind === "refund" && !bank) throw new BooksError("Pick the account the refund was paid from.");
  if (i.kind !== "refund" && !party && !bank) throw new BooksError("Pick the customer or supplier this is for.");
  let lines;
  if (sale) {
    lines = [
      { accountId: need(m, "sales_return").id, debit: s.base, note: "Sales return" },
      ...outLines(m, s, "debit"),
      i.kind === "refund" ? { accountId: bank!.account_id, credit: s.total } : { accountId: need(m, "ar").id, credit: s.total, partyId: party?.id ?? null },
    ];
  } else {
    lines = [
      { accountId: need(m, "ap").id, debit: s.total, partyId: party?.id ?? null },
      { accountId: need(m, "cogs").id, credit: s.base, note: "Purchase return" },
      ...inLines(m, s, "credit"),
    ];
  }
  const label = i.kind === "debit_note" ? "Debit note" : i.kind === "purchase_return" ? "Purchase return" : i.kind === "credit_note" ? "Credit note" : i.kind === "refund" ? "Refund" : "Sales return";
  const name = party?.name ?? i.partyName ?? "";
  const id = await transaction(async (conn) => {
    const r = await exec(
      `INSERT INTO sky_books_returns (owner_role, owner_id, kind, ret_date, party_id, party_name, ref_invoice_id, ref_text, source, source_id, base, gst_rate, gst_amount, total, reason, status, bank_id, created_by)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [owner.role, owner.id, i.kind, i.date, party?.id ?? null, name.slice(0, 190), i.refInvoiceId ?? null, (i.refText ?? "").slice(0, 80), i.source ?? null, i.sourceId ?? null, s.base, Number(i.gstRate) || 0, s.gst, s.total, (i.reason ?? "").slice(0, 255), i.kind === "refund" ? "refunded" : "recorded", bank?.id ?? null, by],
      conn,
    );
    const j = await postJournal(owner, { date: i.date, memo: `${label}${name ? ` · ${name}` : ""}${i.reason ? ` — ${i.reason.slice(0, 60)}` : ""}`, source: "return", postKey: `ret:${r.insertId}`, partyId: party?.id ?? null, ref: i.refText, by, lines }, conn);
    await exec("UPDATE sky_books_returns SET journal_id = ? WHERE id = ?", [j.id, r.insertId], conn);
    return r.insertId;
  });
  return id;
}

/** Money actually moved for a credit note / debit note (refund paid to the customer, or refund received from the supplier). */
export async function settleReturn(owner: Owner, id: number, p: { date: string; bankId: number; mode: "refunded" | "adjusted" }, by: string) {
  const r = await one<{ id: number; kind: string; total: number; party_id: number | null; status: string }>("SELECT id, kind, total, party_id, status FROM sky_books_returns WHERE id = ? AND owner_role = ? AND owner_id = ?", [id, owner.role, owner.id]);
  if (!r) throw new BooksError("That return wasn't found.");
  if (r.status !== "recorded") throw new BooksError("This return is already settled.");
  if (p.mode === "adjusted") {
    await exec("UPDATE sky_books_returns SET status = 'adjusted' WHERE id = ?", [id]);
    return;
  }
  const bank = await bankById(owner, p.bankId);
  if (!bank) throw new BooksError("Pick the bank or cash account.");
  const m = await accountMap(owner);
  const sale = ["sale_return", "credit_note"].includes(r.kind);
  const j = await postJournal(owner, {
    date: p.date, memo: sale ? "Refund paid against credit note" : "Refund received from supplier", source: "return", postKey: `ret:${id}:settle`, partyId: r.party_id, by,
    lines: sale
      ? [{ accountId: need(m, "ar").id, debit: r.total, partyId: r.party_id }, { accountId: bank.account_id, credit: r.total }]
      : [{ accountId: bank.account_id, debit: r.total }, { accountId: need(m, "ap").id, credit: r.total, partyId: r.party_id }],
  });
  await exec("UPDATE sky_books_returns SET status = 'refunded', refund_journal_id = ?, bank_id = ? WHERE id = ?", [j.id, bank.id, id]);
}

export async function voidReturn(owner: Owner, id: number, by: string) {
  const r = await one<{ id: number; journal_id: number | null; refund_journal_id: number | null; status: string }>("SELECT id, journal_id, refund_journal_id, status FROM sky_books_returns WHERE id = ? AND owner_role = ? AND owner_id = ?", [id, owner.role, owner.id]);
  if (!r || r.status === "void") throw new BooksError("That return wasn't found.");
  if (r.refund_journal_id) await reverseJournal(owner, r.refund_journal_id, { by, memo: "Cancelled refund" });
  if (r.journal_id) await reverseJournal(owner, r.journal_id, { by, memo: "Cancelled return / credit note" });
  await exec("UPDATE sky_books_returns SET status = 'void' WHERE id = ?", [id]);
}

// ── TDS ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export async function addTdsReceived(owner: Owner, t: { partyName: string; pan?: string; section: string; date: string; amountPaid: number; rate: number; certNo?: string; note?: string }) {
  if (!isDate(t.date)) throw new BooksError("Pick a valid date.");
  const paid = money(t.amountPaid, "Amount");
  const rate = Math.min(100, Math.max(0, t.rate));
  await exec(
    `INSERT INTO sky_books_tds (owner_role, owner_id, direction, party_name, pan, section, txn_date, amount_paid, rate, tds_amount, fy, quarter, cert_no, note)
     VALUES (?,?,'deducted_from_us',?,?,?,?,?,?,?,?,?,?,?)`,
    [owner.role, owner.id, t.partyName.slice(0, 190), (t.pan ?? "").toUpperCase().slice(0, 10), t.section.slice(0, 10), t.date, paid, rate, r2((paid * rate) / 100), fyOf(t.date), quarterOf(t.date), (t.certNo ?? "").slice(0, 40), (t.note ?? "").slice(0, 255)],
  );
}

export async function depositTds(owner: Owner, ids: number[], p: { date: string; bankId: number; challan: string }, by: string) {
  if (!isDate(p.date)) throw new BooksError("Pick the deposit date.");
  const rows = ids.length
    ? await query<{ id: number; tds_amount: number }>("SELECT id, tds_amount FROM sky_books_tds WHERE owner_role = ? AND owner_id = ? AND direction = 'deducted_by_us' AND status = 'deducted' AND id IN (?)", [owner.role, owner.id, ids])
    : [];
  if (!rows.length) throw new BooksError("Pick at least one TDS row that is still to be deposited.");
  const bank = await bankById(owner, p.bankId);
  if (!bank) throw new BooksError("Pick the account the tax was paid from.");
  const m = await accountMap(owner);
  const total = r2(rows.reduce((s, r) => s + r.tds_amount, 0));
  const j = await postJournal(owner, { date: p.date, memo: `TDS deposited${p.challan ? ` (challan ${p.challan})` : ""}`, source: "tds", postKey: `tdsdep:${rows.map((r) => r.id).join("-").slice(0, 60)}`, by, lines: [{ accountId: need(m, "tds_pay").id, debit: total }, { accountId: bank.account_id, credit: total }] });
  await exec("UPDATE sky_books_tds SET status = 'deposited', deposited_on = ?, challan_no = ?, deposit_journal_id = ? WHERE id IN (?)", [p.date, p.challan.slice(0, 40), j.id, rows.map((r) => r.id)]);
}

// ── opening balances, manual journal, accounts, banks ──────────────────────────────────────────────────────────────────────
/** Replaces the opening entry: `amount` is the balance on the account's natural side (assets/expenses debit, the rest credit); a negative amount flips it. */
export async function setOpeningBalances(owner: Owner, date: string, rows: { accountId: number; amount: number }[], by: string) {
  if (!isDate(date)) throw new BooksError("Pick the date these balances are as on.");
  await assertUnlocked(owner, date);
  const m = await accountMap(owner);
  const eq = need(m, "opening_equity");
  const accts = new Map((await query<Account>("SELECT id, code, name, type, subtype, sys_key, is_system, is_active FROM sky_books_accounts WHERE owner_role = ? AND owner_id = ?", [owner.role, owner.id])).map((a) => [a.id, a]));
  const lines: { accountId: number; debit?: number; credit?: number }[] = [];
  let dr = 0, cr = 0;
  for (const r of rows) {
    const a = accts.get(r.accountId);
    if (!a || a.id === eq.id || !Number.isFinite(r.amount) || Math.abs(r.amount) < 0.005) continue;
    if (!["asset", "liability", "equity"].includes(a.type)) continue;
    const debitSide = (a.type === "asset") === r.amount > 0;
    const v = r2(Math.abs(r.amount));
    lines.push(debitSide ? { accountId: a.id, debit: v } : { accountId: a.id, credit: v });
    if (debitSide) dr += v; else cr += v;
  }
  dr = r2(dr); cr = r2(cr);
  if (dr > cr) lines.push({ accountId: eq.id, credit: r2(dr - cr) });
  else if (cr > dr) lines.push({ accountId: eq.id, debit: r2(cr - dr) });
  await transaction(async (conn) => {
    const old = await one<{ id: number }>("SELECT id FROM sky_books_journal WHERE owner_role = ? AND owner_id = ? AND post_key = 'opening'", [owner.role, owner.id], conn);
    if (old) {
      await exec("DELETE FROM sky_books_lines WHERE journal_id = ?", [old.id], conn);
      await exec("DELETE FROM sky_books_journal WHERE id = ?", [old.id], conn);
    }
    if (lines.length >= 2) await postJournal(owner, { date, memo: "Opening balances", source: "opening", postKey: "opening", by, lines }, conn);
    await exec("UPDATE sky_books_settings SET books_start = ? WHERE owner_role = ? AND owner_id = ?", [date, owner.role, owner.id], conn);
  });
}
export async function openingBalances(owner: Owner): Promise<{ date: string | null; map: Map<number, number> }> {
  const j = await one<{ id: number; entry_date: string }>("SELECT id, entry_date FROM sky_books_journal WHERE owner_role = ? AND owner_id = ? AND post_key = 'opening'", [owner.role, owner.id]);
  const map = new Map<number, number>();
  if (!j) return { date: null, map };
  const rows = await query<{ account_id: number; debit: number; credit: number; type: string }>("SELECT l.account_id, l.debit, l.credit, a.type FROM sky_books_lines l JOIN sky_books_accounts a ON a.id = l.account_id WHERE l.journal_id = ?", [j.id]);
  for (const r of rows) map.set(r.account_id, r2(r.type === "asset" ? r.debit - r.credit : r.credit - r.debit));
  return { date: j.entry_date, map };
}

export async function addAccount(owner: Owner, a: { code: string; name: string; type: string; subtype: string }) {
  const code = a.code.trim();
  if (!/^\d{4,6}$/.test(code)) throw new BooksError("An account code is 4 to 6 digits.");
  if (a.name.trim().length < 2) throw new BooksError("Give the account a name.");
  if (!["asset", "liability", "equity", "income", "expense"].includes(a.type)) throw new BooksError("Pick the type of account.");
  if (await one("SELECT id FROM sky_books_accounts WHERE owner_role = ? AND owner_id = ? AND code = ?", [owner.role, owner.id, code])) throw new BooksError("That code is already used.");
  const r = await exec("INSERT INTO sky_books_accounts (owner_role, owner_id, code, name, type, subtype) VALUES (?,?,?,?,?,?)", [owner.role, owner.id, code, a.name.trim().slice(0, 120), a.type, a.subtype.slice(0, 30)]);
  return r.insertId;
}

export async function addBank(owner: Owner, b: { name: string; kind: string; last4?: string }) {
  if (b.name.trim().length < 2) throw new BooksError("Give the account a name.");
  const kind = ["bank", "cash", "upi", "gateway", "wallet"].includes(b.kind) ? b.kind : "bank";
  const used = new Set((await query<{ code: string }>("SELECT code FROM sky_books_accounts WHERE owner_role = ? AND owner_id = ? AND code BETWEEN '1011' AND '1099'", [owner.role, owner.id])).map((r) => r.code));
  let code = 1011;
  while (used.has(String(code)) && code < 1100) code++;
  if (code >= 1100) throw new BooksError("You have reached the limit of bank accounts.");
  const aid = await addAccount(owner, { code: String(code), name: b.name, type: "asset", subtype: kind === "cash" ? "cash" : "bank" });
  const existing = await listBanks(owner);
  await exec("INSERT INTO sky_books_banks (owner_role, owner_id, name, kind, account_id, last4, is_default) VALUES (?,?,?,?,?,?,?)", [owner.role, owner.id, b.name.trim().slice(0, 120), kind, aid, (b.last4 ?? "").replace(/\D/g, "").slice(-4), existing.length ? 0 : 1]);
}

// ── parties, settings, manual journal, GST set-off ─────────────────────────────────────────────────────────────────────────
export type PartyInput = { id?: number; kind: string; name: string; gstin?: string; pan?: string; mobile?: string; email?: string; stateCode?: string; tdsSection?: string; notes?: string };
export async function saveParty(owner: Owner, p: PartyInput): Promise<number> {
  const name = p.name.trim();
  if (name.length < 2) throw new BooksError("Add the party's name.");
  const kind = ["customer", "supplier", "both", "other"].includes(p.kind) ? p.kind : "customer";
  const gstin = (p.gstin ?? "").trim().toUpperCase();
  if (gstin && !/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/.test(gstin)) throw new BooksError("That GSTIN doesn't look right (15 characters).");
  const pan = (p.pan ?? "").trim().toUpperCase();
  if (pan && !/^[A-Z]{5}\d{4}[A-Z]$/.test(pan)) throw new BooksError("A PAN looks like ABCDE1234F.");
  const v = [kind, name.slice(0, 190), gstin, pan, (p.mobile ?? "").slice(0, 20), (p.email ?? "").slice(0, 150), (p.stateCode ?? gstin.slice(0, 2)).slice(0, 2), p.tdsSection ? p.tdsSection.slice(0, 10) : null, (p.notes ?? "").slice(0, 255)];
  if (p.id) {
    const r = await exec("UPDATE sky_books_parties SET kind=?, name=?, gstin=?, pan=?, mobile=?, email=?, state_code=?, tds_section=?, notes=? WHERE id = ? AND owner_role = ? AND owner_id = ?", [...v, p.id, owner.role, owner.id]);
    if (!r.affectedRows) throw new BooksError("That party wasn't found.");
    return p.id;
  }
  const r = await exec("INSERT INTO sky_books_parties (kind, name, gstin, pan, mobile, email, state_code, tds_section, notes, owner_role, owner_id) VALUES (?,?,?,?,?,?,?,?,?,?,?)", [...v, owner.role, owner.id]);
  return r.insertId;
}
export async function archiveParty(owner: Owner, id: number) {
  const used = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_books_lines l JOIN sky_books_journal j ON j.id = l.journal_id WHERE l.party_id = ? AND j.owner_role = ? AND j.owner_id = ?", [id, owner.role, owner.id]);
  if (Number(used?.n ?? 0) > 0) throw new BooksError("This party has entries, so it can't be removed - it stays in your ledger.");
  await exec("UPDATE sky_books_parties SET is_active = 0 WHERE id = ? AND owner_role = ? AND owner_id = ?", [id, owner.role, owner.id]);
}

export type SettingsPatch = { businessName: string; entityType: string; pan: string; gstin: string; gstRegistered: boolean; gstFiling: string; stateCode: string; tdsDeductor: boolean; auditApplicable: boolean; presumptive: string; taxRegime: string };
export async function saveSettings(owner: Owner, s: SettingsPatch) {
  const pan = s.pan.trim().toUpperCase();
  if (pan && !/^[A-Z]{5}\d{4}[A-Z]$/.test(pan)) throw new BooksError("A PAN looks like ABCDE1234F.");
  const gstin = s.gstin.trim().toUpperCase();
  if (gstin && !/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/.test(gstin)) throw new BooksError("That GSTIN doesn't look right (15 characters).");
  if (s.gstRegistered && !gstin) throw new BooksError("Add your GSTIN, or switch off GST registered.");
  const entity = ["proprietor", "individual", "partnership", "llp", "company"].includes(s.entityType) ? s.entityType : "proprietor";
  await exec(
    `UPDATE sky_books_settings SET business_name = ?, entity_type = ?, pan = ?, gstin = ?, gst_registered = ?, gst_filing = ?, state_code = ?, tds_deductor = ?, audit_applicable = ?, presumptive = ?, tax_regime = ? WHERE owner_role = ? AND owner_id = ?`,
    [s.businessName.trim().slice(0, 190), entity, pan, gstin, s.gstRegistered ? 1 : 0, s.gstFiling === "quarterly" ? "quarterly" : "monthly", (gstin ? gstin.slice(0, 2) : s.stateCode).slice(0, 2), s.tdsDeductor ? 1 : 0, s.auditApplicable ? 1 : 0, ["44AD", "44ADA"].includes(s.presumptive) ? s.presumptive : "none", s.taxRegime === "old" ? "old" : "new", owner.role, owner.id],
  );
}
export async function setLockDate(owner: Owner, date: string | null) {
  if (date && !isDate(date)) throw new BooksError("Pick a valid date.");
  await exec("UPDATE sky_books_settings SET lock_date = ? WHERE owner_role = ? AND owner_id = ?", [date || null, owner.role, owner.id]);
}

export async function manualJournal(owner: Owner, i: { date: string; memo: string; lines: { accountId: number; debit: number; credit: number; partyId?: number | null; note?: string }[] }, by: string) {
  if (!isDate(i.date)) throw new BooksError("Pick a valid date.");
  if (i.memo.trim().length < 3) throw new BooksError("Say what this entry is for.");
  const ids = [...new Set(i.lines.map((l) => l.accountId))];
  const have = ids.length ? await query<{ id: number }>("SELECT id FROM sky_books_accounts WHERE owner_role = ? AND owner_id = ? AND is_active = 1 AND id IN (?)", [owner.role, owner.id, ids]) : [];
  if (have.length !== ids.length) throw new BooksError("One of the accounts wasn't found.");
  const dr = r2(i.lines.reduce((s, l) => s + l.debit, 0)), cr = r2(i.lines.reduce((s, l) => s + l.credit, 0));
  if (dr !== cr) throw new BooksError(`Debits (${dr}) and credits (${cr}) must match.`);
  return postJournal(owner, { date: i.date, memo: i.memo.trim().slice(0, 250), source: "manual", by, lines: i.lines });
}

/** Set-off of GST for a period: output tax is cleared against input credit (IGST, then CGST, then SGST) and the rest is paid from a bank account. A working entry - the real challan is yours. */
export async function gstSettle(owner: Owner, p: { date: string; bankId: number | null; memo?: string }, by: string) {
  if (!isDate(p.date)) throw new BooksError("Pick a valid date.");
  const m = await accountMap(owner);
  const bal = async (k: string) => { const a = m.get(k); return a ? { a, v: await accountBalance(owner, a.id, p.date) } : null; };
  const outs = (await Promise.all(["gst_out_cgst", "gst_out_sgst", "gst_out_igst", "gst_out_cess", "gst_out_generic"].map(bal))).filter((x): x is NonNullable<typeof x> => !!x).map((x) => ({ a: x.a, v: r2(-x.v) })).filter((x) => x.v > 0.004);
  const ins = (await Promise.all(["gst_in_igst", "gst_in_cgst", "gst_in_sgst"].map(bal))).filter((x): x is NonNullable<typeof x> => !!x).map((x) => ({ a: x.a, v: x.v })).filter((x) => x.v > 0.004);
  const outTotal = r2(outs.reduce((s, x) => s + x.v, 0));
  if (outTotal <= 0.004) throw new BooksError("There is no GST payable to settle.");
  let left = outTotal;
  const lines: { accountId: number; debit?: number; credit?: number; note?: string }[] = outs.map((o) => ({ accountId: o.a.id, debit: o.v, note: "Output tax cleared" }));
  for (const i of ins) {
    if (left <= 0.004) break;
    const use = r2(Math.min(i.v, left));
    lines.push({ accountId: i.a.id, credit: use, note: "Input credit used" });
    left = r2(left - use);
  }
  if (left > 0.004) {
    const bank = await bankById(owner, p.bankId);
    if (!bank) throw new BooksError("Pick the account the GST was paid from.");
    lines.push({ accountId: bank.account_id, credit: left, note: "GST paid in cash" });
  }
  return postJournal(owner, { date: p.date, memo: p.memo?.slice(0, 250) || "GST set-off and payment", source: "tds", by, lines });
}

/** Reverses any posted journal entry (manual or auto). Entries linked to a day-book row, bill or return must be cancelled from there instead. */
export async function reverseEntryJournal(owner: Owner, journalId: number, by: string) {
  const j = await one<{ id: number; reversed_by: number | null; reverses_id: number | null; is_closing: number; source: string }>(
    "SELECT id, reversed_by, reverses_id, is_closing, source FROM sky_books_journal WHERE id = ? AND owner_role = ? AND owner_id = ?", [journalId, owner.role, owner.id]);
  if (!j) throw new BooksError("That entry wasn't found.");
  if (j.reversed_by || j.reverses_id) throw new BooksError("This entry is already reversed.");
  if (j.is_closing || j.source === "closing" || j.source === "opening") throw new BooksError("Year-end and opening entries are changed from Year-end close / Opening balances.");
  const linked = await one<{ n: number }>(
    "SELECT (SELECT COUNT(*) FROM sky_books_entries WHERE journal_id = ? AND status = 'posted') + (SELECT COUNT(*) FROM sky_books_bills WHERE journal_id = ? AND status <> 'void') + (SELECT COUNT(*) FROM sky_books_returns WHERE (journal_id = ? OR refund_journal_id = ?) AND status <> 'void') AS n",
    [journalId, journalId, journalId, journalId]);
  if (Number(linked?.n ?? 0) > 0) throw new BooksError("This entry belongs to a day-book row, bill or return - cancel it there.");
  await reverseJournal(owner, journalId, { by });
}
