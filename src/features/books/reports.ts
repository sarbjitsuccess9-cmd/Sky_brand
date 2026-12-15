import "server-only";
import { query } from "@/lib/db";
import { getSettings, listAccounts, type Account } from "./core";
import { addDays, ayLabel, CASH_SUBTYPES, currentFy, fmtDate, fyLabel, fyOf, fyRange, isDate, r2, SUBTYPE_LABEL, todayISO, type BooksDoc, type Cell, type Col, type Owner, type ReportId, type Section } from "./types";

/** Builders for every statement. All of them read the journal only, so what you print always agrees with what you entered. */
export type ReportParams = { fy?: number; from?: string; to?: string; asOf?: string; account?: number; compare?: boolean; q?: string };

type Bal = { d: number; c: number };
const money = (labels: string[]): Col[] => labels.map((label) => ({ label, kind: "money", align: "right" }));
const text = (label: string): Col => ({ label, kind: "text" });

export function resolveRange(p: ReportParams): { from: string; to: string; label: string; fy: number } {
  if (p.from && p.to && isDate(p.from) && isDate(p.to)) return { from: p.from, to: p.to, label: `${fmtDate(p.from)} to ${fmtDate(p.to)}`, fy: fyOf(p.from) };
  const fy = p.fy && p.fy > 2000 ? p.fy : currentFy();
  const r = fyRange(fy);
  return { ...r, label: `${fyLabel(fy)} (${fmtDate(r.from)} - ${fmtDate(r.to)})`, fy };
}

/** Per-account debit/credit sums. `opening` always includes the opening-balance entry whatever its date (so period flows exclude it). */
export async function balMap(owner: Owner, o: { from?: string; to: string; excludeClosing?: boolean; alwaysOpening?: boolean }): Promise<Map<number, Bal>> {
  const w = ["j.owner_role = ?", "j.owner_id = ?"];
  const p: unknown[] = [owner.role, owner.id];
  const range = [`j.entry_date <= ?`];
  const rp: unknown[] = [o.to];
  if (o.from) { range.push("j.entry_date >= ?"); rp.push(o.from); }
  w.push(`((${range.join(" AND ")})${o.alwaysOpening ? " OR j.post_key = 'opening'" : ""})`);
  p.push(...rp);
  if (o.excludeClosing) w.push("j.is_closing = 0");
  const rows = await query<{ account_id: number; d: number; c: number }>(
    `SELECT l.account_id, SUM(l.debit) AS d, SUM(l.credit) AS c FROM sky_books_lines l JOIN sky_books_journal j ON j.id = l.journal_id WHERE ${w.join(" AND ")} GROUP BY l.account_id`, p);
  return new Map(rows.map((r) => [r.account_id, { d: Number(r.d) || 0, c: Number(r.c) || 0 }]));
}
const dc = (m: Map<number, Bal>, id: number) => { const b = m.get(id); return b ? r2(b.d - b.c) : 0; };
/** Natural-side amount: assets/expenses = debit − credit, others = credit − debit. */
const nat = (a: Account, m: Map<number, Bal>) => {
  const v = dc(m, a.id);
  return a.type === "asset" || a.type === "expense" ? v : r2(-v);
};

async function head(owner: Owner, id: string, title: string, periodLabel: string, from: string, to: string): Promise<BooksDoc> {
  const s = await getSettings(owner);
  return { id, title, entity: [s.business_name, s.gstin ? `GSTIN ${s.gstin}` : "", s.pan ? `PAN ${s.pan}` : ""].filter(Boolean).join(" · "), periodLabel, from, to, kpis: [], sections: [], notes: [] };
}

const groupRows = (accts: Account[], cur: Map<number, Bal>, prev: Map<number, Bal> | null, filter: (a: Account) => boolean, sign = 1): Cell[][] => {
  const rows: Cell[][] = [];
  for (const a of accts.filter(filter)) {
    const c = r2(nat(a, cur) * sign);
    const p = prev ? r2(nat(a, prev) * sign) : 0;
    if (Math.abs(c) < 0.005 && Math.abs(p) < 0.005) continue;
    rows.push(prev ? [`${a.code}  ${a.name}`, c, p] : [`${a.code}  ${a.name}`, c]);
  }
  return rows;
};
const colSum = (rows: Cell[][], i: number) => r2(rows.reduce((s, r) => s + (Number(r[i]) || 0), 0));
const total = (label: string, rows: Cell[][], cmp: boolean): Cell[] => (cmp ? [label, colSum(rows, 1), colSum(rows, 2)] : [label, colSum(rows, 1)]);

