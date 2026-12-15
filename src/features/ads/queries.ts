import "server-only";
import { one, query } from "@/lib/db";
import { todayStr } from "./core";
import type { AdvertiserRow, CampaignRow, SlotRow } from "./types";

// Sky Ads reads (admin + advertiser portal). Writes: actions.ts / portal-actions.ts.

const nCamp = (r: CampaignRow): CampaignRow => ({
  ...r,
  rate: Number(r.rate), budget_total: Number(r.budget_total), daily_budget: Number(r.daily_budget), spend: Number(r.spend), today_spend: Number(r.today_spend),
  impressions: Number(r.impressions), clicks: Number(r.clicks), freq_cap: Number(r.freq_cap), target_id: Number(r.target_id),
});

const CAMP_COLS = `c.id, c.advertiser_id, a.name AS advertiser_name, a.owner_role, c.name, c.slot_key, s.label AS slot_label, c.format, c.headline, c.body, c.cta_label, c.image_path, c.video_path,
  c.link_url, c.target_type, c.target_role, c.target_id, c.price_model, c.rate, c.budget_total, c.daily_budget, c.start_date, c.end_date, c.freq_cap, c.targeting, c.status, c.pause_reason,
  c.reject_reason, c.reviewed_at, c.submitted_at, c.impressions, c.clicks, c.spend, c.created_at,
  COALESCE((SELECT d.spend FROM sky_ad_stats_daily d WHERE d.campaign_id = c.id AND d.day = CURDATE()), 0) AS today_spend`;
const CAMP_FROM = "FROM sky_ad_campaigns c JOIN sky_ad_advertisers a ON a.id = c.advertiser_id LEFT JOIN sky_ad_slots s ON s.slot_key = c.slot_key";

export const listSlots = (onlyActive = false) =>
  query<SlotRow>(`SELECT * FROM sky_ad_slots ${onlyActive ? "WHERE is_active = 1" : ""} ORDER BY sort_order, slot_key`).then((r) => r.map((x) => ({ ...x, price: Number(x.price), width: Number(x.width), height: Number(x.height), max_ads: Number(x.max_ads) })));

export type CampaignFilter = { status?: string; slot?: string; advertiser?: number; q?: string; page?: number; pageSize?: number };
export async function listCampaigns(f: CampaignFilter): Promise<{ rows: CampaignRow[]; total: number }> {
  const w: string[] = ["1=1"];
  const p: unknown[] = [];
  if (f.status) { w.push("c.status = ?"); p.push(f.status); }
  if (f.slot) { w.push("c.slot_key = ?"); p.push(f.slot); }
  if (f.advertiser) { w.push("c.advertiser_id = ?"); p.push(f.advertiser); }
  if (f.q?.trim()) { w.push("(c.name LIKE ? OR a.name LIKE ? OR c.headline LIKE ?)"); p.push(...Array(3).fill(`%${f.q.trim()}%`)); }
  const size = Math.min(500, f.pageSize ?? 20);
  const page = Math.max(1, f.page ?? 1);
  const total = await one<{ n: number }>(`SELECT COUNT(*) AS n ${CAMP_FROM} WHERE ${w.join(" AND ")}`, p);
  const rows = await query<CampaignRow>(`SELECT ${CAMP_COLS} ${CAMP_FROM} WHERE ${w.join(" AND ")} ORDER BY FIELD(c.status, 'pending', 'approved', 'paused', 'draft', 'rejected', 'ended'), c.id DESC LIMIT ? OFFSET ?`, [...p, size, (page - 1) * size]);
  return { rows: rows.map(nCamp), total: Number(total?.n ?? 0) };
}
export async function getCampaign(id: number): Promise<CampaignRow | null> {
  const r = await one<CampaignRow>(`SELECT ${CAMP_COLS} ${CAMP_FROM} WHERE c.id = ?`, [id]);
  return r ? nCamp(r) : null;
}
export const campaignsOf = (advertiserId: number) => listCampaigns({ advertiser: advertiserId, pageSize: 200 }).then((r) => r.rows);

