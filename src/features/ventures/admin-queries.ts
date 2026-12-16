import "server-only";
import { one, query } from "@/lib/db";
import { activeStaffSql } from "@/features/admin/staff/legacy";

export const listStaff = () => query<{ id: number; name: string }>(`SELECT id, TRIM(CONCAT(firstname, ' ', lastname)) AS name FROM users WHERE ${activeStaffSql("")} ORDER BY firstname, id`);

export async function ventureStats() {
  const r = await one<{ v: number; pub: number; req: number; pend: number; brief: number; newb: number; picks: number }>(
    `SELECT (SELECT COUNT(*) FROM sky_ventures) v, (SELECT COUNT(*) FROM sky_ventures WHERE is_published = 1) pub,
            (SELECT COUNT(*) FROM sky_venture_requests) req, (SELECT COUNT(*) FROM sky_venture_requests WHERE status = 'pending') pend,
            (SELECT COUNT(*) FROM sky_automation_briefs) brief, (SELECT COUNT(*) FROM sky_automation_briefs WHERE status = 'new') newb,
            (SELECT COUNT(*) FROM sky_venture_picks) picks`,
  );
  return r ?? { v: 0, pub: 0, req: 0, pend: 0, brief: 0, newb: 0, picks: 0 };
}

export type AdminVenture = { id: number; slug: string; name: string; status: string; is_published: number; is_featured: number; category_name: string | null; view_count: number; picks: number; requests: number; updated_at: string };
export async function adminVentures(f: { q?: string; status?: string; cat?: string }): Promise<AdminVenture[]> {
  const where = ["1=1"];
  const p: unknown[] = [];
  if (f.q) { where.push("(v.name LIKE ? OR v.slug LIKE ? OR v.tagline LIKE ?)"); p.push(...Array(3).fill(`%${f.q}%`)); }
  if (f.status) { where.push("v.status = ?"); p.push(f.status); }
  if (f.cat) { where.push("c.slug = ?"); p.push(f.cat); }
  return query<AdminVenture>(
    `SELECT v.id, v.slug, v.name, v.status, v.is_published, v.is_featured, c.name AS category_name, v.view_count, v.updated_at,
            (SELECT COUNT(*) FROM sky_venture_picks k WHERE k.venture_id = v.id) AS picks,
            (SELECT COUNT(*) FROM sky_venture_request_items i WHERE i.venture_id = v.id) AS requests
     FROM sky_ventures v LEFT JOIN sky_venture_categories c ON c.id = v.category_id WHERE ${where.join(" AND ")} ORDER BY v.sort_order, v.id`, p,
  );
}
export const allCategories = () => query<{ id: number; slug: string; name: string; blurb: string | null; motif: string; sort_order: number; is_active: number }>("SELECT id, slug, name, blurb, motif, sort_order, is_active FROM sky_venture_categories ORDER BY sort_order, id");

