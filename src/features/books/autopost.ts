import "server-only";
import { exec, one, query } from "@/lib/db";
import { addDays, r2, type Owner } from "./types";
import { accountMap, bankForMethod, bankById, ensureBooks, listBanks, need, partyForInvoiceCustomer, postJournal, reverseJournal, type Account } from "./core";
import { splitGst } from "./ops";

/**
 * AUTO-POSTING. Reads what other modules already recorded and posts it into the owner's books exactly once (post_key):
 *   invoices & credit notes (inv_invoices) · invoice payments (inv_payments) · platform receipts and refunds (sky_payments, Sky Brand only)
 *   · plan / ads payments an entrepreneur made to Sky · payouts (pros, network, creators, ad refunds, staff commissions — Sky Brand only).
 * Cancelling or deleting a bill / payment after it was posted posts a reversal. Safe to run any number of times.
 */
export type SyncResult = { invoices: number; payments: number; reversals: number; platform: number; payouts: number; errors: string[] };

type Maps = Map<string, Account>;
type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

async function lockDate(owner: Owner): Promise<string | null> {
  return (await one<{ lock_date: string | null }>("SELECT lock_date FROM sky_books_settings WHERE owner_role = ? AND owner_id = ?", [owner.role, owner.id]))?.lock_date ?? null;
}
/** Source documents dated inside a locked year are posted on the first open day instead of being skipped. */
const openDate = (d: string, lock: string | null) => (lock && d <= lock ? addDays(lock, 1) : d);
const day = (v: unknown) => String(v ?? "").slice(0, 10);

export async function syncBooks(owner: Owner): Promise<SyncResult> {
  await ensureBooks(owner);
  const res: SyncResult = { invoices: 0, payments: 0, reversals: 0, platform: 0, payouts: 0, errors: [] };
  const m = await accountMap(owner);
  const lock = await lockDate(owner);
  const guard = async (label: string, fn: () => Promise<number>) => {
    try {
      return await fn();
    } catch (e) {
      res.errors.push(`${label}: ${e instanceof Error ? e.message : String(e)}`);
      return 0;
    }
  };
  res.invoices = await guard("invoices", () => postInvoices(owner, m, lock));
  res.payments = await guard("payments", () => postInvoicePayments(owner, m, lock));
  res.reversals = await guard("reversals", () => postReversals(owner));
  if (owner.role === "admin") {
    res.platform = await guard("platform receipts", () => postPlatformPayments(owner, m, lock));
    res.payouts = await guard("payouts", () => postPayouts(owner, m, lock));
  } else {
    res.platform = await guard("plan payments", () => postMemberPayments(owner, m, lock));
  }
  return res;
}