// ── Profit & loss ────────────────────────────────────────────────────────────────────────────────────────────────────────────
export async function profitLoss(owner: Owner, p: ReportParams): Promise<BooksDoc> {
  const range = resolveRange(p);
  const accts = await listAccounts(owner);
  const cur = await balMap(owner, { from: range.from, to: range.to, excludeClosing: true });
  const cmp = !!p.compare;
  const pf = addDays(range.from, -365), pt = addDays(range.to, -365);
  const prev = cmp ? await balMap(owner, { from: pf, to: pt, excludeClosing: true }) : null;
  const doc = await head(owner, "pnl", "Profit & loss statement", range.label, range.from, range.to);
  const cols = (first: string) => (cmp ? [text(first), ...money(["This period", "Previous period"])] : [text(first), ...money(["Amount"])]);
  const inc = groupRows(accts, cur, prev, (a) => a.type === "income" && a.subtype !== "sales_return");
  const ret = groupRows(accts, cur, prev, (a) => a.subtype === "sales_return", -1);
  const cogs = groupRows(accts, cur, prev, (a) => a.subtype === "cogs");
  const opx = groupRows(accts, cur, prev, (a) => a.type === "expense" && ["operating"].includes(a.subtype));
  const fin = groupRows(accts, cur, prev, (a) => a.type === "expense" && ["finance", "depreciation"].includes(a.subtype));
  const tax = groupRows(accts, cur, prev, (a) => a.subtype === "tax");
  const other = groupRows(accts, cur, prev, (a) => a.type === "expense" && !["operating", "finance", "depreciation", "cogs", "tax"].includes(a.subtype));
  const val = (rows: Cell[][], i: number) => colSum(rows, i);
  const v = (i: number) => {
    const income = r2(val(inc, i) - val(ret, i));
    const gross = r2(income - val(cogs, i));
    const op = r2(gross - val(opx, i) - val(other, i));
    const before = r2(op - val(fin, i));
    return { income, gross, op, before, net: r2(before - val(tax, i)) };
  };
  const c = v(1), pv = cmp ? v(2) : null;
  const line = (label: string, a: number, b?: number): Cell[] => (cmp ? [label, a, b ?? 0] : [label, a]);
  doc.sections.push({ id: "summary", title: "Summary", columns: cols("Particulars"), rows: [
    line("Total income (after returns)", c.income, pv?.income), line("Less: cost of goods sold", -val(cogs, 1), pv ? -val(cogs, 2) : 0), line("Gross profit", c.gross, pv?.gross),
    line("Less: operating expenses", -(val(opx, 1) + val(other, 1)), pv ? -(val(opx, 2) + val(other, 2)) : 0), line("Operating profit", c.op, pv?.op),
    line("Less: finance costs and depreciation", -val(fin, 1), pv ? -val(fin, 2) : 0), line("Profit before tax", c.before, pv?.before), line("Less: income tax", -val(tax, 1), pv ? -val(tax, 2) : 0),
  ], totals: line("Net profit", c.net, pv?.net) });
  const add = (id: string, title: string, rows: Cell[][], tot: string) => rows.length && doc.sections.push({ id, title, columns: cols("Account"), rows, totals: total(tot, rows, cmp) });
  add("income", "Income", inc, "Total income");
  add("returns", "Less: sales returns & credit notes", ret, "Total returns");
  add("cogs", "Cost of goods sold", cogs, "Total cost of goods");
  add("opex", "Operating expenses", [...opx, ...other], "Total operating expenses");
  add("fin", "Finance costs & depreciation", fin, "Total");
  add("tax", "Income tax", tax, "Total income tax");
  doc.kpis = [{ label: "Income", value: c.income, kind: "money" }, { label: "Gross profit", value: c.gross, kind: "money" }, { label: "Net profit", value: c.net, kind: "money" }, { label: "Expenses", value: r2(c.income - c.net), kind: "money" }];
  doc.notes.push("Cash-basis items and non-GST sales are included exactly as posted. Closing entries are left out so a closed year still shows its profit.");
  return doc;
}

