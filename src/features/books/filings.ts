import "server-only";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { createHash, randomBytes } from "node:crypto";
import { exec, one, query } from "@/lib/db";
import { emitEvent } from "@/features/automation/emit";
import { notify } from "@/features/notifications/notify";
import { createCase } from "@/features/docmgmt/core";
import { ALLOWED_EXT, MAX_FILE_BYTES } from "@/features/docmgmt/types";
import { BooksError, ensureBooks, type Settings } from "./core";
import {
  addDays, checklistFor, currentFy, daysUntil, FILING_KINDS, filingKindLabel, fmtDate, fyLabel, fyRange, isDate, isOpenFiling, MONTHS, suggestItrForm, todayISO, type Owner,
} from "./types";

// ── deadlines (the returns calendar) ─────────────────────────────────────────────────────────────────────────────────────────
type Rule = { rule_key: string; form_code: string; title: string; category: string; frequency: "monthly" | "quarterly" | "annual"; applies: string; due_day: number; due_month: number | null; month_offset: number; pct: number | null; note: string };

const appliesTo = (rule: string, s: Settings) => {
  const company = s.entity_type === "company";
  switch (rule) {
    case "all": return true;
    case "gst": return !!s.gst_registered;
    case "gst_monthly": return !!s.gst_registered && s.gst_filing === "monthly";
    case "gst_qrmp": return !!s.gst_registered && s.gst_filing === "quarterly";
    case "tds": return !!s.tds_deductor;
    case "audit": return !!s.audit_applicable && !company;
    case "no_audit": return !s.audit_applicable && !company;
    case "company": return company;
    case "non_presumptive": return s.presumptive === "none" && !company;
    default: return true;
  }
};
const lastDay = (y: number, m: number) => new Date(y, m, 0).getDate();
const ymd = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, "0")}-${String(Math.min(d, lastDay(y, m))).padStart(2, "0")}`;
const addMonths = (y: number, m: number, n: number) => { const t = y * 12 + (m - 1) + n; return { y: Math.floor(t / 12), m: (t % 12) + 1 }; };

/** Every due date a rule produces inside financial year `fy`. */
function periodsFor(r: Rule, fy: number): { label: string; due: string }[] {
  const out: { label: string; due: string }[] = [];
  if (r.frequency === "annual") {
    const y = fy + r.month_offset;
    out.push({ label: fyLabel(fy), due: ymd(y, r.due_month ?? 3, r.due_day) });
  } else if (r.frequency === "monthly") {
    for (let i = 0; i < 12; i++) {
      const pm = ((3 + i) % 12) + 1, py = pm >= 4 ? fy : fy + 1;
      const d = addMonths(py, pm, r.month_offset);
      out.push({ label: `${MONTHS[pm - 1]} ${py}`, due: ymd(d.y, d.m, r.due_day) });
    }
  } else {
    for (let q = 0; q < 4; q++) {
      const endM = ((5 + q * 3) % 12) + 1; // Jun, Sep, Dec, Mar
      const endY = endM >= 4 ? fy : fy + 1;
      const extra = r.rule_key === "tds_return" && q === 3 ? 1 : 0; // Q4 TDS return is due 31 May
      const d = addMonths(endY, endM, r.month_offset + extra);
      out.push({ label: `Q${q + 1} ${fyLabel(fy)}`, due: ymd(d.y, d.m, r.due_day) });
    }
  }
  return out;
}

/** Creates the owner's calendar for a financial year from the statutory rules and their profile (GST registered? TDS? audit?). Removes pending rows that no longer apply. */
export async function syncDeadlines(owner: Owner, fy: number): Promise<number> {
  const s = await ensureBooks(owner);
  const rules = await query<Rule>("SELECT rule_key, form_code, title, category, frequency, applies, due_day, due_month, month_offset, pct, note FROM sky_books_due_rules WHERE is_active = 1 AND effective_from <= ? ORDER BY id", [fyRange(fy).to]);
  const want = new Map<string, { rule: Rule; label: string; due: string }>();
  const since = String((s as Settings & { created_at?: string }).created_at ?? "").slice(0, 10);
  for (const r of rules) {
    if (!appliesTo(r.applies, s)) continue;
    // periodic returns that fell due before the books were opened are history, not to-dos (annual ITR / ROC dates are always kept)
    for (const p of periodsFor(r, fy)) if ((r.frequency === "annual" && r.category !== "advance_tax") || !since || p.due >= since) want.set(`${r.rule_key}|${p.label}`, { rule: r, ...p });
  }
  let added = 0;
  for (const [, w] of want) {
    const res = await exec(
      `INSERT IGNORE INTO sky_books_deadlines (owner_role, owner_id, rule_key, form_code, title, category, period_label, fy, due_date) VALUES (?,?,?,?,?,?,?,?,?)`,
      [owner.role, owner.id, w.rule.rule_key, w.rule.form_code, `${w.rule.title} - ${w.label}`.slice(0, 190), w.rule.category, w.label, fy, w.due],
    );
    added += res.affectedRows;
  }
  const have = await query<{ id: number; rule_key: string; period_label: string }>("SELECT id, rule_key, period_label FROM sky_books_deadlines WHERE owner_role = ? AND owner_id = ? AND fy = ? AND status = 'pending' AND filing_id IS NULL", [owner.role, owner.id, fy]);
  const stale = have.filter((h) => !want.has(`${h.rule_key}|${h.period_label}`)).map((h) => h.id);
  if (stale.length) await exec("DELETE FROM sky_books_deadlines WHERE id IN (?)", [stale]);
  return added;
}

export type Deadline = { id: number; rule_key: string; form_code: string; title: string; category: string; period_label: string; fy: number; due_date: string; status: string; filing_id: number | null; last_reminder_days: number | null };
export async function listDeadlines(owner: Owner, o: { fy?: number; status?: string; category?: string; limit?: number } = {}): Promise<Deadline[]> {
  const w = ["owner_role = ?", "owner_id = ?"];
  const p: unknown[] = [owner.role, owner.id];
  if (o.fy) { w.push("fy = ?"); p.push(o.fy); }
  if (o.status) { w.push("status = ?"); p.push(o.status); }
  if (o.category) { w.push("category = ?"); p.push(o.category); }
  return query<Deadline>(`SELECT id, rule_key, form_code, title, category, period_label, fy, DATE_FORMAT(due_date,'%Y-%m-%d') AS due_date, status, filing_id, last_reminder_days FROM sky_books_deadlines WHERE ${w.join(" AND ")} ORDER BY due_date, id LIMIT ?`, [...p, o.limit ?? 400]);
}
export async function upcomingDeadlines(owner: Owner, n = 6): Promise<Deadline[]> {
  return query<Deadline>(
    `SELECT id, rule_key, form_code, title, category, period_label, fy, DATE_FORMAT(due_date,'%Y-%m-%d') AS due_date, status, filing_id, last_reminder_days FROM sky_books_deadlines
     WHERE owner_role = ? AND owner_id = ? AND status = 'pending' AND due_date >= CURDATE() - INTERVAL 30 DAY ORDER BY due_date LIMIT ?`, [owner.role, owner.id, n]);
}
export async function setDeadlineStatus(owner: Owner, id: number, status: "pending" | "filed" | "skipped") {
  const r = await exec("UPDATE sky_books_deadlines SET status = ? WHERE id = ? AND owner_role = ? AND owner_id = ?", [status, id, owner.role, owner.id]);
  if (!r.affectedRows) throw new BooksError("That due date wasn't found.");
}

/** Notify at 7 / 3 / 1 / 0 days before a due date and once when it is overdue. */
export async function remindersSweep(): Promise<string> {
  const settings = await query<{ owner_role: string; owner_id: number }>("SELECT owner_role, owner_id FROM sky_books_settings WHERE seeded = 1");
  const cfg = (await one<{ cfg_value: string }>("SELECT cfg_value FROM sky_books_config WHERE cfg_key = 'reminder_days'"))?.cfg_value ?? "7,3,1,0";
  const marks = cfg.split(",").map((x) => Number(x.trim())).filter((x) => Number.isFinite(x)).sort((a, b) => b - a);
  let made = 0, sent = 0;
  const fy = currentFy();
  for (const o of settings) {
    const owner: Owner = { role: o.owner_role as Owner["role"], id: o.owner_id };
    if (owner.role === "entrepreneur") {
      const e = await one<{ is_active: number }>("SELECT is_active FROM eb_vendor_list WHERE id = ?", [owner.id]);
      if (!e?.is_active) continue;
    }
    made += (await syncDeadlines(owner, fy - 1)) + (await syncDeadlines(owner, fy));
    const due = await query<Deadline>(
      `SELECT id, rule_key, form_code, title, category, period_label, fy, DATE_FORMAT(due_date,'%Y-%m-%d') AS due_date, status, filing_id, last_reminder_days FROM sky_books_deadlines
       WHERE owner_role = ? AND owner_id = ? AND status = 'pending' AND due_date <= CURDATE() + INTERVAL ? DAY AND due_date >= CURDATE() - INTERVAL 15 DAY`, [owner.role, owner.id, marks[0] ?? 7]);
    for (const d of due) {
      const days = daysUntil(d.due_date);
      const mark = days < 0 ? -1 : marks.filter((m) => days <= m).sort((a, b) => a - b)[0] ?? 0;
      if (d.last_reminder_days !== null && d.last_reminder_days <= mark) continue;
      const when = days < 0 ? `was due ${fmtDate(d.due_date)} - it is ${-days} day(s) overdue` : days === 0 ? "is due today" : `is due on ${fmtDate(d.due_date)} (${days} day${days === 1 ? "" : "s"} left)`;
      const base = owner.role === "admin" ? "/admin/finance/calendar" : "/engine/books/calendar";
      const targets = owner.role === "admin" ? await financeStaff() : [{ role: "entrepreneur", id: owner.id }];
      await notify({ to: targets, topic: "account", kind: "deadline", title: `${d.form_code}: ${d.title.split(" - ")[0]} ${when}`, body: "Open your returns calendar to prepare it. Late fees and interest can apply after the due date.", link: base, dedupe: `books:dl:${d.id}:${mark}`, once: true, importance: days <= 1 ? "high" : "normal" });
      await exec("UPDATE sky_books_deadlines SET last_reminder_days = ? WHERE id = ?", [mark, d.id]);
      sent++;
    }
  }
  return `${settings.length} book(s) checked, ${made} due date(s) added, ${sent} reminder(s) sent`;
}
async function financeStaff() {
  const rows = await query<{ user_id: number }>(
    `SELECT DISTINCT p.user_id FROM sky_staff_profiles p JOIN sky_admin_roles r ON r.id = p.role_id LEFT JOIN sky_admin_role_perms rp ON rp.role_id = r.id AND rp.module = 'finance'
     WHERE p.status = 'active' AND (r.is_all = 1 OR rp.can_view = 1)`).catch(() => []);
  return rows.map((r) => ({ role: "admin", id: r.user_id }));
}

// ── files ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const root = () => path.resolve(process.cwd(), "storage/private/books");
export type BooksFile = { id: number; owner_role: string; owner_id: number; filing_id: number | null; item_id: number | null; kind: string; name: string; stored: string; mime: string; size: number; uploaded_by: string; created_at: string };

export async function saveBooksFile(owner: Owner, filingId: number, itemId: number | null, kind: "item" | "ack" | "attachment", file: File | null | undefined, by: string): Promise<number> {
  if (!file || typeof file === "string" || file.size === 0) throw new BooksError("Choose a file to upload.");
  if (file.size > MAX_FILE_BYTES) throw new BooksError("Files must be 15 MB or smaller.");
  const ext = (file.name.split(".").pop() ?? "").toLowerCase();
  const mime = ALLOWED_EXT[ext];
  if (!mime) throw new BooksError("Upload a PDF, image, Word, Excel, CSV, text or zip file.");
  const buf = Buffer.from(await file.arrayBuffer());
  const dir = path.join(root(), String(filingId));
  await mkdir(dir, { recursive: true });
  const stored = `${randomBytes(12).toString("hex")}.${ext}`;
  await writeFile(path.join(dir, stored), buf);
  const r = await exec(
    "INSERT INTO sky_books_files (owner_role, owner_id, filing_id, item_id, kind, name, stored, mime, size, uploaded_by) VALUES (?,?,?,?,?,?,?,?,?,?)",
    [owner.role, owner.id, filingId, itemId, kind, file.name.replace(/[^\w.\- ]/g, "_").slice(0, 190) || `file.${ext}`, `${filingId}/${stored}`, mime, buf.length, by],
  );
  void createHash;
  return r.insertId;
}
export async function readBooksFile(f: BooksFile): Promise<Buffer | null> {
  try {
    const p = path.resolve(root(), f.stored);
    if (!p.startsWith(root() + path.sep)) return null;
    return await readFile(p);
  } catch {
    return null;
  }
}
export async function getBooksFile(id: number) {
  return one<BooksFile>("SELECT * FROM sky_books_files WHERE id = ?", [id]);
}

// ── filings ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export type Filing = {
  id: number; code: string; owner_role: string; owner_id: number; kind: string; title: string; client_name: string; client_pan: string; client_type: string; fy: number; period_label: string;
  form_type: string; regime: string; status: string; due_date: string | null; deadline_id: number | null; filed_on: string | null; verified_on: string | null; ack_no: string; tax_payable: number; tax_paid: number;
  refund_amount: number; assignee_kind: string | null; assignee_id: number | null; doc_case_code: string | null; comp_json: string | null; notes: string | null; created_at: string; updated_at: string;
};
export type FilingItem = { id: number; filing_id: number; item_key: string; label: string; help: string; required: number; status: string; note: string; sort_order: number; files: BooksFile[] };

const FILING_COLS = `f.id, f.code, f.owner_role, f.owner_id, f.kind, f.title, f.client_name, f.client_pan, f.client_type, f.fy, f.period_label, f.form_type, f.regime, f.status,
  DATE_FORMAT(f.due_date,'%Y-%m-%d') AS due_date, f.deadline_id, DATE_FORMAT(f.filed_on,'%Y-%m-%d') AS filed_on, DATE_FORMAT(f.verified_on,'%Y-%m-%d') AS verified_on, f.ack_no, f.tax_payable, f.tax_paid,
  f.refund_amount, f.assignee_kind, f.assignee_id, f.doc_case_code, f.comp_json, f.notes, f.created_at, f.updated_at`;

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const makeCode = () => "FL-" + Array.from({ length: 6 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join("");

export type FilingInput = {
  kind: string; title?: string; clientName: string; clientPan?: string; clientType?: string; fy: number; periodLabel?: string; formType?: string; regime?: string; dueDate?: string | null; deadlineId?: number | null; notes?: string;
};
export async function createFiling(owner: Owner, i: FilingInput, by: string): Promise<{ id: number; code: string }> {
  if (!FILING_KINDS.some((k) => k.id === i.kind)) throw new BooksError("Pick what is being filed.");
  if (i.clientName.trim().length < 2) throw new BooksError("Who is this filing for? Add the name.");
  if (i.clientPan && !/^[A-Z]{5}\d{4}[A-Z]$/.test(i.clientPan.toUpperCase())) throw new BooksError("A PAN looks like ABCDE1234F.");
  const s = await ensureBooks(owner);
  const fy = i.fy >= 2000 ? i.fy : currentFy();
  const clientType = i.clientType || (i.kind === "itr" ? "individual" : s.entity_type === "company" ? "company" : "individual");
  const form = i.formType || (i.kind === "itr" ? suggestItrForm(s.entity_type, s.presumptive, s.presumptive !== "none" || i.clientType === "firm") : "");
  let due = i.dueDate && isDate(i.dueDate) ? i.dueDate : null;
  if (!due && i.kind === "itr") due = `${fy + 1}-${s.audit_applicable || clientType === "company" ? "10-31" : "07-31"}`;
  const code = makeCode();
  const label = filingKindLabel(i.kind);
  const title = (i.title?.trim() || `${label}${form ? ` (${form})` : ""} - ${i.periodLabel || fyLabel(fy)} - ${i.clientName.trim()}`).slice(0, 190);
  const r = await exec(
    `INSERT INTO sky_books_filings (code, owner_role, owner_id, kind, title, client_name, client_pan, client_type, fy, period_label, form_type, regime, due_date, deadline_id, notes, created_by)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [code, owner.role, owner.id, i.kind, title, i.clientName.trim().slice(0, 190), (i.clientPan ?? "").toUpperCase(), clientType, fy, (i.periodLabel ?? fyLabel(fy)).slice(0, 40), form, i.regime ?? "", due, i.deadlineId ?? null, i.notes ?? null, by],
  );
  const list = checklistFor(i.kind, form, s.presumptive, clientType);
  await exec(
    `INSERT INTO sky_books_filing_items (filing_id, item_key, label, help, required, sort_order) SELECT ?, item_key, label, help, required, sort_order FROM sky_books_checklists WHERE list_key = ? ORDER BY sort_order`,
    [r.insertId, list],
  );
  await event(r.insertId, "created", by, `${title}`);
  if (i.deadlineId) await exec("UPDATE sky_books_deadlines SET filing_id = ? WHERE id = ? AND owner_role = ? AND owner_id = ?", [r.insertId, i.deadlineId, owner.role, owner.id]);
  return { id: r.insertId, code };
}

