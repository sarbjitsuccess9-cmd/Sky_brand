import "server-only";
import { one, query } from "@/lib/db";

export type Category = { cat_key: string; label: string; partner_types: string; pick_credits: number; is_active: number; sort_order: number };
export const listCategories = () => query<Category>("SELECT cat_key, label, partner_types, pick_credits, is_active, sort_order FROM sky_enquiry_categories ORDER BY sort_order, cat_key");
export const activeCategories = () => query<Category>("SELECT cat_key, label, partner_types, pick_credits, is_active, sort_order FROM sky_enquiry_categories WHERE is_active = 1 ORDER BY sort_order, cat_key");

export type AdminEnquiry = {
  id: number; code: string; source_key: string; source_ref: string | null; category: string; cat_label: string | null; need_text: string; first_name: string; full_name: string | null; phone: string | null; email: string | null;
  owner_role: string | null; owner_id: number | null; city: string | null; state: string | null; budget_band: string | null; urgency: string | null; status: string; max_picks: number; picks_count: number;
  assigned_role: string | null; assigned_id: number | null; assigned_name: string | null; assigned_at: string | null; thread_id: number | null; lead_id: number | null; expires_at: string | null;
  created_at: string; offers: number; live_offers: number; partner_role: string; direct_id: number | null; close_reason: string | null; details: string | null;
};
const SEL = `e.id, e.code, e.source_key, e.source_ref, e.category, c.label AS cat_label, e.need_text, e.first_name, e.full_name, e.phone, e.email, e.owner_role, e.owner_id, e.city, e.state, e.budget_band, e.urgency,
  e.status, e.max_picks, e.picks_count, e.assigned_role, e.assigned_id, p.display_name AS assigned_name, e.assigned_at, e.thread_id, e.lead_id, e.expires_at, e.created_at, e.partner_role, e.direct_id, e.close_reason, e.details,
  (SELECT COUNT(*) FROM sky_enquiry_offers o WHERE o.enquiry_id = e.id) AS offers,
  (SELECT COUNT(*) FROM sky_enquiry_offers o WHERE o.enquiry_id = e.id AND o.state IN ('offered','viewed')) AS live_offers`;
const FROM = "FROM sky_enquiries e LEFT JOIN sky_enquiry_categories c ON c.cat_key = e.category LEFT JOIN sky_enquiry_partners p ON p.partner_role = e.assigned_role AND p.partner_id = e.assigned_id";

export type EnqFilters = { q?: string; status?: string; category?: string; from?: string; to?: string };
function where(f: EnqFilters) {
  const w = ["1=1"];
  const p: unknown[] = [];
  if (f.q) {
    const s = `%${f.q}%`;
    w.push("(e.code LIKE ? OR e.first_name LIKE ? OR e.full_name LIKE ? OR e.need_text LIKE ? OR e.city LIKE ? OR e.phone LIKE ? OR e.email LIKE ?)");
    p.push(s, s, s, s, s, s, s);
  }
  if (f.status) (w.push("e.status = ?"), p.push(f.status));
  if (f.category) (w.push("e.category = ?"), p.push(f.category));
  if (f.from && /^\d{4}-\d{2}-\d{2}$/.test(f.from)) (w.push("e.created_at >= ?"), p.push(`${f.from} 00:00:00`));
  if (f.to && /^\d{4}-\d{2}-\d{2}$/.test(f.to)) (w.push("e.created_at <= ?"), p.push(`${f.to} 23:59:59`));
  return { sql: w.join(" AND "), p };
}
export async function listEnquiries(f: EnqFilters, page: number, size = 20) {
  const { sql, p } = where(f);
  const [rows, t] = await Promise.all([
    query<AdminEnquiry>(`SELECT ${SEL} ${FROM} WHERE ${sql} ORDER BY e.id DESC LIMIT ? OFFSET ?`, [...p, size, (page - 1) * size]),
    one<{ n: number }>(`SELECT COUNT(*) AS n ${FROM} WHERE ${sql}`, p),
  ]);
  return { rows, total: Number(t?.n ?? 0) };
}
export const exportEnquiries = (f: EnqFilters) => { const { sql, p } = where(f); return query<AdminEnquiry>(`SELECT ${SEL} ${FROM} WHERE ${sql} ORDER BY e.id DESC LIMIT 50000`, p); };
export const getEnquiry = (id: number) => one<AdminEnquiry>(`SELECT ${SEL} ${FROM} WHERE e.id = ?`, [id]);