// ── Balance sheet ────────────────────────────────────────────────────────────────────────────────────────────────────────────
export async function balanceSheet(owner: Owner, p: ReportParams): Promise<BooksDoc> {
  const asOf = p.asOf && isDate(p.asOf) ? p.asOf : p.to && isDate(p.to) ? p.to : (() => { const r = fyRange(p.fy ?? currentFy()); return r.to > todayISO() && !p.fy ? todayISO() : r.to; })();
  const accts = await listAccounts(owner);
  const cmp = !!p.compare;
  const cur = await balMap(owner, { to: asOf });
  const prevDate = addDays(asOf, -365);
  const prev = cmp ? await balMap(owner, { to: prevDate }) : null;
  const doc = await head(owner, "bs", "Balance sheet", `As at ${fmtDate(asOf)}`, `${fyOf(asOf)}-04-01`, asOf);
  const cols = (first: string) => (cmp ? [text(first), ...money([fmtDate(asOf), fmtDate(prevDate)])] : [text(first), ...money(["Amount"])]);
  const by = (sub: string[], neg = false) => groupRows(accts, cur, prev, (a) => sub.includes(a.subtype), neg ? -1 : 1);
  const cashRows = by(["cash", "bank"]);
  const recv = by(["receivable"]);
  const inv = by(["inventory"]);
  const otherCa = by(["current_asset", "gst_input", "tds_receivable"]);
  const fixed = by(["fixed_asset"]);
  const accum = groupRows(accts, cur, prev, (a) => a.subtype === "accum_dep", -1);
  const assetKnown = ["cash", "bank", "receivable", "inventory", "current_asset", "gst_input", "tds_receivable", "fixed_asset", "accum_dep"];
  const assetMisc = groupRows(accts, cur, prev, (a) => a.type === "asset" && !assetKnown.includes(a.subtype));
  const pay = by(["payable"]);
  const otherCl = by(["gst_output", "tds_payable", "current_liability"]);
  const liabMisc = groupRows(accts, cur, prev, (a) => a.type === "liability" && !["payable", "gst_output", "tds_payable", "current_liability", "long_term"].includes(a.subtype));
  const lt = by(["long_term"]);
  const capital = by(["capital", "opening"]);
  const draw = groupRows(accts, cur, prev, (a) => a.subtype === "drawings", -1);
  const retained = by(["retained"]);
  // profit not yet moved to retained earnings by a year-end close
  const pl = (m: Map<number, Bal>) => r2(accts.filter((a) => a.type === "income" || a.type === "expense").reduce((s, a) => s - dc(m, a.id), 0));
  const eqOther = groupRows(accts, cur, prev, (a) => a.type === "equity" && !["capital", "opening", "drawings", "retained"].includes(a.subtype));
  const profitRow: Cell[] = cmp ? ["Profit for the year (not yet closed)", pl(cur), pl(prev!)] : ["Profit for the year (not yet closed)", pl(cur)];
  const fa = [...fixed, ...accum];
  const caRows = [...cashRows, ...recv, ...inv, ...otherCa, ...assetMisc];
  const sec = (id: string, title: string, rows: Cell[][], tot: string) => rows.length && doc.sections.push({ id, title, columns: cols("Account"), rows, totals: total(tot, rows, cmp) });
  sec("ca", "Assets - current (cash, money owed to you, stock)", caRows, "Total current assets");
  sec("fa", "Assets - fixed (net of depreciation)", fa, "Total fixed assets");
  const A = (i: number) => r2(colSum(caRows, i) + colSum(fa, i));
  sec("cl", "Liabilities - current (what you owe soon)", [...pay, ...otherCl, ...liabMisc], "Total current liabilities");
  sec("ltl", "Liabilities - loans (long term)", lt, "Total loans");
  const eqRows = [...capital, ...draw, ...retained, ...eqOther, profitRow];
  sec("eq", "Owner's equity", eqRows, "Total equity");
  const L = (i: number) => r2(colSum([...pay, ...otherCl, ...liabMisc, ...lt], i) + colSum(eqRows, i));
  doc.sections.push({ id: "check", title: "Totals", columns: cols("Check"), rows: [cmp ? ["Total assets", A(1), A(2)] : ["Total assets", A(1)], cmp ? ["Total liabilities + equity", L(1), L(2)] : ["Total liabilities + equity", L(1)]], totals: cmp ? ["Difference (should be 0)", r2(A(1) - L(1)), r2(A(2) - L(2))] : ["Difference (should be 0)", r2(A(1) - L(1))] });
  doc.kpis = [{ label: "Total assets", value: A(1), kind: "money" }, { label: "Total liabilities", value: r2(L(1) - colSum(eqRows, 1)), kind: "money" }, { label: "Owner's equity", value: colSum(eqRows, 1), kind: "money" }, { label: "Cash & bank", value: colSum(cashRows, 1), kind: "money" }];
  doc.notes.push("Fixed assets are shown after deducting accumulated depreciation. Drawings reduce the owner's equity.");
  if (Math.abs(A(1) - L(1)) > 0.01) doc.notes.push("The two sides differ - an account may be outside the standard groups. Check Accounts > Trial balance.");
  return doc;
}

