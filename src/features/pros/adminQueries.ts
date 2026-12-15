import "server-only";
import { one, query } from "@/lib/db";
import type { Pro } from "./queries";

// Staff-side reads for Admin → Professionals. Mobile / e-mail appear here because staff may see them (permission "pros"); KYC numbers show only the last 4.
export type AdminProRow = Pro & { type_label: string; open_cases: number; total_cases: number; won_cases: number; pending_kyc: number };

export async function adminListPros(f: { q?: string; type?: string; status?: string; city?: string; plan?: string; page?: number; pageSize?: number; all?: boolean }) {
  const w = ["p.deleted_at IS NULL"]; const params: unknown[] = [];
  if (f.q) { w.push("(p.name LIKE ? OR p.business_name LIKE ? OR p.email LIKE ? OR p.mobile LIKE ? OR p.public_code LIKE ? OR p.registration_no LIKE ?)"); const l = `%${f.q}%`; params.push(l, l, l, l, l, l); }
  if (f.type) { w.push("p.type_key = ?"); params.push(f.type); }
  if (f.status) { w.push("p.status = ?"); params.push(f.status); }
  if (f.plan) { w.push("p.plan_key = ?"); params.push(f.plan); }
  if (f.city) { w.push("(p.city LIKE ? OR p.state LIKE ?)"); params.push(`%${f.city}%`, `%${f.city}%`); }
  const size = f.all ? 20000 : f.pageSize ?? 25;
  const offset = f.all ? 0 : ((f.page ?? 1) - 1) * size;
  const [rows, total] = await Promise.all([
    query<AdminProRow>(
      `SELECT p.*, t.label AS type_label,
         (SELECT COUNT(*) FROM sky_pro_cases c WHERE c.pro_id = p.id AND c.status = 'open') AS open_cases,
         (SELECT COUNT(*) FROM sky_pro_cases c WHERE c.pro_id = p.id) AS total_cases,
         (SELECT COUNT(*) FROM sky_pro_cases c WHERE c.pro_id = p.id AND c.status = 'won') AS won_cases,
         (SELECT COUNT(*) FROM sky_pro_kyc k WHERE k.pro_id = p.id AND k.status = 'submitted') AS pending_kyc
       FROM sky_pros p LEFT JOIN sky_pro_types t ON t.type_key = p.type_key WHERE ${w.join(" AND ")} ORDER BY p.id DESC LIMIT ? OFFSET ?`, [...params, size, offset]),
    one<{ n: number }>(`SELECT COUNT(*) AS n FROM sky_pros p WHERE ${w.join(" AND ")}`, params),
  ]);
  return { rows, total: total?.n ?? 0 };
}

export async function adminCounts() {
  const r = await one<{ pending: number; verified: number; suspended: number; kyc: number; complaints: number; payouts: number; unpaid: number; referrals: number }>(
    `SELECT (SELECT COUNT(*) FROM sky_pros WHERE status = 'pending' AND deleted_at IS NULL) AS pending,
            (SELECT COUNT(*) FROM sky_pros WHERE status = 'verified' AND deleted_at IS NULL) AS verified,
            (SELECT COUNT(*) FROM sky_pros WHERE status = 'suspended' AND deleted_at IS NULL) AS suspended,
            (SELECT COUNT(*) FROM sky_pro_kyc WHERE status = 'submitted') AS kyc,
            (SELECT COUNT(*) FROM sky_pro_complaints WHERE status IN ('open','investigating')) AS complaints,
            (SELECT COUNT(*) FROM sky_pro_payouts WHERE status IN ('requested','approved')) AS payouts,
            (SELECT COUNT(*) FROM sky_pro_quotes WHERE status IN ('accepted','invoiced')) AS unpaid,
            (SELECT COUNT(*) FROM sky_pro_referrals WHERE status = 'suggested') AS referrals`);
  return r ?? { pending: 0, verified: 0, suspended: 0, kyc: 0, complaints: 0, payouts: 0, unpaid: 0, referrals: 0 };
}

export const adminKyc = (proId: number) =>
  query<{ id: number; kind: string; label: string | null; number_last4: string | null; stored_path: string | null; original_name: string | null; status: string; note: string | null; created_at: string; reviewed_at: string | null }>(
    "SELECT id, kind, label, number_last4, stored_path, original_name, status, note, created_at, reviewed_at FROM sky_pro_kyc WHERE pro_id = ? ORDER BY id DESC", [proId]);