export async function event(filingId: number, kind: string, actor: string, detail: string) {
  await exec("INSERT INTO sky_books_filing_events (filing_id, kind, actor, detail) VALUES (?,?,?,?)", [filingId, kind, actor.slice(0, 60), detail.slice(0, 500)]);
}

export async function getFiling(id: number): Promise<Filing | null> {
  return one<Filing>(`SELECT ${FILING_COLS} FROM sky_books_filings f WHERE f.id = ?`, [id]);
}
export async function getFilingByCode(code: string): Promise<Filing | null> {
  return one<Filing>(`SELECT ${FILING_COLS} FROM sky_books_filings f WHERE f.code = ?`, [code.slice(0, 12)]);
}
export async function filingItems(filingId: number): Promise<FilingItem[]> {
  const items = await query<Omit<FilingItem, "files">>("SELECT * FROM sky_books_filing_items WHERE filing_id = ? ORDER BY sort_order, id", [filingId]);
  const files = await query<BooksFile>("SELECT * FROM sky_books_files WHERE filing_id = ? ORDER BY id", [filingId]);
  return items.map((i) => ({ ...i, files: files.filter((f) => f.item_id === i.id && f.kind === "item") }));
}
export async function filingFiles(filingId: number, kind: string) {
  return query<BooksFile>("SELECT * FROM sky_books_files WHERE filing_id = ? AND kind = ? ORDER BY id DESC", [filingId, kind]);
}
export async function filingEvents(filingId: number) {
  return query<{ id: number; kind: string; actor: string; detail: string; created_at: string }>("SELECT id, kind, actor, detail, created_at FROM sky_books_filing_events WHERE filing_id = ? ORDER BY id DESC LIMIT 60", [filingId]);
}