// ── Cash flow (indirect) ────────────────────────────────────────────────────────────────────────────────────────────────────
export async function cashFlow(owner: Owner, p: ReportParams): Promise<BooksDoc> {
  const range = resolveRange(p);
  const accts = await listAccounts(owner);
  const begin = await balMap(owner, { to: addDays(range.from, -1), alwaysOpening: true });
  const end = await balMap(owner, { to: range.to, alwaysOpening: true });
  const delta = (a: Account) => r2(dc(end, a.id) - dc(begin, a.id));
  const sumDelta = (f: (a: Account) => boolean) => r2(accts.filter(f).reduce((s, a) => s + delta(a), 0));
  const isCash = (a: Account) => a.type === "asset" && CASH_SUBTYPES.includes(a.subtype);
  const wcAssets = (sub: string[]) => (a: Account) => a.type === "asset" && sub.includes(a.subtype);
  const doc = await head(owner, "cf", "Cash flow statement", range.label, range.from, range.to);
  // net profit = movement on retained earnings + income + expense accounts (so it also reconciles after a year-end close)
  const npD = sumDelta((a) => a.type === "income" || a.type === "expense" || a.subtype === "retained");
  const net = r2(-npD);
  const dep = r2(-sumDelta((a) => a.subtype === "accum_dep"));
  const recv = r2(-sumDelta(wcAssets(["receivable"])));
  const inv = r2(-sumDelta(wcAssets(["inventory"])));
  const knownA = ["cash", "bank", "receivable", "inventory", "fixed_asset", "accum_dep"];
  const otherA = r2(-sumDelta((a) => a.type === "asset" && !knownA.includes(a.subtype)));
  const pay = r2(-sumDelta((a) => a.type === "liability" && a.subtype === "payable"));
  const otherL = r2(-sumDelta((a) => a.type === "liability" && a.subtype !== "payable" && a.subtype !== "long_term"));
  const operating = r2(net + dep + recv + inv + otherA + pay + otherL);
  const fixedBuy = r2(-sumDelta((a) => a.subtype === "fixed_asset"));
  const investing = fixedBuy;
  const capital = r2(-sumDelta((a) => a.type === "equity" && ["capital", "opening"].includes(a.subtype)));
  const draw = r2(-sumDelta((a) => a.subtype === "drawings"));
  const loans = r2(-sumDelta((a) => a.type === "liability" && a.subtype === "long_term"));
  const eqOther = r2(-sumDelta((a) => a.type === "equity" && !["capital", "opening", "drawings", "retained"].includes(a.subtype)));
  const financing = r2(capital + draw + loans + eqOther);
  const change = r2(operating + investing + financing);
  const openCash = r2(accts.filter(isCash).reduce((s, a) => s + dc(begin, a.id), 0));
  const closeCash = r2(accts.filter(isCash).reduce((s, a) => s + dc(end, a.id), 0));
  const cols = [text("Particulars"), ...money(["Amount"])];
  doc.sections.push(
    { id: "op", title: "Cash from running the business", columns: cols, rows: [["Net profit", net], ["Add back: depreciation (not a cash cost)", dep], ["Increase in money owed to you", recv], ["Increase in stock", inv], ["Other current assets (GST credit, TDS, advances)", otherA], ["Increase in what you owe suppliers", pay], ["Other current liabilities (GST payable, TDS, advances received)", otherL]], totals: ["Net cash from operations", operating] },
    { id: "inv", title: "Cash from buying or selling assets", columns: cols, rows: [["Purchase of equipment and other fixed assets", fixedBuy]], totals: ["Net cash from investing", investing] },
    { id: "fin", title: "Cash from owners and lenders", columns: cols, rows: [["Capital introduced", capital], ["Drawings taken", draw], ["Loans taken / repaid", loans], ["Other equity movements", eqOther]], totals: ["Net cash from financing", financing] },
    { id: "net", title: "Cash position", columns: cols, rows: [["Opening cash and bank balance", openCash], ["Net change in cash", change]], totals: ["Closing cash and bank balance", closeCash] },
  );
  doc.kpis = [{ label: "From operations", value: operating, kind: "money" }, { label: "Investing", value: investing, kind: "money" }, { label: "Financing", value: financing, kind: "money" }, { label: "Closing cash", value: closeCash, kind: "money" }];
  if (Math.abs(openCash + change - closeCash) > 0.01) doc.notes.push(`Cash movement does not reconcile by ${r2(closeCash - openCash - change).toFixed(2)} - check for entries posted straight to cash or bank accounts of an unusual type.`);
  else doc.notes.push("Reconciled: opening cash plus the net change equals the closing balance in your cash and bank accounts.");
  return doc;
}