export async function enquiryDetail(id: number) {
  const [offers, picks, events] = await Promise.all([
    query<{ partner_role: string; partner_id: number; name: string | null; score: number; reason: string | null; state: string; offered_at: string; viewed_at: string | null; expires_at: string | null }>(
      `SELECT o.partner_role, o.partner_id, p.display_name AS name, o.score, o.reason, o.state, o.offered_at, o.viewed_at, o.expires_at FROM sky_enquiry_offers o LEFT JOIN sky_enquiry_partners p ON p.partner_role = o.partner_role AND p.partner_id = o.partner_id WHERE o.enquiry_id = ? ORDER BY o.score DESC, o.id`, [id]),
    query<{ partner_role: string; partner_id: number; name: string | null; credits: number; state: string; picked_at: string; released_at: string | null; release_reason: string | null; refunded: number }>(
      `SELECT k.partner_role, k.partner_id, p.display_name AS name, k.credits, k.state, k.picked_at, k.released_at, k.release_reason, k.refunded FROM sky_enquiry_picks k LEFT JOIN sky_enquiry_partners p ON p.partner_role = k.partner_role AND p.partner_id = k.partner_id WHERE k.enquiry_id = ? ORDER BY k.id`, [id]),
    query<{ kind: string; actor_role: string | null; actor_id: number | null; detail: string | null; created_at: string }>("SELECT kind, actor_role, actor_id, detail, created_at FROM sky_enquiry_events WHERE enquiry_id = ? ORDER BY id DESC LIMIT 100", [id]),
  ]);
  return { offers, picks, events };
}

export type PartnerAdmin = { partner_role: string; partner_id: number; display_name: string; partner_type: string; categories: string; states: string; cities: string; plan_key: string; rating: number; max_open: number; is_active: number; open_n: number; quota: number | null; extra: number | null; used: number | null };
export const listPartners = () =>
  query<PartnerAdmin>(
    `SELECT p.partner_role, p.partner_id, p.display_name, p.partner_type, p.categories, p.states, p.cities, p.plan_key, p.rating, p.max_open, p.is_active,
       (SELECT COUNT(*) FROM sky_enquiry_picks k WHERE k.partner_role = p.partner_role AND k.partner_id = p.partner_id AND k.state = 'active') AS open_n,
       q.quota, q.extra, q.used
     FROM sky_enquiry_partners p LEFT JOIN sky_enquiry_quota q ON q.partner_role = p.partner_role AND q.partner_id = p.partner_id AND q.period = DATE_FORMAT(NOW(), '%Y-%m')
     ORDER BY p.is_active DESC, p.display_name LIMIT 500`,
  );
export const listPlanQuotas = () => query<{ plan_key: string; label: string; monthly_picks: number; priority: number }>("SELECT plan_key, label, monthly_picks, priority FROM sky_enquiry_plan_quota ORDER BY sort_order, plan_key");
export const listSettings = () => query<{ setting_key: string; setting_value: string; description: string | null }>("SELECT setting_key, setting_value, description FROM sky_enquiry_settings ORDER BY setting_key");

export async function enquiryStats() {
  const r = await one<{ open_n: number; assigned: number; expired: number; nobody: number; today: number; avg_mins: number | null }>(
    `SELECT SUM(status = 'open') AS open_n, SUM(status = 'assigned') AS assigned, SUM(status = 'expired') AS expired,
       SUM(status = 'open' AND NOT EXISTS (SELECT 1 FROM sky_enquiry_offers o WHERE o.enquiry_id = sky_enquiries.id AND o.state IN ('offered','viewed'))) AS nobody,
       SUM(created_at >= CURDATE()) AS today, AVG(IF(assigned_at IS NOT NULL, TIMESTAMPDIFF(MINUTE, created_at, assigned_at), NULL)) AS avg_mins
     FROM sky_enquiries WHERE created_at > NOW() - INTERVAL 90 DAY`,
  );
  return { open: Number(r?.open_n ?? 0), assigned: Number(r?.assigned ?? 0), expired: Number(r?.expired ?? 0), nobody: Number(r?.nobody ?? 0), today: Number(r?.today ?? 0), avgMins: r?.avg_mins == null ? null : Math.round(Number(r.avg_mins)) };
}