export const adminCases = (proId: number) =>
  query<{ id: number; code: string; title: string; first_name: string; status: string; stage: string; fee_amount: number; fee_paid: number; created_at: string }>(
    "SELECT id, code, title, first_name, status, stage, fee_amount, fee_paid, created_at FROM sky_pro_cases WHERE pro_id = ? ORDER BY id DESC LIMIT 50", [proId]);

export const adminReviews = (proId: number) =>
  query<{ id: number; reviewer_name: string; rating: number; body: string | null; status: string; created_at: string }>(
    "SELECT id, reviewer_name, rating, body, status, created_at FROM sky_pro_reviews WHERE pro_id = ? ORDER BY id DESC LIMIT 50", [proId]);

export const adminComplaints = (status?: string, proId?: number) => {
  const w: string[] = []; const p: unknown[] = [];
  if (status && status !== "all") { w.push("c.status = ?"); p.push(status); }
  if (proId) { w.push("c.pro_id = ?"); p.push(proId); }
  return query<{ id: number; pro_id: number; pro_name: string; case_id: number | null; body: string; status: string; resolution: string | null; created_at: string; from_role: string | null }>(
    `SELECT c.id, c.pro_id, COALESCE(NULLIF(p.business_name,''), p.name) AS pro_name, c.case_id, c.body, c.status, c.resolution, c.created_at, c.from_role
     FROM sky_pro_complaints c JOIN sky_pros p ON p.id = c.pro_id ${w.length ? `WHERE ${w.join(" AND ")}` : ""} ORDER BY FIELD(c.status,'open','investigating','resolved','dismissed'), c.id DESC LIMIT 200`, p);
};

export const adminPayouts = (status?: string) =>
  query<{ id: number; pro_id: number; pro_name: string; amount: number; status: string; reference: string | null; note: string | null; requested_at: string; balance: number }>(
    `SELECT o.id, o.pro_id, COALESCE(NULLIF(p.business_name,''), p.name) AS pro_name, o.amount, o.status, o.reference, o.note, o.requested_at,
       (SELECT COALESCE(SUM(amount),0) FROM sky_pro_ledger l WHERE l.pro_id = o.pro_id) AS balance
     FROM sky_pro_payouts o JOIN sky_pros p ON p.id = o.pro_id ${status && status !== "all" ? "WHERE o.status = ?" : ""} ORDER BY FIELD(o.status,'requested','approved','paid','rejected'), o.id DESC LIMIT 200`, status && status !== "all" ? [status] : []);

export const unpaidQuotes = () =>
  query<{ id: number; number: string; title: string; amount: number; gst_percent: number; status: string; pro_id: number; pro_name: string; case_code: string; first_name: string }>(
    `SELECT q.id, q.number, q.title, q.amount, q.gst_percent, q.status, q.pro_id, COALESCE(NULLIF(p.business_name,''), p.name) AS pro_name, c.code AS case_code, c.first_name
     FROM sky_pro_quotes q JOIN sky_pros p ON p.id = q.pro_id JOIN sky_pro_cases c ON c.id = q.case_id WHERE q.status IN ('accepted','invoiced') ORDER BY q.id DESC LIMIT 100`);

export const adminLedger = (proId?: number, limit = 100) =>
  query<{ id: number; pro_id: number; pro_name: string; kind: string; amount: number; note: string | null; created_at: string }>(
    `SELECT l.id, l.pro_id, COALESCE(NULLIF(p.business_name,''), p.name) AS pro_name, l.kind, l.amount, l.note, l.created_at
     FROM sky_pro_ledger l JOIN sky_pros p ON p.id = l.pro_id ${proId ? "WHERE l.pro_id = ?" : ""} ORDER BY l.id DESC LIMIT ?`, proId ? [proId, limit] : [limit]);

export const adminTypesWithCounts = () =>
  query<{ type_key: string; label: string; plural: string; tagline: string; description: string | null; registration_label: string; requires_licence: number; stages: string | null; checklists: string | null; sort_order: number; is_active: number; pros: number; verified: number }>(
    `SELECT t.*, (SELECT COUNT(*) FROM sky_pros p WHERE p.type_key = t.type_key AND p.deleted_at IS NULL) AS pros,
       (SELECT COUNT(*) FROM sky_pros p WHERE p.type_key = t.type_key AND p.status = 'verified' AND p.deleted_at IS NULL) AS verified
     FROM sky_pro_types t ORDER BY t.sort_order, t.label`);

export const adminPlansWithCounts = () =>
  query<{ plan_key: string; label: string; tagline: string; price: number; duration_days: number; gst_percent: number; monthly_picks: number; priority: number; max_open: number; perks: string | null; type_keys: string; is_active: number; sort_order: number; subs: number }>(
    `SELECT pl.*, (SELECT COUNT(*) FROM sky_pros p WHERE p.plan_key = pl.plan_key AND p.deleted_at IS NULL) AS subs FROM sky_pro_plans pl ORDER BY pl.sort_order, pl.price`);