export type FilingFilters = { q?: string; status?: string; kind?: string; fy?: number; overdue?: boolean; page?: number; pageSize?: number };
export async function listFilings(owner: Owner | null, f: FilingFilters = {}): Promise<{ rows: (Filing & { owner_name: string })[]; total: number }> {
  const w: string[] = [];
  const p: unknown[] = [];
  if (owner) { w.push("f.owner_role = ?", "f.owner_id = ?"); p.push(owner.role, owner.id); }
  if (f.status === "open") w.push("f.status NOT IN ('verified','closed')");
  else if (f.status) { w.push("f.status = ?"); p.push(f.status); }
  if (f.kind) { w.push("f.kind = ?"); p.push(f.kind); }
  if (f.fy) { w.push("f.fy = ?"); p.push(f.fy); }
  if (f.overdue) w.push("f.due_date < CURDATE() AND f.status NOT IN ('filed','verified','closed')");
  if (f.q) { w.push("(f.client_name LIKE ? OR f.client_pan LIKE ? OR f.title LIKE ? OR f.code LIKE ? OR f.ack_no LIKE ?)"); const l = `%${f.q}%`; p.push(l, l, l, l, l); }
  const where = w.length ? `WHERE ${w.join(" AND ")}` : "";
  const size = Math.min(100, f.pageSize ?? 25), page = Math.max(1, f.page ?? 1);
  const [rows, c] = await Promise.all([
    query<Filing & { owner_name: string }>(
      `SELECT ${FILING_COLS}, CASE WHEN f.owner_role = 'admin' THEN 'Sky Brand' ELSE COALESCE(NULLIF(e.business_name, ''), e.name, CONCAT('Entrepreneur #', f.owner_id)) END AS owner_name
       FROM sky_books_filings f LEFT JOIN eb_vendor_list e ON f.owner_role = 'entrepreneur' AND e.id = f.owner_id ${where} ORDER BY (f.status IN ('verified','closed')), f.due_date IS NULL, f.due_date, f.id DESC LIMIT ? OFFSET ?`,
      [...p, size, (page - 1) * size]),
    query<{ n: number }>(`SELECT COUNT(*) AS n FROM sky_books_filings f ${where}`, p),
  ]);
  return { rows, total: Number(c[0]?.n ?? 0) };
}