// ── Trial balance ────────────────────────────────────────────────────────────────────────────────────────────────────────────
export async function trialBalance(owner: Owner, p: ReportParams): Promise<BooksDoc> {
  const asOf = p.asOf && isDate(p.asOf) ? p.asOf : p.to && isDate(p.to) ? p.to : resolveRange(p).to;
  const accts = await listAccounts(owner);
  const bal = await balMap(owner, { to: asOf });
  const doc = await head(owner, "tb", "Trial balance", `As at ${fmtDate(asOf)}`, `${fyOf(asOf)}-04-01`, asOf);
  const rows: Cell[][] = [];
  let dr = 0, cr = 0;
  for (const a of accts) {
    const v = dc(bal, a.id);
    if (Math.abs(v) < 0.005) continue;
    rows.push([a.code, a.name, SUBTYPE_LABEL[a.subtype] ?? a.type, v > 0 ? v : 0, v < 0 ? -v : 0]);
    if (v > 0) dr += v; else cr -= v;
  }
  doc.sections.push({ id: "tb", title: "All accounts with a balance", columns: [text("Code"), text("Account"), text("Group"), ...money(["Debit", "Credit"])], rows, totals: ["", "Total", "", r2(dr), r2(cr)] });
  doc.kpis = [{ label: "Total debits", value: r2(dr), kind: "money" }, { label: "Total credits", value: r2(cr), kind: "money" }];
  doc.notes.push(Math.abs(dr - cr) < 0.01 ? "Debits equal credits - the books are in balance." : "Debits and credits differ - please contact support.");
  return doc;
}

// ── Account ledger ───────────────────────────────────────────────────────────────────────────────────────────────────────────
export async function accountLedger(owner: Owner, p: ReportParams): Promise<BooksDoc> {
  const range = resolveRange(p);
  const accts = await listAccounts(owner);
  const a = accts.find((x) => x.id === p.account) ?? accts.find((x) => x.sys_key === "cash") ?? accts[0];
  const doc = await head(owner, "ledger", `Ledger - ${a ? `${a.code} ${a.name}` : "account"}`, range.label, range.from, range.to);
  if (!a) return doc;
  const open = await query<{ b: number | null }>(
    `SELECT SUM(l.debit - l.credit) AS b FROM sky_books_lines l JOIN sky_books_journal j ON j.id = l.journal_id WHERE j.owner_role = ? AND j.owner_id = ? AND l.account_id = ? AND j.entry_date < ?`, [owner.role, owner.id, a.id, range.from]);
  const lines = await query<{ entry_date: string; entry_no: string; memo: string; ref_text: string; debit: number; credit: number; note: string }>(
    `SELECT j.entry_date, j.entry_no, j.memo, j.ref_text, l.debit, l.credit, l.note FROM sky_books_lines l JOIN sky_books_journal j ON j.id = l.journal_id
     WHERE j.owner_role = ? AND j.owner_id = ? AND l.account_id = ? AND j.entry_date BETWEEN ? AND ? ORDER BY j.entry_date, j.id, l.id LIMIT 3000`, [owner.role, owner.id, a.id, range.from, range.to]);
  const debitNormal = a.type === "asset" || a.type === "expense";
  let run = r2(Number(open[0]?.b ?? 0));
  const show = (v: number) => (debitNormal ? v : -v);
  const rows: Cell[][] = [[range.from, "", "Opening balance", "", 0, 0, show(run)]];
  let td = 0, tc = 0;
  for (const l of lines) {
    run = r2(run + l.debit - l.credit);
    td += l.debit; tc += l.credit;
    rows.push([l.entry_date, l.entry_no, l.memo, l.ref_text, l.debit, l.credit, show(run)]);
  }
  doc.sections.push({ id: "ledger", title: `${a.code} ${a.name}`, columns: [{ label: "Date", kind: "date" }, text("Entry"), text("Narration"), text("Reference"), ...money(["Debit", "Credit", "Balance"])], rows, totals: ["", "", "Closing balance", "", r2(td), r2(tc), show(run)], truncated: lines.length >= 3000 });
  doc.kpis = [{ label: "Debits", value: r2(td), kind: "money" }, { label: "Credits", value: r2(tc), kind: "money" }, { label: "Closing balance", value: show(run), kind: "money" }];
  return doc;
}

export async function dayBook(owner: Owner, p: ReportParams): Promise<BooksDoc> {
  const range = resolveRange(p);
  const doc = await head(owner, "daybook", "Day book", range.label, range.from, range.to);
  const q = p.q?.trim();
  const rows = await query<{ entry_date: string; entry_no: string; memo: string; source: string; code: string; name: string; debit: number; credit: number }>(
    `SELECT j.entry_date, j.entry_no, j.memo, j.source, a.code, a.name, l.debit, l.credit FROM sky_books_journal j JOIN sky_books_lines l ON l.journal_id = j.id JOIN sky_books_accounts a ON a.id = l.account_id
     WHERE j.owner_role = ? AND j.owner_id = ? AND j.entry_date BETWEEN ? AND ? ${q ? "AND (j.memo LIKE ? OR j.ref_text LIKE ? OR a.name LIKE ?)" : ""} ORDER BY j.entry_date, j.id, l.id LIMIT 4000`,
    q ? [owner.role, owner.id, range.from, range.to, `%${q}%`, `%${q}%`, `%${q}%`] : [owner.role, owner.id, range.from, range.to]);
  const td = r2(rows.reduce((s, r) => s + r.debit, 0)), tc = r2(rows.reduce((s, r) => s + r.credit, 0));
  doc.sections.push({ id: "daybook", title: "Journal entries", columns: [{ label: "Date", kind: "date" }, text("Entry"), text("Narration"), text("From"), text("Account"), ...money(["Debit", "Credit"])], rows: rows.map((r) => [r.entry_date, r.entry_no, r.memo, r.source, `${r.code} ${r.name}`, r.debit, r.credit]), totals: ["", "", "", "", "Total", td, tc], truncated: rows.length >= 4000 });
  doc.kpis = [{ label: "Lines", value: rows.length, kind: "num" }, { label: "Total", value: td, kind: "money" }];
  return doc;
}