export type AdminRequest = { id: number; code: string; name: string; phone: string | null; email: string | null; city: string | null; budget_band: string | null; timeline: string | null; message: string | null; status: string; pipeline: string; assignee_staff_id: number | null; assignee_name: string | null; decline_reason: string | null; enquiry_id: number | null; lead_id: number | null; created_at: string; decided_at: string | null; ventures: string; member: string | null };
export async function adminRequests(f: { q?: string; status?: string }, page = 1, size = 20): Promise<{ rows: AdminRequest[]; total: number }> {
  const where = ["1=1"];
  const p: unknown[] = [];
  if (f.q) { where.push("(r.code LIKE ? OR r.name LIKE ? OR r.email LIKE ? OR r.phone LIKE ? OR r.city LIKE ?)"); p.push(...Array(5).fill(`%${f.q}%`)); }
  if (f.status) { where.push("r.status = ?"); p.push(f.status); }
  const total = (await one<{ n: number }>(`SELECT COUNT(*) n FROM sky_venture_requests r WHERE ${where.join(" AND ")}`, p))?.n ?? 0;
  const rows = await query<AdminRequest>(
    `SELECT r.id, r.code, r.name, r.phone, r.email, r.city, r.budget_band, r.timeline, r.message, r.status, r.pipeline, r.assignee_staff_id, TRIM(CONCAT(u.firstname, ' ', u.lastname)) AS assignee_name, r.decline_reason, r.enquiry_id, r.lead_id, r.created_at, r.decided_at,
            (SELECT GROUP_CONCAT(v.name ORDER BY v.sort_order SEPARATOR ', ') FROM sky_venture_request_items i JOIN sky_ventures v ON v.id = i.venture_id WHERE i.request_id = r.id) AS ventures,
            IF(r.owner_role IS NULL, NULL, CONCAT(r.owner_role, ' #', r.owner_id)) AS member
     FROM sky_venture_requests r LEFT JOIN users u ON u.id = r.assignee_staff_id WHERE ${where.join(" AND ")} ORDER BY FIELD(r.status, 'pending', 'approved', 'declined'), r.id DESC LIMIT ? OFFSET ?`, [...p, size, (page - 1) * size],
  );
  return { rows, total };
}
export const exportRequests = async () => (await adminRequests({}, 1, 5000)).rows;

export type AdminBrief = { id: number; code: string; business_name: string; sector: string | null; contact_name: string; phone: string | null; email: string | null; city: string | null; score: number; tier: string; team_key: string | null; team_label: string | null; status: string; assignee_staff_id: number | null; assignee_name: string | null; created_at: string };
export async function adminBriefs(f: { q?: string; status?: string; team?: string }, page = 1, size = 25): Promise<{ rows: AdminBrief[]; total: number }> {
  const where = ["1=1"];
  const p: unknown[] = [];
  if (f.q) { where.push("(b.code LIKE ? OR b.business_name LIKE ? OR b.contact_name LIKE ? OR b.email LIKE ?)"); p.push(...Array(4).fill(`%${f.q}%`)); }
  if (f.status) { where.push("b.status = ?"); p.push(f.status); }
  if (f.team) { where.push("b.team_key = ?"); p.push(f.team); }
  const total = (await one<{ n: number }>(`SELECT COUNT(*) n FROM sky_automation_briefs b WHERE ${where.join(" AND ")}`, p))?.n ?? 0;
  const rows = await query<AdminBrief>(
    `SELECT b.id, b.code, b.business_name, b.sector, b.contact_name, b.phone, b.email, b.city, b.score, b.tier, b.team_key, r.team_label, b.status, b.assignee_staff_id, TRIM(CONCAT(u.firstname, ' ', u.lastname)) AS assignee_name, b.created_at
     FROM sky_automation_briefs b LEFT JOIN sky_automation_routes r ON r.id = b.route_id LEFT JOIN users u ON u.id = b.assignee_staff_id WHERE ${where.join(" AND ")} ORDER BY b.id DESC LIMIT ? OFFSET ?`, [...p, size, (page - 1) * size],
  );
  return { rows, total };
}
export async function getBrief(id: number) {
  return one<AdminBrief & { answers: string | null; brief: string | null; staff_note: string | null; enquiry_id: number | null; lead_id: number | null; state: string | null; business_type: string | null; visitor_key: string | null; owner_role: string | null; owner_id: number | null }>(
    `SELECT b.*, r.team_label, TRIM(CONCAT(u.firstname, ' ', u.lastname)) AS assignee_name FROM sky_automation_briefs b LEFT JOIN sky_automation_routes r ON r.id = b.route_id LEFT JOIN users u ON u.id = b.assignee_staff_id WHERE b.id = ?`, [id],
  );
}
export const listRoutes = () => query<{ id: number; name: string; team_key: string; team_label: string; sectors: string | null; min_score: number; pro_offer: number; note: string | null; sort_order: number; is_active: number }>("SELECT id, name, team_key, team_label, sectors, min_score, pro_offer, note, sort_order, is_active FROM sky_automation_routes ORDER BY sort_order, id");
export const listAutoQuestions = () => query<{ id: number; sector: string; grp: string; q_key: string; label: string; help: string | null; type: string; options: string | null; show_if: string | null; sort_order: number; is_active: number }>("SELECT id, sector, grp, q_key, label, help, type, options, show_if, sort_order, is_active FROM sky_automation_questions ORDER BY sector, sort_order, id");