// ── invoices ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
async function postInvoices(owner: Owner, m: Maps, lock: string | null): Promise<number> {
  const rows = await query<R>(
    `SELECT i.* FROM inv_invoices i WHERE i.owner_role = ? AND i.owner_id = ? AND i.status = 'issued' AND i.is_deleted = 0
       AND NOT EXISTS (SELECT 1 FROM sky_books_journal j WHERE j.owner_role = ? AND j.owner_id = ? AND j.post_key = CONCAT('inv:', i.id))
     ORDER BY i.id LIMIT 400`,
    [owner.role, owner.id, owner.role, owner.id],
  );
  if (!rows.length) return 0;
  const svc = new Map<number, number>();
  for (const r of await query<R>(
    `SELECT invoice_id, SUM(CASE WHEN hsn_sac LIKE '99%' OR unit IN ('svc','job','hr','day','month') THEN taxable ELSE 0 END) AS s FROM inv_invoice_items WHERE invoice_id IN (?) GROUP BY invoice_id`,
    [rows.map((r) => r.id)],
  ))
    svc.set(r.invoice_id, Number(r.s) || 0);
  let n = 0;
  for (const i of rows) {
    const taxable = r2(Number(i.taxable_total));
    const cg = r2(Number(i.cgst_total)), sg = r2(Number(i.sgst_total)), ig = r2(Number(i.igst_total)), ce = r2(Number(i.cess_total));
    const rc = !!i.reverse_charge;
    const taxes = rc ? 0 : r2(cg + sg + ig + ce);
    const grand = r2(Number(i.grand_total));
    const rounding = r2(grand - taxable - taxes);
    const isNote = i.doc_type === "credit_note" || i.doc_type === "refund_voucher";
    const partyId = await partyForInvoiceCustomer(owner, { id: i.customer_id, name: i.customer_name, gstin: i.customer_gstin, pan: i.customer_pan, mobile: i.customer_mobile, email: i.customer_email, state: i.customer_state_code });
    const lines: { accountId: number; debit?: number; credit?: number; partyId?: number | null; note?: string }[] = [];
    const taxLines = (side: "debit" | "credit") => {
      if (!taxes) return;
      if (cg) lines.push({ accountId: need(m, "gst_out_cgst").id, [side]: cg, note: "CGST" });
      if (sg) lines.push({ accountId: need(m, "gst_out_sgst").id, [side]: sg, note: "SGST" });
      if (ig) lines.push({ accountId: need(m, "gst_out_igst").id, [side]: ig, note: "IGST" });
      if (ce) lines.push({ accountId: need(m, "gst_out_cess").id, [side]: ce, note: "Cess" });
    };
    if (isNote) {
      lines.push({ accountId: need(m, "sales_return").id, debit: taxable, note: "Credit note" });
      taxLines("debit");
      if (rounding > 0) lines.push({ accountId: need(m, "round_off").id, debit: rounding });
      else if (rounding < 0) lines.push({ accountId: need(m, "round_off").id, credit: -rounding });
      lines.push({ accountId: need(m, "ar").id, credit: grand, partyId });
    } else {
      lines.push({ accountId: need(m, "ar").id, debit: grand, partyId });
      if (i.doc_type === "receipt_voucher") lines.push({ accountId: need(m, "advances_cust").id, credit: taxable, note: "Advance received" });
      else {
        const services = Math.min(taxable, r2(svc.get(i.id) ?? 0));
        if (services > 0) lines.push({ accountId: need(m, "services").id, credit: services, note: "Services" });
        if (taxable - services > 0.004) lines.push({ accountId: need(m, "sales").id, credit: r2(taxable - services), note: "Goods" });
      }
      taxLines("credit");
      if (rounding > 0) lines.push({ accountId: need(m, "round_off").id, credit: rounding });
      else if (rounding < 0) lines.push({ accountId: need(m, "round_off").id, debit: -rounding });
    }
    await postJournal(owner, { date: openDate(day(i.invoice_date), lock), memo: `${isNote ? "Credit note" : "Invoice"} ${i.invoice_no ?? i.id} · ${i.customer_name || "Walk-in"}`, source: "invoice", postKey: `inv:${i.id}`, partyId, ref: i.invoice_no ?? "", lines, skipLock: true });
    n++;
  }
  return n;
}