export type DayPoint = { day: string; impressions: number; clicks: number; spend: number };
/** Daily totals, oldest → newest, with empty days filled in. scope = one campaign, one advertiser, or everything. */
export async function series(scope: { campaignId?: number; advertiserId?: number }, days = 14): Promise<DayPoint[]> {
  const w: string[] = ["d.day >= CURDATE() - INTERVAL ? DAY"];
  const p: unknown[] = [days - 1];
  let join = "";
  if (scope.campaignId) { w.push("d.campaign_id = ?"); p.push(scope.campaignId); }
  if (scope.advertiserId) { join = "JOIN sky_ad_campaigns c ON c.id = d.campaign_id"; w.push("c.advertiser_id = ?"); p.push(scope.advertiserId); }
  const rows = await query<{ day: string; impressions: number; clicks: number; spend: number }>(`SELECT d.day, SUM(d.impressions) AS impressions, SUM(d.clicks) AS clicks, SUM(d.spend) AS spend FROM sky_ad_stats_daily d ${join} WHERE ${w.join(" AND ")} GROUP BY d.day`, p);
  const map = new Map(rows.map((r) => [String(r.day).slice(0, 10), r]));
  const out: DayPoint[] = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const r = map.get(key);
    out.push({ day: key, impressions: Number(r?.impressions ?? 0), clicks: Number(r?.clicks ?? 0), spend: Math.round(Number(r?.spend ?? 0) * 100) / 100 });
  }
  return out;
}

/* ── Advertisers ──────────────────────────────────────────────────────────────────────── */
export type AdvertiserListRow = AdvertiserRow & { campaigns: number; live: number; spend: number; topups: number };
export async function listAdvertisers(f: { q?: string; role?: string; status?: string; page?: number; pageSize?: number }): Promise<{ rows: AdvertiserListRow[]; total: number }> {
  const w: string[] = ["1=1"];
  const p: unknown[] = [];
  if (f.q?.trim()) { w.push("(a.name LIKE ? OR a.contact_email LIKE ? OR a.contact_phone LIKE ? OR a.contact_name LIKE ?)"); p.push(...Array(4).fill(`%${f.q.trim()}%`)); }
  if (f.role) { w.push("a.owner_role = ?"); p.push(f.role); }
  if (f.status) { w.push("a.status = ?"); p.push(f.status); }
  const size = Math.min(500, f.pageSize ?? 20);
  const page = Math.max(1, f.page ?? 1);
  const total = await one<{ n: number }>(`SELECT COUNT(*) AS n FROM sky_ad_advertisers a WHERE ${w.join(" AND ")}`, p);
  const rows = await query<AdvertiserListRow>(
    `SELECT a.*, (SELECT COUNT(*) FROM sky_ad_campaigns c WHERE c.advertiser_id = a.id) AS campaigns,
            (SELECT COUNT(*) FROM sky_ad_campaigns c WHERE c.advertiser_id = a.id AND c.status = 'approved') AS live,
            (SELECT COALESCE(SUM(c.spend), 0) FROM sky_ad_campaigns c WHERE c.advertiser_id = a.id) AS spend,
            (SELECT COALESCE(SUM(t.amount), 0) FROM sky_ad_topups t WHERE t.advertiser_id = a.id AND t.status = 'paid') AS topups
     FROM sky_ad_advertisers a WHERE ${w.join(" AND ")} ORDER BY a.id DESC LIMIT ? OFFSET ?`,
    [...p, size, (page - 1) * size],
  );
  return { rows: rows.map((r) => ({ ...r, balance: Number(r.balance), campaigns: Number(r.campaigns), live: Number(r.live), spend: Number(r.spend), topups: Number(r.topups) })), total: Number(total?.n ?? 0) };
}