/* ── guides ── */
export type GuideRow = { id: number; slug: string; name: string; category: string; summary: string | null; keywords: string | null; venture_slug: string | null; status: string; version: number; is_active: number; updated_at: string; runs: number; helpful: number; unhelpful: number; avg_seconds: number | null; last_run: string | null; questions: number };
export const listGuidesAdmin = () => query<GuideRow>(
  `SELECT g.id, g.slug, g.name, g.category, g.summary, g.keywords, g.venture_slug, g.status, g.version, g.is_active, g.updated_at,
     (SELECT COUNT(*) FROM sky_guide_runs r WHERE r.guide_id = g.id) runs,
     (SELECT COUNT(*) FROM sky_guide_runs r WHERE r.guide_id = g.id AND r.helpful = 1) helpful,
     (SELECT COUNT(*) FROM sky_guide_runs r WHERE r.guide_id = g.id AND r.helpful = 0) unhelpful,
     (SELECT ROUND(AVG(r.seconds)) FROM sky_guide_runs r WHERE r.guide_id = g.id) avg_seconds,
     (SELECT MAX(r.created_at) FROM sky_guide_runs r WHERE r.guide_id = g.id) last_run,
     (SELECT COUNT(*) FROM sky_guide_questions q WHERE q.guide_id = g.id) questions
   FROM sky_guides g ORDER BY g.category, g.name`,
);
export type GuideFull = { id: number; slug: string; name: string; category: string; summary: string | null; keywords: string | null; venture_slug: string | null; intro_script: string | null; closing_script: string | null; enquiry_category: string | null; lead_interest: string | null; escalate_team: string | null; escalation: string | null; status: string; version: number; is_active: number; updated_at: string };
export type GQ = { id: number; sort_order: number; q_key: string; label: string; say: string | null; help: string | null; type: string; options: string | null; required: number; rule_text: string | null; show_if: string | null };
export type GA = { id: number; sort_order: number; kind: string; title: string; body: string; keywords: string | null };
export const getGuide = (id: number) => one<GuideFull>("SELECT * FROM sky_guides WHERE id = ?", [id]);
export const guideQuestions = (id: number) => query<GQ>("SELECT id, sort_order, q_key, label, say, help, type, options, required, rule_text, show_if FROM sky_guide_questions WHERE guide_id = ? ORDER BY sort_order, id", [id]);
export const guideAnswers = (id: number) => query<GA>("SELECT id, sort_order, kind, title, body, keywords FROM sky_guide_answers WHERE guide_id = ? ORDER BY FIELD(kind, 'warning', 'objection', 'faq', 'snippet'), sort_order, id", [id]);
export const guideVersions = (id: number) => query<{ id: number; version: number; note: string | null; saved_at: string; saved_by: number | null }>("SELECT id, version, note, saved_at, saved_by FROM sky_guide_versions WHERE guide_id = ? ORDER BY version DESC", [id]);
export const guideRecentRuns = (id: number) => query<{ id: number; customer_name: string | null; outcome: string; helpful: number | null; feedback: string | null; seconds: number | null; created_at: string; staff: string | null }>(
  "SELECT r.id, r.customer_name, r.outcome, r.helpful, r.feedback, r.seconds, r.created_at, TRIM(CONCAT(u.firstname, ' ', u.lastname)) AS staff FROM sky_guide_runs r LEFT JOIN users u ON u.id = r.staff_id WHERE r.guide_id = ? ORDER BY r.id DESC LIMIT 12", [id]);
export const enquiryCategories = () => query<{ cat_key: string; label: string }>("SELECT cat_key, label FROM sky_enquiry_categories WHERE is_active = 1 ORDER BY sort_order");