export const adminPacks = () => query<{ pack_key: string; label: string; credits: number; price: number; gst_percent: number; is_active: number; sort_order: number }>("SELECT * FROM sky_pro_credit_packs ORDER BY sort_order");
export const adminSettings = () => query<{ skey: string; svalue: string; description: string | null }>("SELECT skey, svalue, description FROM sky_pro_settings ORDER BY skey");
export const adminCategoryMap = () => query<{ cat_key: string; label: string; partner_types: string; pick_credits: number; is_active: number }>("SELECT cat_key, label, partner_types, pick_credits, is_active FROM sky_enquiry_categories ORDER BY sort_order");

export const adminLinks = () =>
  query<{ id: number; from_type: string; to_type: string; note: string | null; weight: number; is_active: number; from_label: string; to_label: string }>(
    `SELECT l.*, COALESCE(a.label, l.from_type) AS from_label, COALESCE(b.label, l.to_type) AS to_label FROM sky_partner_links l
     LEFT JOIN sky_pro_types a ON a.type_key = l.from_type LEFT JOIN sky_pro_types b ON b.type_key = l.to_type ORDER BY l.from_type, l.weight DESC`);

export const adminReferrals = () =>
  query<{ id: number; case_id: number; case_code: string; first_name: string; from_pro: string; to_type: string; category: string | null; note: string | null; status: string; enquiry_id: number | null; created_at: string }>(
    `SELECT r.id, r.case_id, c.code AS case_code, c.first_name, COALESCE(NULLIF(p.business_name,''), p.name) AS from_pro, r.to_type, r.category, r.note, r.status, r.enquiry_id, r.created_at
     FROM sky_pro_referrals r JOIN sky_pro_cases c ON c.id = r.case_id JOIN sky_pros p ON p.id = r.from_pro_id ORDER BY FIELD(r.status,'suggested','enquiry_created','dismissed'), r.id DESC LIMIT 200`);

/** Performance by type and by professional (reports tab). */
export async function typeReport() {
  return query<{ type_key: string; label: string; verified: number; cases: number; won: number; avg_rating: number | null; revenue: number; commission: number; credits_used: number }>(
    `SELECT t.type_key, t.label,
       (SELECT COUNT(*) FROM sky_pros p WHERE p.type_key = t.type_key AND p.status = 'verified' AND p.deleted_at IS NULL) AS verified,
       (SELECT COUNT(*) FROM sky_pro_cases c WHERE c.type_key = t.type_key) AS cases,
       (SELECT COUNT(*) FROM sky_pro_cases c WHERE c.type_key = t.type_key AND c.status = 'won') AS won,
       (SELECT AVG(p.rating) FROM sky_pros p WHERE p.type_key = t.type_key AND p.rating_count > 0) AS avg_rating,
       (SELECT COALESCE(SUM(l.amount),0) FROM sky_pro_ledger l JOIN sky_pros p ON p.id = l.pro_id WHERE p.type_key = t.type_key AND l.kind = 'earning') AS revenue,
       (SELECT COALESCE(-SUM(l.amount),0) FROM sky_pro_ledger l JOIN sky_pros p ON p.id = l.pro_id WHERE p.type_key = t.type_key AND l.kind = 'commission') AS commission,
       (SELECT COALESCE(SUM(c.credits),0) FROM sky_pro_cases c WHERE c.type_key = t.type_key) AS credits_used
     FROM sky_pro_types t ORDER BY t.sort_order`);
}
export const topPros = () =>
  query<{ id: number; name: string; type_label: string; cases: number; won: number; rating: number; rating_count: number; complaints: number }>(
    `SELECT p.id, COALESCE(NULLIF(p.business_name,''), p.name) AS name, t.label AS type_label, p.rating, p.rating_count,
       (SELECT COUNT(*) FROM sky_pro_cases c WHERE c.pro_id = p.id) AS cases, (SELECT COUNT(*) FROM sky_pro_cases c WHERE c.pro_id = p.id AND c.status = 'won') AS won,
       (SELECT COUNT(*) FROM sky_pro_complaints x WHERE x.pro_id = p.id) AS complaints
     FROM sky_pros p JOIN sky_pro_types t ON t.type_key = p.type_key WHERE p.deleted_at IS NULL AND p.status IN ('verified','suspended') ORDER BY won DESC, cases DESC, p.rating DESC LIMIT 25`);