/* ── Money ────────────────────────────────────────────────────────────────────────────── */
export type TopupRow = { id: number; advertiser_id: number; advertiser_name: string; amount: number; gst_percent: number; status: string; payment_id: number | null; receipt_no: string | null; paid_at: string | null; created_at: string };
export const listTopups = (f: { advertiser?: number; status?: string; limit?: number }) => {
  const w: string[] = ["1=1"];
  const p: unknown[] = [];
  if (f.advertiser) { w.push("t.advertiser_id = ?"); p.push(f.advertiser); }
  if (f.status) { w.push("t.status = ?"); p.push(f.status); }
  return query<TopupRow>(`SELECT t.*, a.name AS advertiser_name FROM sky_ad_topups t JOIN sky_ad_advertisers a ON a.id = t.advertiser_id WHERE ${w.join(" AND ")} ORDER BY t.id DESC LIMIT ?`, [...p, f.limit ?? 50]).then((r) => r.map((x) => ({ ...x, amount: Number(x.amount), gst_percent: Number(x.gst_percent) })));
};
export type RefundRow = { id: number; advertiser_id: number; advertiser_name: string; balance: number; amount: number; status: string; reason: string | null; staff_note: string | null; requested_at: string; decided_at: string | null };
export const listRefunds = (f: { advertiser?: number; status?: string; limit?: number }) => {
  const w: string[] = ["1=1"];
  const p: unknown[] = [];
  if (f.advertiser) { w.push("r.advertiser_id = ?"); p.push(f.advertiser); }
  if (f.status) { w.push("r.status = ?"); p.push(f.status); }
  return query<RefundRow>(`SELECT r.*, a.name AS advertiser_name, a.balance FROM sky_ad_refunds r JOIN sky_ad_advertisers a ON a.id = r.advertiser_id WHERE ${w.join(" AND ")} ORDER BY FIELD(r.status, 'requested', 'approved', 'paid', 'rejected'), r.id DESC LIMIT ?`, [...p, f.limit ?? 50]).then((r) => r.map((x) => ({ ...x, amount: Number(x.amount), balance: Number(x.balance) })));
};
export type FlagRow = { id: number; campaign_id: number | null; campaign_name: string | null; advertiser_id: number | null; advertiser_name: string | null; kind: string; severity: string; detail: string; status: string; created_at: string };
export const listFlags = (status = "open", limit = 100) =>
  query<FlagRow>(
    `SELECT f.id, f.campaign_id, c.name AS campaign_name, f.advertiser_id, a.name AS advertiser_name, f.kind, f.severity, f.detail, f.status, f.created_at
     FROM sky_ad_flags f LEFT JOIN sky_ad_campaigns c ON c.id = f.campaign_id LEFT JOIN sky_ad_advertisers a ON a.id = COALESCE(f.advertiser_id, c.advertiser_id)
     WHERE (? = 'all' OR f.status = ?) ORDER BY FIELD(f.severity, 'high', 'medium', 'low'), f.id DESC LIMIT ?`,
    [status, status, limit],
  );
export type EnquiryRow = { id: number; name: string; business: string; email: string; phone: string; city: string; budget_band: string; goal: string; message: string | null; status: string; advertiser_id: number | null; staff_note: string | null; created_at: string };
export const listEnquiries = (status?: string, limit = 100) => query<EnquiryRow>(`SELECT * FROM sky_ad_enquiries ${status ? "WHERE status = ?" : ""} ORDER BY FIELD(status, 'new', 'contacted', 'converted', 'closed'), id DESC LIMIT ?`, status ? [status, limit] : [limit]);
export const reviewLog = (campaignId: number) =>
  query<{ id: number; staff_id: number | null; staff_name: string | null; action: string; note: string | null; checklist: string | null; created_at: string }>(
    "SELECT l.id, l.staff_id, TRIM(CONCAT(u.firstname, ' ', u.lastname)) AS staff_name, l.action, l.note, l.checklist, l.created_at FROM sky_ad_review_log l LEFT JOIN users u ON u.id = l.staff_id WHERE l.campaign_id = ? ORDER BY l.id DESC LIMIT 40",
    [campaignId],
  );