async function postInvoicePayments(owner: Owner, m: Maps, lock: string | null): Promise<number> {
  const rows = await query<R>(
    `SELECT p.id, p.amount, p.method, p.paid_on, p.reference, i.id AS iid, i.invoice_no, i.customer_id, i.customer_name, i.doc_type
     FROM inv_payments p JOIN inv_invoices i ON i.id = p.invoice_id
     WHERE p.owner_role = ? AND p.owner_id = ? AND i.status = 'issued' AND i.is_deleted = 0 AND i.doc_type NOT IN ('credit_note','refund_voucher')
       AND EXISTS (SELECT 1 FROM sky_books_journal ji WHERE ji.owner_role = ? AND ji.owner_id = ? AND ji.post_key = CONCAT('inv:', i.id))
       AND NOT EXISTS (SELECT 1 FROM sky_books_journal j WHERE j.owner_role = ? AND j.owner_id = ? AND j.post_key = CONCAT('invpay:', p.id))
     ORDER BY p.id LIMIT 800`,
    [owner.role, owner.id, owner.role, owner.id, owner.role, owner.id],
  );
  let n = 0;
  for (const p of rows) {
    const bank = await bankForMethod(owner, String(p.method));
    if (!bank) continue;
    const partyId = await partyForInvoiceCustomer(owner, { id: p.customer_id, name: p.customer_name });
    await postJournal(owner, {
      date: openDate(day(p.paid_on), lock), memo: `Payment on ${p.invoice_no ?? p.iid} · ${p.customer_name || "Walk-in"}`, source: "payment", postKey: `invpay:${p.id}`, partyId, ref: p.reference || "",
      skipLock: true, lines: [{ accountId: bank.account_id, debit: r2(Number(p.amount)) }, { accountId: need(m, "ar").id, credit: r2(Number(p.amount)), partyId }],
    });
    n++;
  }
  return n;
}

/** Bills cancelled / deleted and payments removed after they were posted → post the reversal. */
async function postReversals(owner: Owner): Promise<number> {
  let n = 0;
  const bills = await query<R>(
    `SELECT j.id AS jid, i.id AS iid, i.invoice_no FROM sky_books_journal j JOIN inv_invoices i ON j.post_key = CONCAT('inv:', i.id)
     WHERE j.owner_role = ? AND j.owner_id = ? AND i.owner_role = ? AND i.owner_id = ? AND j.reversed_by IS NULL AND (i.status = 'cancelled' OR i.is_deleted = 1) LIMIT 200`,
    [owner.role, owner.id, owner.role, owner.id],
  );
  for (const b of bills) {
    await reverseJournal(owner, b.jid, { memo: `Bill ${b.invoice_no ?? b.iid} cancelled`, postKey: `inv:${b.iid}:void`, date: undefined }).catch(() => undefined);
    n++;
  }
  const pays = await query<R>(
    `SELECT j.id AS jid, j.post_key FROM sky_books_journal j
     WHERE j.owner_role = ? AND j.owner_id = ? AND j.post_key LIKE 'invpay:%' AND j.post_key NOT LIKE '%:%:%' AND j.reversed_by IS NULL
       AND NOT EXISTS (SELECT 1 FROM inv_payments p WHERE p.id = CAST(SUBSTRING(j.post_key, 8) AS UNSIGNED)) LIMIT 200`,
    [owner.role, owner.id],
  );
  for (const p of pays) {
    await reverseJournal(owner, p.jid, { memo: "Payment removed from the bill", postKey: `${p.post_key}:del` }).catch(() => undefined);
    n++;
  }
  // a payment on a bill that has since been cancelled stays as a customer credit; nothing more to do
  return n;
}

// ── Sky Brand's own receipts (admin) ─────────────────────────────────────────────────────────────────────────────────────────
/** purpose → revenue (or liability) account sys_key */
export const PURPOSE_ACCOUNT: Record<string, string> = {
  plan: "rev_plan", plan_renewal: "rev_plan", subscription_cycle: "rev_plan",
  course: "rev_learn", webinar: "rev_learn",
  expert_session: "rev_expert",
  agent_setup: "rev_ads", lead_pack: "rev_ads", promotion: "rev_ads", automation_service: "rev_ads", warehouse: "rev_ads",
  pro_plan: "rev_pro", pro_credits: "rev_pro",
  mlm_plan: "rev_mlm", mlm_order: "rev_mlm",
  ad_wallet: "advances_cust", influencer_campaign: "payouts_pay",
};
export const PURPOSE_LABEL: Record<string, string> = {
  plan: "Plan subscriptions", plan_renewal: "Plan renewals", subscription_cycle: "Plan cycles", course: "Courses", webinar: "Webinars", expert_session: "Expert sessions",
  agent_setup: "Ad-profile set-up", lead_pack: "Lead packs", promotion: "Promotions", automation_service: "Automation services", warehouse: "Warehousing", pro_plan: "Partner plans",
  pro_credits: "Partner credits", mlm_plan: "Network plans", mlm_order: "Network shop orders", ad_wallet: "Ad wallet top-ups", influencer_campaign: "Creator campaigns", test_payment: "Test payments",
};

