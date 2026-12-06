// Creates the bills that recurring schedules (table inv_recurring) have become due for. Safe to run as often as you like:
// each (schedule, run date) can only produce one bill (UNIQUE key on inv_recurring_runs), so running twice never double-bills.
//
//   node --env-file-if-exists=.env.local scripts/invoicing-recurring.mjs            # create everything due up to today
//   node --env-file-if-exists=.env.local scripts/invoicing-recurring.mjs --dry      # only print what would be created
//   node --env-file-if-exists=.env.local scripts/invoicing-recurring.mjs --date=2026-12-31   # pretend today is that date
//   node --env-file-if-exists=.env.local scripts/invoicing-recurring.mjs --owner=entrepreneur:201
//
// Not scheduled automatically. To run it every morning use cron, e.g.  `5 6 * * *  cd /app && node --env-file=.env.local scripts/invoicing-recurring.mjs`.
// Docs: docs/modules/invoicing-reports.md → "Recurring bills".
import mysql from "mysql2/promise";

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, "").split("=")).map(([k, v]) => [k, v ?? "1"]));
const DRY = "dry" in args;
const pad = (n) => String(n).padStart(2, "0");
const todayLocal = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const TODAY = /^\d{4}-\d{2}-\d{2}$/.test(args.date ?? "") ? args.date : todayLocal();
const MAX_CATCH_UP = 24; // never create more than this many missed bills for one schedule in one run

// ---- date maths on plain YYYY-MM-DD strings (UTC, no timezone surprises) ----
const toDate = (s) => new Date(`${s}T00:00:00Z`);
const toStr = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const addDays = (s, n) => { const d = toDate(s); d.setUTCDate(d.getUTCDate() + n); return toStr(d); };
/** Adds one period; months keep the start day (31st → last day of shorter months). */
function nextOccurrence(s, freq, anchorDay) {
  if (freq === "weekly") return addDays(s, 7);
  const add = freq === "monthly" ? 1 : freq === "quarterly" ? 3 : 12;
  const d = toDate(s);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + add;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return toStr(new Date(Date.UTC(y, m, Math.min(anchorDay, last))));
}
const financialYear = (date) => { const y = Number(date.slice(0, 4)); const m = Number(date.slice(5, 7)); const s = m >= 4 ? y : y - 1; return `${s}-${pad((s + 1) % 100)}`; };
function formatInvoiceNo(numbering, type, fyLong, seq) {
  const fy = numbering.fy === "short" ? `${fyLong.slice(2, 4)}-${fyLong.slice(5)}` : fyLong;
  const prefixes = { tax_invoice: "TX", bill_of_supply: "BS", receipt_voucher: "RV", refund_voucher: "RF", credit_note: "CN", kacha: "KB", ...(numbering.prefix ?? {}) };
  return `${prefixes[type] || "INV"}/${fy}/${String(seq).padStart(numbering.pad ?? 3, "0")}`;
}

const conn = await mysql.createConnection({
  host: process.env.DB_HOST ?? "127.0.0.1",
  port: Number(process.env.DB_PORT ?? 3306),
  user: process.env.DB_USER ?? "root",
  password: process.env.DB_PASSWORD ?? "",
  database: process.env.DB_NAME ?? "skybrand",
  charset: "utf8mb4",
  dateStrings: true,
  decimalNumbers: true,
});

const ownerFilter = /^(\w+):(\d+)$/.exec(args.owner ?? "");
const due = (await conn.query(
  `SELECT * FROM inv_recurring WHERE is_active = 1 AND next_run <= ? ${ownerFilter ? "AND owner_role = ? AND owner_id = ?" : ""} ORDER BY id`,
  ownerFilter ? [TODAY, ownerFilter[1], Number(ownerFilter[2])] : [TODAY],
))[0];

let created = 0;
let skipped = 0;
console.log(`[recurring] ${due.length} schedule(s) due on or before ${TODAY}${DRY ? " (dry run)" : ""}`);