// ── GST summary ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
const HEADS = [["cgst", "CGST"], ["sgst", "SGST / UTGST"], ["igst", "IGST"]] as const;
export async function gstSummary(owner: Owner, p: ReportParams): Promise<BooksDoc> {
  const range = resolveRange(p);
  const accts = await listAccounts(owner);
  const bal = await balMap(owner, { from: range.from, to: range.to, excludeClosing: true });
  const all = await balMap(owner, { to: range.to });
  const doc = await head(owner, "gst", "GST summary (working sheet)", range.label, range.from, range.to);
  const key = (k: string) => accts.find((a) => a.sys_key === k);
  const out = (h: string) => { const a = key(`gst_out_${h}`); return a ? r2(-dc(bal, a.id)) : 0; };
  const inn = (h: string) => { const a = key(`gst_in_${h}`); return a ? dc(bal, a.id) : 0; };
  const gen = key("gst_out_generic"), cess = key("gst_out_cess");
  const rows: Cell[][] = HEADS.map(([h, l]) => [l, out(h), inn(h), r2(out(h) - inn(h))]);
  if (cess) rows.push(["Cess", r2(-dc(bal, cess.id)), 0, r2(-dc(bal, cess.id))]);
  if (gen && Math.abs(dc(bal, gen.id)) > 0.004) rows.push(["Platform receipts (heads not split)", r2(-dc(bal, gen.id)), 0, r2(-dc(bal, gen.id))]);
  const tOut = colSum(rows, 1), tIn = colSum(rows, 2);
  doc.sections.push({ id: "gst", title: "Tax collected, credit and net", columns: [text("Tax"), ...money(["Collected (output)", "Credit (input)", "Net"])], rows, totals: ["Total", tOut, tIn, r2(tOut - tIn)] });
  // GSTR-3B style table 3.1 / 4
  const taxable = r2(accts.filter((a) => a.type === "income" && a.subtype !== "sales_return").reduce((s, a) => s - dc(bal, a.id), 0) + accts.filter((a) => a.subtype === "sales_return").reduce((s, a) => s + dc(bal, a.id) * -1, 0));
  doc.sections.push({ id: "3b", title: "GSTR-3B working figures", hint: "Outward supplies (3.1) and eligible credit (4) from your books", columns: [text("Item"), ...money(["Value"])], rows: [["3.1(a) Outward taxable supplies (net of returns)", taxable], ["Output tax (CGST + SGST + IGST + cess)", tOut], ["4(A)(5) Input tax credit available", tIn], ["Net tax payable in cash (if positive)", Math.max(0, r2(tOut - tIn))], ["Excess credit to carry forward", Math.max(0, r2(tIn - tOut))]] });
  // month by month
  const months = await query<{ ym: string; acct: number; d: number; c: number }>(
    `SELECT DATE_FORMAT(j.entry_date, '%Y-%m') AS ym, l.account_id AS acct, SUM(l.debit) AS d, SUM(l.credit) AS c FROM sky_books_lines l JOIN sky_books_journal j ON j.id = l.journal_id
     WHERE j.owner_role = ? AND j.owner_id = ? AND j.entry_date BETWEEN ? AND ? AND j.is_closing = 0 GROUP BY ym, l.account_id ORDER BY ym`, [owner.role, owner.id, range.from, range.to]);
  const outIds = new Set(accts.filter((a) => a.subtype === "gst_output").map((a) => a.id));
  const inIds = new Set(accts.filter((a) => a.subtype === "gst_input").map((a) => a.id));
  const incIds = new Set(accts.filter((a) => a.type === "income" && !["sales_return", "round", "platform", "other_income"].includes(a.subtype)).map((a) => a.id));
  const byM = new Map<string, { sales: number; out: number; inn: number }>();
  for (const r of months) {
    const m = byM.get(r.ym) ?? { sales: 0, out: 0, inn: 0 };
    if (incIds.has(r.acct)) m.sales += r.c - r.d;
    if (outIds.has(r.acct)) m.out += r.c - r.d;
    if (inIds.has(r.acct)) m.inn += r.d - r.c;
    byM.set(r.ym, m);
  }
  const mrows: Cell[][] = [...byM.entries()].map(([ym, m]) => [ym, r2(m.sales), r2(m.out), r2(m.inn), r2(m.out - m.inn)]);
  doc.sections.push({ id: "months", title: "Month by month", columns: [text("Month"), ...money(["Sales (taxable)", "Output tax", "Input credit", "Net payable"])], rows: mrows, totals: ["Total", colSum(mrows, 1), colSum(mrows, 2), colSum(mrows, 3), colSum(mrows, 4)] });
  const carry = r2(accts.filter((a) => a.subtype === "gst_input").reduce((s, a) => s + dc(all, a.id), 0) + accts.filter((a) => a.subtype === "gst_output").reduce((s, a) => s + dc(all, a.id), 0));
  doc.kpis = [{ label: "Output tax", value: tOut, kind: "money" }, { label: "Input credit", value: tIn, kind: "money" }, { label: "Net for the period", value: r2(tOut - tIn), kind: "money" }, { label: "Balance due to GST (all time)", value: r2(-carry), kind: "money" }];
  doc.notes.push("A working sheet from your books, not a filed return. Compare with GSTR-2B before claiming credit. Estimate - verify with a CA.");
  return doc;
}