export async function filingStats(owner: Owner | null) {
  const w = owner ? "WHERE owner_role = ? AND owner_id = ?" : "";
  const p = owner ? [owner.role, owner.id] : [];
  const by = await query<{ status: string; kind: string; n: number; tax: number; refund: number }>(`SELECT status, kind, COUNT(*) AS n, SUM(tax_payable) AS tax, SUM(refund_amount) AS refund FROM sky_books_filings ${w} GROUP BY status, kind`, p);
  const over = await one<{ n: number }>(`SELECT COUNT(*) AS n FROM sky_books_filings ${w ? `${w} AND` : "WHERE"} due_date < CURDATE() AND status NOT IN ('filed','verified','closed')`, p);
  return { by, overdue: Number(over?.n ?? 0), total: by.reduce((s, r) => s + Number(r.n), 0), open: by.filter((r) => isOpenFiling(r.status)).reduce((s, r) => s + Number(r.n), 0), tax: by.reduce((s, r) => s + Number(r.tax ?? 0), 0), refund: by.reduce((s, r) => s + Number(r.refund ?? 0), 0) };
}

export type FilingPatch = { status?: string; ackNo?: string; filedOn?: string | null; verifiedOn?: string | null; taxPayable?: number; taxPaid?: number; refund?: number; notes?: string; formType?: string; regime?: string; dueDate?: string | null; clientName?: string; clientPan?: string };
/** Moves a filing along its pipeline. Filing sets the date, marks the calendar row filed and tells the owner when staff did it. */
export async function updateFiling(f: Filing, p: FilingPatch, actor: { tag: string; staff: boolean }): Promise<void> {
  const sets: string[] = [];
  const v: unknown[] = [];
  const set = (col: string, val: unknown) => { sets.push(`${col} = ?`); v.push(val); };
  if (p.formType !== undefined) set("form_type", p.formType.slice(0, 16));
  if (p.regime !== undefined) set("regime", ["", "old", "new"].includes(p.regime) ? p.regime : "");
  if (p.dueDate !== undefined) set("due_date", p.dueDate && isDate(p.dueDate) ? p.dueDate : null);
  if (p.clientName !== undefined && p.clientName.trim().length >= 2) set("client_name", p.clientName.trim().slice(0, 190));
  if (p.clientPan !== undefined) {
    if (p.clientPan && !/^[A-Z]{5}\d{4}[A-Z]$/.test(p.clientPan.toUpperCase())) throw new BooksError("A PAN looks like ABCDE1234F.");
    set("client_pan", p.clientPan.toUpperCase());
  }
  if (p.notes !== undefined) set("notes", p.notes.slice(0, 4000));
  if (p.taxPayable !== undefined) set("tax_payable", Math.max(0, p.taxPayable));
  if (p.taxPaid !== undefined) set("tax_paid", Math.max(0, p.taxPaid));
  if (p.refund !== undefined) set("refund_amount", Math.max(0, p.refund));
  if (p.ackNo !== undefined) set("ack_no", p.ackNo.slice(0, 60));
  let detail = "Details updated";
  if (p.status && p.status !== f.status) {
    if (!["collecting", "preparing", "review", "ready", "filed", "verified", "closed", "on_hold"].includes(p.status)) throw new BooksError("Unknown status.");
    set("status", p.status);
    detail = `Status: ${f.status} → ${p.status}`;
    if (p.status === "filed" && !f.filed_on) set("filed_on", p.filedOn && isDate(p.filedOn) ? p.filedOn : todayISO());
    if (p.status === "verified" && !f.verified_on) set("verified_on", p.verifiedOn && isDate(p.verifiedOn) ? p.verifiedOn : todayISO());
  }
  if (p.filedOn !== undefined && !(p.status === "filed" && !f.filed_on)) set("filed_on", p.filedOn && isDate(p.filedOn) ? p.filedOn : null);
  if (p.verifiedOn !== undefined && !(p.status === "verified" && !f.verified_on)) set("verified_on", p.verifiedOn && isDate(p.verifiedOn) ? p.verifiedOn : null);
  if (!sets.length) return;
  await exec(`UPDATE sky_books_filings SET ${sets.join(", ")} WHERE id = ?`, [...v, f.id]);
  await event(f.id, p.status && p.status !== f.status ? "status" : "update", actor.tag, detail);
  if (p.status && p.status !== f.status && ["filed", "verified"].includes(p.status)) {
    if (f.deadline_id) await exec("UPDATE sky_books_deadlines SET status = 'filed', filing_id = ? WHERE id = ?", [f.id, f.deadline_id]);
    await emitEvent("books.filing.filed", { filingId: f.id, kind: f.kind, status: p.status, ownerRole: f.owner_role, ownerId: f.owner_id }, null);
    if (actor.staff && f.owner_role === "entrepreneur")
      await notify({ to: { role: "entrepreneur", id: f.owner_id }, topic: "documents", kind: "filing", title: `${filingKindLabel(f.kind)} ${p.status === "filed" ? "filed" : "e-verified"}: ${f.client_name}`, body: "Keep the acknowledgement safe. You can see it in Books > Returns & ITR.", link: `/engine/books/filings/${f.id}`, dedupe: `books:filing:${f.id}:${p.status}`, once: true });
  }
}