async function postPlatformPayments(owner: Owner, m: Maps, lock: string | null): Promise<number> {
  const rows = await query<R>(
    `SELECT p.* FROM sky_payments p
     WHERE p.status IN ('paid','refunded') AND p.purpose <> 'test_payment'
       AND (NOT EXISTS (SELECT 1 FROM sky_books_journal j WHERE j.owner_role = 'admin' AND j.owner_id = 0 AND j.post_key = CONCAT('pay:', p.id))
         OR (p.status = 'refunded' AND NOT EXISTS (SELECT 1 FROM sky_books_journal j WHERE j.owner_role = 'admin' AND j.owner_id = 0 AND j.post_key = CONCAT('pay:', p.id, ':refund'))))
     ORDER BY p.id LIMIT 500`,
  );
  if (!rows.length) return 0;
  const banks = await listBanks(owner);
  const bankDefault = banks.find((b) => b.is_default) ?? banks[0];
  let n = 0;
  for (const p of rows) {
    const total = r2(Number(p.total));
    const base = r2(Number(p.amount));
    const gst = r2(total - base);
    const accKey = PURPOSE_ACCOUNT[p.purpose] ?? "rev_other";
    const rev = need(m, accKey);
    const recv = p.mode === "razorpay" ? need(m, "gateway") : bankDefault ? { id: bankDefault.account_id } : need(m, "gateway");
    const when = openDate(day(p.paid_at ?? p.created_at), lock);
    const label = `${PURPOSE_LABEL[p.purpose] ?? p.purpose} · ${p.payer_role} #${p.payer_id}`;
    const lines = [{ accountId: recv.id, debit: total }, { accountId: rev.id, credit: base, note: PURPOSE_LABEL[p.purpose] ?? p.purpose }, ...(gst > 0.004 ? [{ accountId: need(m, "gst_out_generic").id, credit: gst, note: "GST" }] : [])];
    const first = await postJournal(owner, { date: when, memo: label, source: "payment", postKey: `pay:${p.id}`, ref: `PAY-${p.id}`, skipLock: true, lines });
    if (!first.existing) n++;
    if (p.status === "refunded") {
      await postJournal(owner, {
        date: openDate(day(p.updated_at ?? p.paid_at), lock) < when ? when : openDate(day(p.updated_at ?? p.paid_at), lock), memo: `Refunded: ${label}`, source: "payment", postKey: `pay:${p.id}:refund`, ref: `PAY-${p.id}`, skipLock: true,
        lines: lines.map((l) => ({ accountId: l.accountId, debit: "credit" in l ? l.credit : 0, credit: "debit" in l ? l.debit : 0, note: l.note })),
      });
      n++;
    }
  }
  return n;
}