for (const rec of due) {
  const tpl = (await conn.query("SELECT * FROM inv_invoices WHERE id = ? AND owner_role = ? AND owner_id = ?", [rec.template_invoice_id, rec.owner_role, rec.owner_id]))[0][0];
  if (!tpl) {
    console.log(`  #${rec.id} "${rec.title}": template bill is gone — pausing the schedule`);
    if (!DRY) await conn.query("UPDATE inv_recurring SET is_active = 0 WHERE id = ?", [rec.id]);
    continue;
  }
  const items = (await conn.query("SELECT * FROM inv_invoice_items WHERE invoice_id = ? ORDER BY sort_order, id", [tpl.id]))[0];
  const profile = (await conn.query("SELECT numbering FROM inv_owners WHERE owner_role = ? AND owner_id = ?", [rec.owner_role, rec.owner_id]))[0][0];
  let numbering = {};
  try { numbering = JSON.parse(profile?.numbering ?? "{}") || {}; } catch { numbering = {}; }
  const anchorDay = Number(String(rec.start_date).slice(8, 10)) || 1;

  let run = String(rec.next_run).slice(0, 10);
  const end = rec.end_date ? String(rec.end_date).slice(0, 10) : null;
  let made = 0;
  while (run <= TODAY && (!end || run <= end) && made < MAX_CATCH_UP) {
    if (DRY) {
      console.log(`  #${rec.id} would create a ${rec.mode === "issue" ? "issued bill" : "draft"} dated ${run} for ${tpl.customer_name || "Walk-in"} (${tpl.grand_total})`);
      made++;
      run = nextOccurrence(run, rec.frequency, anchorDay);
      continue;
    }
    await conn.beginTransaction();
    try {
      // Claim the (schedule, date) first: if it already exists another run (or an earlier one) made that bill.
      const claim = await conn.query("INSERT IGNORE INTO inv_recurring_runs (recurring_id, run_date, invoice_id) VALUES (?,?,0)", [rec.id, run]);
      if (claim[0].affectedRows === 0) {
        await conn.rollback();
        skipped++;
        console.log(`  #${rec.id} ${run}: already created — skipped`);
      } else {
        const fy = financialYear(run);
        const issue = rec.mode === "issue" && tpl.status !== "draft";
        let invoiceNo = null;
        let seq = 0;
        if (issue) {
          await conn.query("INSERT IGNORE INTO inv_counters (owner_role, owner_id, doc_type, fy, last_no) VALUES (?,?,?,?,0)", [rec.owner_role, rec.owner_id, tpl.doc_type, fy]);
          await conn.query("UPDATE inv_counters SET last_no = last_no + 1 WHERE owner_role = ? AND owner_id = ? AND doc_type = ? AND fy = ?", [rec.owner_role, rec.owner_id, tpl.doc_type, fy]);
          seq = (await conn.query("SELECT last_no FROM inv_counters WHERE owner_role = ? AND owner_id = ? AND doc_type = ? AND fy = ? FOR UPDATE", [rec.owner_role, rec.owner_id, tpl.doc_type, fy]))[0][0].last_no;
          invoiceNo = formatInvoiceNo(numbering, tpl.doc_type, fy, seq);
        }
        const dueDate = addDays(run, Number(rec.due_days));
        const ins = await conn.query(
          `INSERT INTO inv_invoices (owner_role, owner_id, doc_type, status, invoice_no, fy, seq, invoice_date, due_date, customer_id, customer_name, customer_gstin, customer_pan, customer_mobile, customer_email,
             customer_state_code, billing_address, shipping_address, place_of_supply, seller_state_code, is_intra, reverse_charge, subtotal, discount_total, charges_total, taxable_total, cgst_total, sgst_total,
             igst_total, cess_total, round_off, grand_total, payment_method, payment_status, paid_amount, notes, terms, template, design_override, seller_snapshot, source, issued_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'pending',0,?,?,?,?,?,'recurring',${issue ? "NOW()" : "NULL"})`,
          [rec.owner_role, rec.owner_id, tpl.doc_type, issue ? "issued" : "draft", invoiceNo, fy, seq, run, dueDate, tpl.customer_id, tpl.customer_name, tpl.customer_gstin, tpl.customer_pan, tpl.customer_mobile, tpl.customer_email,
            tpl.customer_state_code, tpl.billing_address, tpl.shipping_address, tpl.place_of_supply, tpl.seller_state_code, tpl.is_intra, tpl.reverse_charge, tpl.subtotal, tpl.discount_total, tpl.charges_total, tpl.taxable_total, tpl.cgst_total, tpl.sgst_total,
            tpl.igst_total, tpl.cess_total, tpl.round_off, tpl.grand_total, tpl.payment_method === "later" || tpl.payment_method === "credit" ? tpl.payment_method : "", tpl.notes, tpl.terms, tpl.template, tpl.design_override, tpl.seller_snapshot],
        );
        const id = ins[0].insertId;
        for (const it of items) {
          await conn.query(
            `INSERT INTO inv_invoice_items (invoice_id, sort_order, kind, name, description, hsn_sac, qty, unit, rate, disc_type, disc_value, gst_rate, cess_rate, gross, discount, taxable, cgst, sgst, igst, cess, total, product_id, catalog_id)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
            [id, it.sort_order, it.kind, it.name, it.description, it.hsn_sac, it.qty, it.unit, it.rate, it.disc_type, it.disc_value, it.gst_rate, it.cess_rate, it.gross, it.discount, it.taxable, it.cgst, it.sgst, it.igst, it.cess, it.total, it.product_id, it.catalog_id],
          );
        }
        await conn.query("UPDATE inv_recurring_runs SET invoice_id = ? WHERE recurring_id = ? AND run_date = ?", [id, rec.id, run]);
        await conn.query("INSERT INTO inv_audit (owner_role, owner_id, invoice_id, action, actor_role, actor_id, summary) VALUES (?,?,?,?,?,?,?)", [rec.owner_role, rec.owner_id, id, issue ? "issued" : "created", "system", 0, `Recurring: ${rec.title || "schedule #" + rec.id} (${run})`.slice(0, 250)]);
        await conn.commit();
        created++;
        made++;
        console.log(`  #${rec.id} ${run}: created ${issue ? invoiceNo : "draft"} (bill ${id})`);
      }
    } catch (e) {
      await conn.rollback();
      console.error(`  #${rec.id} ${run}: FAILED — ${e.message}`);
      break;
    }
    run = nextOccurrence(run, rec.frequency, anchorDay);
  }
  if (!DRY) {
    const finished = end && run > end;
    await conn.query("UPDATE inv_recurring SET next_run = ?, runs = runs + ?, last_run_at = IF(? > 0, NOW(), last_run_at), is_active = IF(?, 0, is_active) WHERE id = ?", [run, made, made, finished ? 1 : 0, rec.id]);
  }
}
console.log(`[recurring] done — ${created} created, ${skipped} skipped`);
await conn.end();