/* ── Overview ─────────────────────────────────────────────────────────────────────────── */
export async function adsOverview() {
  const [c, a, money, today, month, flags, refunds, enq, legacy] = await Promise.all([
    one<{ live: number; pending: number; paused: number; total: number }>("SELECT COALESCE(SUM(status = 'approved' AND start_date <= CURDATE() AND (end_date IS NULL OR end_date >= CURDATE())), 0) AS live, COALESCE(SUM(status = 'pending'), 0) AS pending, COALESCE(SUM(status = 'paused'), 0) AS paused, COUNT(*) AS total FROM sky_ad_campaigns"),
    one<{ n: number; active: number; liability: number }>("SELECT COUNT(*) AS n, COALESCE(SUM(status = 'active'), 0) AS active, COALESCE(SUM(balance), 0) AS liability FROM sky_ad_advertisers"),
    one<{ topups: number }>("SELECT COALESCE(SUM(amount), 0) AS topups FROM sky_ad_topups WHERE status = 'paid' AND paid_at >= CURDATE() - INTERVAL 29 DAY"),
    one<{ imp: number; clk: number; spend: number }>("SELECT COALESCE(SUM(impressions), 0) AS imp, COALESCE(SUM(clicks), 0) AS clk, COALESCE(SUM(spend), 0) AS spend FROM sky_ad_stats_daily WHERE day = CURDATE()"),
    one<{ imp: number; clk: number; spend: number }>("SELECT COALESCE(SUM(impressions), 0) AS imp, COALESCE(SUM(clicks), 0) AS clk, COALESCE(SUM(spend), 0) AS spend FROM sky_ad_stats_daily WHERE day >= CURDATE() - INTERVAL 29 DAY"),
    one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_ad_flags WHERE status = 'open'"),
    one<{ n: number; amt: number }>("SELECT COUNT(*) AS n, COALESCE(SUM(amount), 0) AS amt FROM sky_ad_refunds WHERE status IN ('requested','approved')"),
    one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_ad_enquiries WHERE status = 'new'"),
    one<{ live: number; imp: number; clk: number; spend: number }>("SELECT COALESCE(SUM(status = 'active'), 0) AS live, COALESCE(SUM(impressions), 0) AS imp, COALESCE(SUM(clicks), 0) AS clk, COALESCE(SUM(spend), 0) AS spend FROM seller_ad_campaigns").catch(() => null),
  ]);
  const num = (x: unknown) => Number(x ?? 0);
  return {
    live: num(c?.live), pending: num(c?.pending), paused: num(c?.paused), campaigns: num(c?.total),
    advertisers: num(a?.n), activeAdvertisers: num(a?.active), liability: num(a?.liability), topups30: num(money?.topups),
    today: { imp: num(today?.imp), clk: num(today?.clk), spend: num(today?.spend) },
    month: { imp: num(month?.imp), clk: num(month?.clk), spend: num(month?.spend) },
    flags: num(flags?.n), refunds: num(refunds?.n), refundAmount: num(refunds?.amt), enquiries: num(enq?.n),
    seller: { live: num(legacy?.live), imp: num(legacy?.imp), clk: num(legacy?.clk), spend: num(legacy?.spend) },
  };
}
export const spendBySlot = (days = 30) =>
  query<{ slot_key: string; label: string | null; spend: number; imp: number; clk: number }>(
    `SELECT c.slot_key, s.label, COALESCE(SUM(d.spend), 0) AS spend, COALESCE(SUM(d.impressions), 0) AS imp, COALESCE(SUM(d.clicks), 0) AS clk
     FROM sky_ad_stats_daily d JOIN sky_ad_campaigns c ON c.id = d.campaign_id LEFT JOIN sky_ad_slots s ON s.slot_key = c.slot_key
     WHERE d.day >= CURDATE() - INTERVAL ? DAY GROUP BY c.slot_key, s.label ORDER BY spend DESC`,
    [days - 1],
  ).then((r) => r.map((x) => ({ ...x, spend: Number(x.spend), imp: Number(x.imp), clk: Number(x.clk) })));
export const topAdvertisers = (days = 30, limit = 8) =>
  query<{ id: number; name: string; spend: number; imp: number; clk: number }>(
    `SELECT a.id, a.name, COALESCE(SUM(d.spend), 0) AS spend, COALESCE(SUM(d.impressions), 0) AS imp, COALESCE(SUM(d.clicks), 0) AS clk
     FROM sky_ad_stats_daily d JOIN sky_ad_campaigns c ON c.id = d.campaign_id JOIN sky_ad_advertisers a ON a.id = c.advertiser_id
     WHERE d.day >= CURDATE() - INTERVAL ? DAY GROUP BY a.id, a.name HAVING spend > 0 ORDER BY spend DESC LIMIT ?`,
    [days - 1, limit],
  ).then((r) => r.map((x) => ({ ...x, spend: Number(x.spend), imp: Number(x.imp), clk: Number(x.clk) })));

