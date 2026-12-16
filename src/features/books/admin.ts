import "server-only";
import { one, query } from "@/lib/db";
import { listFilings, filingStats, taxCases } from "./filings";
import { PURPOSE_LABEL } from "./autopost";
import { fyRange, r2 } from "./types";

// Sky Brand's own numbers that are not ledger entries: platform revenue by plan / purpose, refunds, payout liabilities, and the CA oversight totals.
const day = (s: string) => s.slice(0, 10);

export type RevenueRow = { key: string; label: string; count: number; base: number; gst: number; total: number };
export async function platformRevenue(fy: number) {
  const { from, to } = fyRange(fy);
  const p = [from, to];
  // wallet top-ups and creator-campaign funds are held for customers (a liability), so they are not revenue
  const where = "status = 'paid' AND purpose NOT IN ('test_payment','ad_wallet','influencer_campaign') AND DATE(COALESCE(paid_at, created_at)) BETWEEN ? AND ?";
  const [byPurpose, byPlan, byMonth, totals, held] = await Promise.all([
    query<{ purpose: string; n: number; base: number; total: number }>(`SELECT purpose, COUNT(*) AS n, SUM(amount) AS base, SUM(total) AS total FROM sky_payments WHERE ${where} GROUP BY purpose ORDER BY total DESC`, p),
    query<{ plan: string; n: number; base: number; total: number }>(
      `SELECT SUBSTRING_INDEX(ref_id, ':', 1) AS plan, COUNT(*) AS n, SUM(amount) AS base, SUM(total) AS total FROM sky_payments WHERE ${where} AND purpose IN ('plan','plan_renewal','subscription_cycle','pro_plan','mlm_plan') GROUP BY plan ORDER BY total DESC`, p),
    query<{ ym: string; total: number; base: number }>(`SELECT DATE_FORMAT(COALESCE(paid_at, created_at), '%Y-%m') AS ym, SUM(total) AS total, SUM(amount) AS base FROM sky_payments WHERE ${where} GROUP BY ym ORDER BY ym`, p),
    one<{ n: number; base: number; total: number }>(`SELECT COUNT(*) AS n, SUM(amount) AS base, SUM(total) AS total FROM sky_payments WHERE ${where}`, p),
    one<{ n: number; total: number | null }>(`SELECT COUNT(*) AS n, SUM(total) AS total FROM sky_payments WHERE status = 'paid' AND purpose IN ('ad_wallet','influencer_campaign') AND DATE(COALESCE(paid_at, created_at)) BETWEEN ? AND ?`, p),
  ]);
  const mk = (key: string, label: string, r: { n: number; base: number; total: number }): RevenueRow => ({ key, label, count: Number(r.n), base: r2(Number(r.base)), gst: r2(Number(r.total) - Number(r.base)), total: r2(Number(r.total)) });
  return {
    from, to,
    byPurpose: byPurpose.map((r) => mk(r.purpose, PURPOSE_LABEL[r.purpose] ?? r.purpose, r)),
    byPlan: byPlan.map((r) => mk(r.plan || "-", r.plan || "Unspecified", r)),
    byMonth: byMonth.map((r) => ({ ym: r.ym, total: r2(Number(r.total)), base: r2(Number(r.base)) })),
    held: { count: Number(held?.n ?? 0), total: r2(Number(held?.total ?? 0)) },
    totals: { count: Number(totals?.n ?? 0), base: r2(Number(totals?.base ?? 0)), gst: r2(Number(totals?.total ?? 0) - Number(totals?.base ?? 0)), total: r2(Number(totals?.total ?? 0)) },
  };
}