export async function setItemStatus(f: Filing, itemId: number, status: string, note: string, by: string) {
  if (!["pending", "received", "na", "rejected"].includes(status)) throw new BooksError("Unknown status.");
  const r = await exec("UPDATE sky_books_filing_items SET status = ?, note = ? WHERE id = ? AND filing_id = ?", [status, note.slice(0, 255), itemId, f.id]);
  if (!r.affectedRows) throw new BooksError("That checklist row wasn't found.");
  await event(f.id, "checklist", by, `Checklist item ${itemId}: ${status}`);
}
export async function addItem(f: Filing, label: string, required: boolean) {
  if (label.trim().length < 2) throw new BooksError("Name the document.");
  const max = await one<{ m: number | null }>("SELECT MAX(sort_order) AS m FROM sky_books_filing_items WHERE filing_id = ?", [f.id]);
  await exec("INSERT INTO sky_books_filing_items (filing_id, item_key, label, required, sort_order) VALUES (?,?,?,?,?)", [f.id, "custom", label.trim().slice(0, 160), required ? 1 : 0, Number(max?.m ?? 0) + 10]);
}

/** Link a filing to a Sky CA case in documentation management (docmgmt), so a professional can file it for the client. */
const CASE_TYPE: Record<string, string> = { itr: "ITR", gstr1: "GST_RETURN", gstr3b: "GST_RETURN", gstr9: "GST_RETURN", tds: "TDS_RETURN", roc: "ROC_ANNUAL" };
export async function requestCaCase(f: Filing): Promise<{ ok: boolean; code?: string; error?: string }> {
  if (f.doc_case_code) return { ok: true, code: f.doc_case_code };
  if (f.owner_role !== "entrepreneur") return { ok: false, error: "A Sky CA case can be opened for entrepreneur books." };
  const typeCode = CASE_TYPE[f.kind];
  if (!typeCode) return { ok: false, error: "This kind of filing can't be handed to a CA from here." };
  const res = await createCase({ typeCode, clientRole: "entrepreneur", clientId: f.owner_id, title: f.title.slice(0, 160), actor: { kind: "client", id: f.owner_id } });
  if (!res.ok) return { ok: false, error: res.error };
  await exec("UPDATE sky_books_filings SET doc_case_code = ? WHERE id = ?", [res.code, f.id]);
  await event(f.id, "ca_case", `entrepreneur:${f.owner_id}`, `Asked a Sky CA to file it - case ${res.code}`);
  return { ok: true, code: res.code };
}
export async function caseInfo(code: string | null) {
  if (!code) return null;
  return one<{ id: number; code: string; status: string; fee: number; fee_status: string; name: string }>("SELECT c.id, c.code, c.status, c.fee, c.fee_status, t.name FROM sky_doc_cases c JOIN sky_doc_types t ON t.id = c.type_id WHERE c.code = ?", [code]);
}