// ── payouts (admin) ──────────────────────────────────────────────────────────────────────────────────────────────────────────
async function postPayouts(owner: Owner, m: Maps, lock: string | null): Promise<number> {
  const banks = await listBanks(owner);
  const bank = banks.find((b) => b.is_default) ?? banks[0];
  if (!bank) return 0;
  const exists = (prefix: string, idCol: string) => `NOT EXISTS (SELECT 1 FROM sky_books_journal j WHERE j.owner_role = 'admin' AND j.owner_id = 0 AND j.post_key = CONCAT('${prefix}', ${idCol}))`;
  let n = 0;
  const post = async (key: string, date: string, memo: string, debitAcct: Account, amount: number, extra?: { accountId: number; credit: number; note: string }) => {
    const a = r2(amount);
    if (a <= 0) return;
    const gross = extra ? r2(a + extra.credit) : a;
    await postJournal(owner, {
      date: openDate(date, lock), memo, source: "payout", postKey: key, skipLock: true,
      lines: [{ accountId: debitAcct.id, debit: gross }, { accountId: bank.account_id, credit: a }, ...(extra ? [extra] : [])],
    });
    n++;
  };
  const tryRows = async <T,>(sql: string): Promise<T[]> => query<T>(sql).catch(() => []);
  for (const r of await tryRows<R>(`SELECT id, amount, decided_at, requested_at FROM sky_pro_payouts p WHERE status = 'paid' AND ${exists("payout:pro:", "p.id")} LIMIT 300`))
    await post(`payout:pro:${r.id}`, day(r.decided_at ?? r.requested_at), `Partner payout #${r.id}`, need(m, "exp_payouts"), Number(r.amount));
  for (const r of await tryRows<R>(`SELECT id, amount, processed_at, requested_at FROM mlm_withdrawals w WHERE status = 'paid' AND ${exists("payout:mlm:", "w.id")} LIMIT 300`))
    await post(`payout:mlm:${r.id}`, day(r.processed_at ?? r.requested_at), `Network member withdrawal #${r.id}`, need(m, "exp_payouts"), Number(r.amount));
  for (const r of await tryRows<R>(`SELECT id, gross_amount, fee_amount, net_amount, paid_at, created_at FROM sky_influencer_ledger l WHERE status = 'paid' AND ${exists("payout:infl:", "l.id")} LIMIT 300`)) {
    const fee = r2(Number(r.gross_amount) - Number(r.net_amount));
    // creator funds were held as a liability when the brand paid; the platform fee becomes Sky income
    await post(`payout:infl:${r.id}`, day(r.paid_at ?? r.created_at), `Creator payout #${r.id}`, need(m, "payouts_pay"), Number(r.net_amount), fee > 0.004 ? { accountId: need(m, "rev_other").id, credit: fee, note: "Platform fee" } : undefined);
  }
  for (const r of await tryRows<R>(`SELECT id, amount, decided_at, requested_at FROM sky_ad_refunds a WHERE status = 'paid' AND ${exists("payout:adref:", "a.id")} LIMIT 300`))
    await post(`payout:adref:${r.id}`, day(r.decided_at ?? r.requested_at), `Unused ad balance refunded #${r.id}`, need(m, "advances_cust"), Number(r.amount));
  for (const r of await tryRows<R>(`SELECT id, amount, created_at FROM sky_staff_commissions c WHERE status = 'paid' AND ${exists("payout:comm:", "c.id")} LIMIT 300`))
    await post(`payout:comm:${r.id}`, day(r.created_at), `Staff commission #${r.id}`, need(m, "exp_commission"), Number(r.amount));
  return n;
}