/** Range report, one row per campaign (CSV + table). */
export type ReportRow = { id: number; name: string; advertiser: string; slot: string; status: string; model: string; rate: number; imp: number; clk: number; invalid: number; spend: number };
export const campaignReport = (from: string, to: string) =>
  query<ReportRow>(
    `SELECT c.id, c.name, a.name AS advertiser, COALESCE(s.label, c.slot_key) AS slot, c.status, c.price_model AS model, c.rate,
            COALESCE(SUM(d.impressions), 0) AS imp, COALESCE(SUM(d.clicks), 0) AS clk, COALESCE(SUM(d.invalid_clicks), 0) AS invalid, COALESCE(SUM(d.spend), 0) AS spend
     FROM sky_ad_campaigns c JOIN sky_ad_advertisers a ON a.id = c.advertiser_id LEFT JOIN sky_ad_slots s ON s.slot_key = c.slot_key
     LEFT JOIN sky_ad_stats_daily d ON d.campaign_id = c.id AND d.day BETWEEN ? AND ?
     GROUP BY c.id, c.name, a.name, s.label, c.slot_key, c.status, c.price_model, c.rate HAVING imp > 0 OR clk > 0 OR spend > 0 ORDER BY spend DESC LIMIT 2000`,
    [from, to],
  ).then((r) => r.map((x) => ({ ...x, rate: Number(x.rate), imp: Number(x.imp), clk: Number(x.clk), invalid: Number(x.invalid), spend: Number(x.spend) })));

/* ── Seller Hub campaigns (existing system) as admin sees them ───────────────────────── */
export type SellerCampaignRow = { id: number; seller_role: string; seller_id: number; seller_name: string; name: string; type: string; placement: string; status: string; budget: number; spend: number; impressions: number; clicks: number; start_date: string; end_date: string | null };
export const listSellerCampaigns = (f: { status?: string; q?: string; limit?: number }) => {
  const w: string[] = ["1=1"];
  const p: unknown[] = [];
  if (f.status) { w.push("c.status = ?"); p.push(f.status); }
  if (f.q?.trim()) { w.push("(c.name LIKE ? OR COALESCE(v.shop_name, b.company_name, b.name) LIKE ?)"); p.push(`%${f.q.trim()}%`, `%${f.q.trim()}%`); }
  return query<SellerCampaignRow>(
    `SELECT c.id, c.seller_role, c.seller_id, COALESCE(v.shop_name, b.company_name, b.name, CONCAT(c.seller_role, ' #', c.seller_id)) AS seller_name, c.name, c.type, c.placement, c.status, c.budget, c.spend, c.impressions, c.clicks, c.start_date, c.end_date
     FROM seller_ad_campaigns c LEFT JOIN vendor_list v ON c.seller_role = 'vendor' AND v.id = c.seller_id LEFT JOIN b_vendor_list b ON c.seller_role = 'retailer' AND b.id = c.seller_id
     WHERE ${w.join(" AND ")} ORDER BY FIELD(c.status, 'active', 'paused', 'draft', 'ended'), c.id DESC LIMIT ?`,
    [...p, f.limit ?? 100],
  ).then((r) => r.map((x) => ({ ...x, budget: Number(x.budget), spend: Number(x.spend), impressions: Number(x.impressions), clicks: Number(x.clicks) })));
};

export { todayStr };

/** One paid top-up with its advertiser, only if it belongs to the given owner (receipt pages). */
export async function getTopupFor(id: number, owner: { role: string; id: number }) {
  const adv = await one<AdvertiserRow>("SELECT a.* FROM sky_ad_advertisers a JOIN sky_ad_topups t ON t.advertiser_id = a.id WHERE t.id = ? AND a.owner_role = ? AND a.owner_id = ?", [id, owner.role, owner.id]);
  if (!adv) return null;
  const t = (await listTopups({ advertiser: adv.id, limit: 500 })).find((x) => x.id === id);
  if (!t || t.status !== "paid") return null;
  return { topup: t, advertiser: adv };
}
