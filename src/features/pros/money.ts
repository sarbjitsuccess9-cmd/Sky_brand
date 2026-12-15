import "server-only";
import { exec, one, query } from "@/lib/db";
import { getPro } from "./queries";
import { proNumber } from "./settings";

// Earnings wallet. Positive rows = Sky owes the professional; negative = Sky's cut or a payout. Money flows: the client pays Sky for an accepted
// quote (staff mark it received), the net fee lands here, the professional asks for a payout and staff pay it out. Docs: docs/modules/pros.md

export type LedgerRow = { id: number; kind: string; amount: number; ref_type: string | null; ref_id: number | null; note: string | null; created_at: string };

export async function balanceOf(proId: number): Promise<{ balance: number; pending: number; available: number; earned: number; commission: number; paidOut: number }> {
  const r = await one<{ b: number | null; e: number | null; c: number | null; p: number | null }>(
    `SELECT SUM(amount) AS b, SUM(IF(kind='earning', amount, 0)) AS e, SUM(IF(kind='commission', amount, 0)) AS c, SUM(IF(kind='payout', amount, 0)) AS p FROM sky_pro_ledger WHERE pro_id = ?`, [proId]);
  const pend = await one<{ n: number | null }>("SELECT SUM(amount) AS n FROM sky_pro_payouts WHERE pro_id = ? AND status IN ('requested','approved')", [proId]);
  const balance = r?.b ?? 0;
  const pending = pend?.n ?? 0;
  return { balance, pending, available: Math.max(0, Math.round((balance - pending) * 100) / 100), earned: r?.e ?? 0, commission: Math.abs(r?.c ?? 0), paidOut: Math.abs(r?.p ?? 0) };
}
export const ledgerFor = (proId: number, limit = 100) => query<LedgerRow>("SELECT id, kind, amount, ref_type, ref_id, note, created_at FROM sky_pro_ledger WHERE pro_id = ? ORDER BY id DESC LIMIT ?", [proId, limit]);

/** Sky's cut for this professional, in percent. */
export async function commissionPct(proId: number): Promise<number> {
  const p = await getPro(proId);
  return p?.commission_pct ?? (await proNumber("commission_pct", 10));
}

/** Staff confirmed the client paid a quote: book the fee and Sky's cut (once per quote). Returns false when already booked. */
export async function bookQuotePayment(quoteId: number, staffId: number | null): Promise<{ ok: boolean; error?: string; net?: number }> {
  const q = await one<{ id: number; case_id: number; pro_id: number; amount: number; gst_percent: number; status: string; number: string }>("SELECT id, case_id, pro_id, amount, gst_percent, status, number FROM sky_pro_quotes WHERE id = ?", [quoteId]);
  if (!q) return { ok: false, error: "Quote not found." };
  if (q.status === "paid") return { ok: false, error: "Already booked." };
  if (!["accepted", "invoiced"].includes(q.status)) return { ok: false, error: "The client hasn't accepted this quote yet." };
  const pct = await commissionPct(q.pro_id);
  const cut = Math.round(q.amount * pct) / 100;
  const hold = await proNumber("payout_hold_days", 0);
  const note = `Quote ${q.number}${hold ? ` (payable after ${hold} days)` : ""}`;
  const ins = await exec("INSERT IGNORE INTO sky_pro_ledger (pro_id, kind, amount, ref_type, ref_id, note, created_by) VALUES (?, 'earning', ?, 'quote', ?, ?, ?)", [q.pro_id, q.amount, q.id, note, staffId]);
  if (!ins.affectedRows) return { ok: false, error: "Already booked." };
  await exec("INSERT IGNORE INTO sky_pro_ledger (pro_id, kind, amount, ref_type, ref_id, note, created_by) VALUES (?, 'commission', ?, 'quote', ?, ?, ?)", [q.pro_id, -cut, q.id, `Sky's ${pct}% on ${q.number}`, staffId]);
  await exec("UPDATE sky_pro_quotes SET status = 'paid', paid_at = NOW() WHERE id = ?", [q.id]);
  await exec("UPDATE sky_pro_cases SET fee_paid = 1, fee_amount = ? WHERE id = ?", [q.amount, q.case_id]);
  return { ok: true, net: q.amount - cut };
}