// ── what an entrepreneur paid Sky (plans, ads …) ────────────────────────────────────────────────────────────────────────────
const MEMBER_EXPENSE: Record<string, string> = {
  plan: "exp_software", plan_renewal: "exp_software", subscription_cycle: "exp_software", ad_wallet: "exp_marketing", lead_pack: "exp_marketing", promotion: "exp_marketing", agent_setup: "exp_marketing",
  influencer_campaign: "exp_marketing", expert_session: "exp_professional", automation_service: "exp_professional", course: "exp_misc", webinar: "exp_misc", warehouse: "exp_misc",
};
async function postMemberPayments(owner: Owner, m: Maps, lock: string | null): Promise<number> {
  const rows = await query<R>(
    `SELECT p.* FROM sky_payments p WHERE p.payer_role = 'entrepreneur' AND p.payer_id = ? AND p.status IN ('paid','refunded') AND p.purpose IN (?)
       AND NOT EXISTS (SELECT 1 FROM sky_books_journal j WHERE j.owner_role = ? AND j.owner_id = ? AND j.post_key = CONCAT('pay:', p.id))
     ORDER BY p.id LIMIT 300`,
    [owner.id, Object.keys(MEMBER_EXPENSE), owner.role, owner.id],
  );
  if (!rows.length) return 0;
  const bank = await bankForMethod(owner, "upi");
  if (!bank) return 0;
  const s = await one<{ gst_registered: number; state_code: string }>("SELECT gst_registered, state_code FROM sky_books_settings WHERE owner_role = ? AND owner_id = ?", [owner.role, owner.id]);
  const sky = await one<{ state_code: string | null }>("SELECT state_code FROM sky_company_gstins WHERE is_active = 1 ORDER BY is_primary DESC, id LIMIT 1").catch(() => null);
  const intra = !!(s?.state_code && sky?.state_code && s.state_code === sky.state_code);
  let n = 0;
  for (const p of rows) {
    const total = r2(Number(p.total));
    const gstAmt = r2(total - Number(p.amount));
    const exp = need(m, MEMBER_EXPENSE[p.purpose]!);
    const claim = !!s?.gst_registered && gstAmt > 0;
    const when = openDate(day(p.paid_at ?? p.created_at), lock);
    const sp = splitGst(Number(p.amount), Number(p.gst_percent) || 0, "excl", intra);
    const lines = [{ accountId: exp.id, debit: claim ? r2(Number(p.amount)) : total, note: PURPOSE_LABEL[p.purpose] ?? p.purpose }];
    if (claim) {
      if (sp.cgst) lines.push({ accountId: need(m, "gst_in_cgst").id, debit: sp.cgst, note: "CGST credit" });
      if (sp.sgst) lines.push({ accountId: need(m, "gst_in_sgst").id, debit: sp.sgst, note: "SGST credit" });
      if (sp.igst) lines.push({ accountId: need(m, "gst_in_igst").id, debit: r2(total - Number(p.amount) - sp.cgst - sp.sgst), note: "IGST credit" });
    }
    const debits = r2(lines.reduce((a, l) => a + (l.debit ?? 0), 0));
    (lines as { accountId: number; debit?: number; credit?: number }[]).push({ accountId: bank.account_id, credit: debits });
    const first = await postJournal(owner, { date: when, memo: `Paid Sky Brand: ${p.description}`.slice(0, 250), source: "payment", postKey: `pay:${p.id}`, ref: `PAY-${p.id}`, skipLock: true, lines });
    if (!first.existing) n++;
    if (p.status === "refunded")
      await postJournal(owner, { date: when, memo: `Refunded: ${p.description}`.slice(0, 250), source: "payment", postKey: `pay:${p.id}:refund`, skipLock: true, lines: lines.map((l) => ({ accountId: l.accountId, debit: "credit" in l ? (l as { credit?: number }).credit : 0, credit: l.debit ?? 0 })) });
  }
  return n;
}

export async function lastSync(owner: Owner): Promise<{ at: string | null }> {
  const r = await one<{ at: string | null }>("SELECT MAX(created_at) AS at FROM sky_books_journal WHERE owner_role = ? AND owner_id = ? AND source IN ('invoice','payment','payout')", [owner.role, owner.id]);
  return { at: r?.at ?? null };
}

/** Marks a deadline filed when a filing is saved etc. lives in filings.ts; this just exposes unposted counts for the "post now" hint. */
export async function pendingPosts(owner: Owner): Promise<number> {
  const r = await one<{ n: number }>(
    `SELECT COUNT(*) AS n FROM inv_invoices i WHERE i.owner_role = ? AND i.owner_id = ? AND i.status = 'issued' AND i.is_deleted = 0
       AND NOT EXISTS (SELECT 1 FROM sky_books_journal j WHERE j.owner_role = ? AND j.owner_id = ? AND j.post_key = CONCAT('inv:', i.id))`,
    [owner.role, owner.id, owner.role, owner.id],
  ).catch(() => null);
  return Number(r?.n ?? 0);
}
void exec; void bankById;