// ── Party balances & ageing ──────────────────────────────────────────────────────────────────────────────────────────────────
export async function partyBalances(owner: Owner, p: ReportParams): Promise<BooksDoc> {
  const asOf = p.asOf && isDate(p.asOf) ? p.asOf : todayISO();
  const doc = await head(owner, "parties", "Party balances", `As at ${fmtDate(asOf)}`, "", asOf);
  const rows = await query<{ id: number; name: string; kind: string; ar: number; ap: number }>(
    `SELECT p.id, p.name, p.kind,
       COALESCE(SUM(CASE WHEN a.subtype = 'receivable' THEN l.debit - l.credit END), 0) AS ar,
       COALESCE(SUM(CASE WHEN a.subtype = 'payable' THEN l.credit - l.debit END), 0) AS ap
     FROM sky_books_parties p JOIN sky_books_lines l ON l.party_id = p.id JOIN sky_books_journal j ON j.id = l.journal_id AND j.entry_date <= ? JOIN sky_books_accounts a ON a.id = l.account_id AND a.subtype IN ('receivable','payable')
     WHERE p.owner_role = ? AND p.owner_id = ? GROUP BY p.id, p.name, p.kind HAVING ABS(ar) > 0.004 OR ABS(ap) > 0.004 ORDER BY ar DESC, ap DESC`, [asOf, owner.role, owner.id]);
  const out: Cell[][] = rows.map((r) => [r.name, r.kind, r2(r.ar), r2(r.ap), r2(r.ar - r.ap)]);
  doc.sections.push({ id: "parties", title: "Customers and suppliers", columns: [text("Party"), text("Type"), ...money(["Owes you", "You owe", "Net"])], rows: out, totals: ["Total", "", colSum(out, 2), colSum(out, 3), colSum(out, 4)] });
  doc.kpis = [{ label: "Customers owe you", value: colSum(out, 2), kind: "money" }, { label: "You owe suppliers", value: colSum(out, 3), kind: "money" }];
  return doc;
}

const BUCKETS = ["Not yet due / 0-30", "31-60 days", "61-90 days", "Over 90 days"];
export async function ageing(owner: Owner, p: ReportParams): Promise<BooksDoc> {
  const asOf = p.asOf && isDate(p.asOf) ? p.asOf : todayISO();
  const doc = await head(owner, "aging", "Receivable & payable ageing", `As at ${fmtDate(asOf)}`, "", asOf);
  const lines = await query<{ party: number | null; name: string | null; sub: string; entry_date: string; debit: number; credit: number }>(
    `SELECT l.party_id AS party, p.name, a.subtype AS sub, j.entry_date, l.debit, l.credit FROM sky_books_lines l JOIN sky_books_journal j ON j.id = l.journal_id AND j.entry_date <= ?
     JOIN sky_books_accounts a ON a.id = l.account_id AND a.subtype IN ('receivable','payable') LEFT JOIN sky_books_parties p ON p.id = l.party_id
     WHERE j.owner_role = ? AND j.owner_id = ? ORDER BY j.entry_date DESC, j.id DESC`, [asOf, owner.role, owner.id]);
  const age = (d: string) => Math.round((new Date(`${asOf}T00:00:00`).getTime() - new Date(`${d}T00:00:00`).getTime()) / 86_400_000);
  const run = (kind: "receivable" | "payable") => {
    const per = new Map<string, { name: string; net: number; items: { d: string; amt: number }[] }>();
    for (const l of lines.filter((x) => x.sub === kind)) {
      const k = String(l.party ?? 0);
      const e = per.get(k) ?? { name: l.name ?? "Unassigned", net: 0, items: [] };
      const v = kind === "receivable" ? l.debit - l.credit : l.credit - l.debit;
      e.net += v;
      if (v > 0) e.items.push({ d: l.entry_date, amt: v });
      per.set(k, e);
    }
    const rows: Cell[][] = [];
    for (const e of per.values()) {
      let left = r2(e.net);
      if (left < 0.005) continue;
      const b = [0, 0, 0, 0];
      for (const it of e.items) { // newest documents are what is still unpaid
        if (left <= 0) break;
        const take = Math.min(left, it.amt);
        const a = age(it.d);
        b[a <= 30 ? 0 : a <= 60 ? 1 : a <= 90 ? 2 : 3]! += take;
        left = r2(left - take);
      }
      if (left > 0.005) b[3]! += left;
      rows.push([e.name, ...b.map(r2), r2(b.reduce((s, x) => s + x, 0))]);
    }
    return rows.sort((a, b) => Number(b[5]) - Number(a[5]));
  };
  for (const [kind, title] of [["receivable", "Money owed to you"], ["payable", "Money you owe"]] as const) {
    const rows = run(kind);
    doc.sections.push({ id: kind, title, columns: [text("Party"), ...money([...BUCKETS, "Total"])], rows, totals: ["Total", ...[1, 2, 3, 4, 5].map((i) => colSum(rows, i))] });
    doc.kpis.push({ label: kind === "receivable" ? "Receivable" : "Payable", value: colSum(rows, 5), kind: "money" });
  }
  doc.notes.push("Ageing treats the most recent documents as the unpaid ones (payments are matched to the oldest first).");
  return doc;
}