/** Oversight: CA-style tax cases in docmgmt (ITR, GST/TDS returns) across all clients. */
export async function taxCases(f: { q?: string; limit?: number } = {}) {
  const w = ["t.code IN ('ITR','GST_RETURN','TDS_RETURN','ROC_ANNUAL')"];
  const p: unknown[] = [];
  if (f.q) { w.push("(c.code LIKE ? OR c.title LIKE ? OR e.name LIKE ? OR e.business_name LIKE ?)"); const l = `%${f.q}%`; p.push(l, l, l, l); }
  return query<{ code: string; title: string; status: string; due_at: string | null; type_code: string; client_id: number; client_name: string | null; fee: number; fee_status: string }>(
    `SELECT c.code, c.title, c.status, c.due_at, t.code AS type_code, c.client_id, COALESCE(NULLIF(e.business_name,''), e.name) AS client_name, c.fee, c.fee_status
     FROM sky_doc_cases c JOIN sky_doc_types t ON t.id = c.type_id LEFT JOIN eb_vendor_list e ON c.client_role = 'entrepreneur' AND e.id = c.client_id
     WHERE ${w.join(" AND ")} ORDER BY (c.status IN ('done','cancelled')), c.due_at IS NULL, c.due_at LIMIT ?`, [...p, f.limit ?? 100]).catch(() => []);
}
void addDays;