export type RefundRow = { key: string; kind: "payment" | "ad_balance" | "marketplace"; id: number; date: string; who: string; amount: number; status: string; reason: string };
export async function refundsRegister(fy: number): Promise<RefundRow[]> {
  const { from, to } = fyRange(fy);
  const out: RefundRow[] = [];
  const pays = await query<Record<string, any>>( // eslint-disable-line @typescript-eslint/no-explicit-any
    `SELECT id, purpose, payer_role, payer_id, total, description, DATE_FORMAT(COALESCE(updated_at, paid_at), '%Y-%m-%d') AS d FROM sky_payments WHERE status = 'refunded' AND DATE(COALESCE(updated_at, paid_at)) BETWEEN ? AND ? ORDER BY id DESC LIMIT 300`, [from, to]).catch(() => []);
  for (const p of pays) out.push({ key: `p${p.id}`, kind: "payment", id: p.id, date: p.d, who: `${p.payer_role} #${p.payer_id}`, amount: Number(p.total), status: "refunded", reason: `${PURPOSE_LABEL[p.purpose] ?? p.purpose}: ${p.description ?? ""}`.slice(0, 160) });
  const ads = await query<Record<string, any>>( // eslint-disable-line @typescript-eslint/no-explicit-any
    `SELECT id, advertiser_id, amount, status, reason, DATE_FORMAT(requested_at, '%Y-%m-%d') AS d FROM sky_ad_refunds WHERE DATE(requested_at) BETWEEN ? AND ? ORDER BY id DESC LIMIT 300`, [from, to]).catch(() => []);
  for (const a of ads) out.push({ key: `a${a.id}`, kind: "ad_balance", id: a.id, date: a.d, who: `advertiser #${a.advertiser_id}`, amount: Number(a.amount), status: a.status, reason: a.reason || "Unused ad balance" });
  const sr = await query<Record<string, any>>( // eslint-disable-line @typescript-eslint/no-explicit-any
    `SELECT id, order_id, seller_role, seller_id, customer_name, refund_amount, status, reason, DATE_FORMAT(created_at, '%Y-%m-%d') AS d FROM seller_returns WHERE DATE(created_at) BETWEEN ? AND ? ORDER BY id DESC LIMIT 300`, [from, to]).catch(() => []);
  for (const s of sr) out.push({ key: `m${s.id}`, kind: "marketplace", id: s.id, date: s.d, who: `${s.customer_name ?? "Shopper"} · order #${s.order_id}`, amount: Number(s.refund_amount), status: s.status, reason: s.reason });
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

export type Liability = { key: string; label: string; open: number; count: number; oldest: string | null; link: string };
/** What Sky owes out right now: requested/approved/pending payouts that are not paid yet. */
export async function payoutLiabilities(): Promise<{ rows: Liability[]; total: number }> {
  const q = async (sql: string) => one<{ n: number; amt: number | null; oldest: string | null }>(sql).catch(() => null);
  const [pro, mlm, infl, ads, comm] = await Promise.all([
    q("SELECT COUNT(*) AS n, SUM(amount) AS amt, MIN(requested_at) AS oldest FROM sky_pro_payouts WHERE status IN ('requested','approved')"),
    q("SELECT COUNT(*) AS n, SUM(amount) AS amt, MIN(requested_at) AS oldest FROM mlm_withdrawals WHERE status IN ('requested','approved')"),
    q("SELECT COUNT(*) AS n, SUM(net_amount) AS amt, MIN(created_at) AS oldest FROM sky_influencer_ledger WHERE status IN ('pending','approved')"),
    q("SELECT COUNT(*) AS n, SUM(amount) AS amt, MIN(requested_at) AS oldest FROM sky_ad_refunds WHERE status IN ('requested','approved')"),
    q("SELECT COUNT(*) AS n, SUM(amount) AS amt, MIN(created_at) AS oldest FROM sky_staff_commissions WHERE status IN ('accrued','approved')"),
  ]);
  const mk = (key: string, label: string, r: typeof pro, link: string): Liability => ({ key, label, open: r2(Number(r?.amt ?? 0)), count: Number(r?.n ?? 0), oldest: r?.oldest ? day(r.oldest) : null, link });
  const rows = [
    mk("pro", "Partner (pro) payouts", pro, "/admin/pros"),
    mk("mlm", "Network member withdrawals", mlm, "/admin/mlm"),
    mk("infl", "Creator earnings", infl, "/admin/influencers"),
    mk("ads", "Ad balance refunds", ads, "/admin/ads"),
    mk("comm", "Staff commissions", comm, "/admin/staff"),
  ];
  return { rows, total: r2(rows.reduce((a, r) => a + r.open, 0)) };
}

/** Totals for the oversight page: every client's ITR / returns, counted by status. */
export async function oversight(f: { q?: string; status?: string; kind?: string; fy?: number; overdue?: boolean; page?: number }) {
  const [list, stats, cases] = await Promise.all([listFilings(null, { ...f, pageSize: 30 }), filingStats(null), taxCases({ q: f.q, limit: 20 })]);
  return { ...list, stats, cases };
}