export async function buildReport(owner: Owner, id: ReportId, p: ReportParams): Promise<BooksDoc> {
  switch (id) {
    case "pnl": return profitLoss(owner, p);
    case "bs": return balanceSheet(owner, p);
    case "cf": return cashFlow(owner, p);
    case "tb": return trialBalance(owner, p);
    case "ledger": return accountLedger(owner, p);
    case "daybook": return dayBook(owner, p);
    case "gst": return gstSummary(owner, p);
    case "parties": return partyBalances(owner, p);
    case "aging": return ageing(owner, p);
  }
}

/** Compact numbers for the dashboard. */
export async function overview(owner: Owner) {
  const accts = await listAccounts(owner);
  const fy = currentFy();
  const r = fyRange(fy);
  const all = await balMap(owner, { to: todayISO() });
  const per = await balMap(owner, { from: r.from, to: r.to, excludeClosing: true });
  const sumN = (f: (a: Account) => boolean, m: Map<number, Bal>) => r2(accts.filter(f).reduce((s, a) => s + nat(a, m), 0));
  const income = sumN((a) => a.type === "income", per);
  const expense = sumN((a) => a.type === "expense", per);
  const outBal = sumN((a) => a.subtype === "gst_output", all);
  const inBal = sumN((a) => a.subtype === "gst_input", all);
  // monthly income vs expense for the chart
  const rows = await query<{ ym: string; t: string; v: number }>(
    `SELECT DATE_FORMAT(j.entry_date, '%Y-%m') AS ym, a.type AS t, SUM(CASE WHEN a.type = 'income' THEN l.credit - l.debit ELSE l.debit - l.credit END) AS v
     FROM sky_books_lines l JOIN sky_books_journal j ON j.id = l.journal_id JOIN sky_books_accounts a ON a.id = l.account_id
     WHERE j.owner_role = ? AND j.owner_id = ? AND j.is_closing = 0 AND a.type IN ('income','expense') AND j.entry_date BETWEEN ? AND ? GROUP BY ym, a.type ORDER BY ym`, [owner.role, owner.id, r.from, r.to]);
  const months: string[] = [];
  for (let i = 0; i < 12; i++) { const m = ((3 + i) % 12) + 1; months.push(`${m >= 4 ? fy : fy + 1}-${String(m).padStart(2, "0")}`); }
  const inc = months.map((m) => r2(rows.find((x) => x.ym === m && x.t === "income")?.v ?? 0));
  const exp = months.map((m) => r2(rows.find((x) => x.ym === m && x.t === "expense")?.v ?? 0));
  return {
    fy, income, expense, profit: r2(income - expense),
    cash: sumN((a) => a.type === "asset" && CASH_SUBTYPES.includes(a.subtype), all),
    receivable: sumN((a) => a.subtype === "receivable", all),
    payable: sumN((a) => a.subtype === "payable", all),
    gstDue: r2(outBal - inBal),
    tdsDue: sumN((a) => a.subtype === "tds_payable", all),
    months: months.map((m) => `${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(m.slice(5)) - 1]}`),
    incomeSeries: inc, expenseSeries: exp,
    hasData: all.size > 0,
  };
}
export type { Section };
void ayLabel;
