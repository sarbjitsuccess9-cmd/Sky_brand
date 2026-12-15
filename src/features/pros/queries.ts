import "server-only";
import { one, query } from "@/lib/db";
import { DEFAULT_STAGES, type ProStatus, type Stage } from "./types";

// Reads for the partner panel (/pro), the public directory (/pros) and Admin → Professionals. Docs: docs/modules/pros.md
// Every panel query filters by the signed-in professional's id. Public queries return profile-card fields only (never e-mail / mobile).

export type ProType = {
  type_key: string; label: string; plural: string; tagline: string; description: string | null; registration_label: string; requires_licence: number;
  stages: string | null; checklists: string | null; sort_order: number; is_active: number;
};
export type Pro = {
  id: number; public_code: string; type_key: string; name: string; email: string; mobile: string; business_name: string | null; registration_no: string | null;
  city: string | null; state: string | null; pincode: string | null; service_area: "city" | "state" | "india"; categories: string; services_text: string | null; languages: string | null;
  experience_years: number; bio: string | null; avatar: string | null; status: ProStatus; status_reason: string | null; verified_at: string | null; rating: number; rating_count: number;
  featured: number; accepting: number; max_open: number; plan_key: string; plan_ends_at: string | null; commission_pct: number | null; google_id: string | null; created_at: string; last_login_at: string | null;
};
export type Plan = {
  plan_key: string; label: string; tagline: string; price: number; duration_days: number; gst_percent: number; monthly_picks: number; priority: number; max_open: number;
  perks: string | null; type_keys: string; is_active: number; sort_order: number;
};

export const parseJson = <T,>(s: string | null | undefined, fallback: T): T => {
  try { return s ? (JSON.parse(s) as T) : fallback; } catch { return fallback; }
};

/* ── Types ───────────────────────────────────────────────────────────────────────────── */
export const listTypes = (all = false) =>
  query<ProType>(`SELECT * FROM sky_pro_types ${all ? "" : "WHERE is_active = 1"} ORDER BY sort_order, label`);
export const getType = (key: string) => one<ProType>("SELECT * FROM sky_pro_types WHERE type_key = ?", [key]);
export async function listProTypeOptions() {
  const rows = await query<ProType>("SELECT type_key, label, registration_label FROM sky_pro_types WHERE is_active = 1 ORDER BY sort_order, label").catch(() => [] as ProType[]);
  return rows.map((t) => ({ key: t.type_key, label: t.label, registrationLabel: t.registration_label }));
}
export const stagesOf = (t: Pick<ProType, "stages"> | null): Stage[] => {
  const s = parseJson<Stage[]>(t?.stages, []);
  return s.length ? s : DEFAULT_STAGES;
};

/* ── The professional ───────────────────────────────────────────────────────────────── */
export const getPro = (id: number) => one<Pro>("SELECT * FROM sky_pros WHERE id = ? AND deleted_at IS NULL", [id]);
export const getProByCode = (code: string) => one<Pro>("SELECT * FROM sky_pros WHERE public_code = ? AND deleted_at IS NULL", [code]);

export const listPlans = (activeOnly = true) =>
  query<Plan>(`SELECT * FROM sky_pro_plans ${activeOnly ? "WHERE is_active = 1" : ""} ORDER BY sort_order, price`);
export const getPlan = (key: string) => one<Plan>("SELECT * FROM sky_pro_plans WHERE plan_key = ?", [key]);

/** The plan a professional really has right now (an ended paid plan falls back to free). */
export async function effectivePlan(p: Pick<Pro, "plan_key" | "plan_ends_at">): Promise<Plan | null> {
  const ended = p.plan_key !== "free" && p.plan_ends_at && new Date(p.plan_ends_at.replace(" ", "T")).getTime() < Date.now();
  return (await getPlan(ended ? "free" : p.plan_key)) ?? (await getPlan("free"));
}

export type ProStats = { openCases: number; wonCases: number; newOffers: number; creditsLeft: number; balance: number; pendingPayout: number; unreviewed: number };

/* ── Public directory (profile cards: no phone, no e-mail) ───────────────────────────── */
export type ProCard = {
  public_code: string; type_key: string; type_label: string; name: string; business_name: string | null; city: string | null; state: string | null; languages: string | null;
  experience_years: number; bio: string | null; avatar: string | null; rating: number; rating_count: number; featured: number; registration_ok: number; plan_key: string; categories: string;
};
const CARD_COLS = `p.public_code, p.type_key, t.label AS type_label, p.name, p.business_name, p.city, p.state, p.languages, p.experience_years, p.bio, p.avatar,
  p.rating, p.rating_count, p.featured, (p.registration_no IS NOT NULL AND p.registration_no <> '') AS registration_ok, p.plan_key, p.categories`;

export async function listPublicPros(f: { q?: string; type?: string; city?: string; page?: number; pageSize?: number }) {
  const where = ["p.status = 'verified'", "p.deleted_at IS NULL", "t.is_active = 1"];
  const params: unknown[] = [];
  if (f.type) { where.push("p.type_key = ?"); params.push(f.type); }
  if (f.city) { where.push("(p.city LIKE ? OR p.state LIKE ?)"); params.push(`%${f.city}%`, `%${f.city}%`); }
  if (f.q) { where.push("(p.name LIKE ? OR p.business_name LIKE ? OR p.services_text LIKE ?)"); params.push(`%${f.q}%`, `%${f.q}%`, `%${f.q}%`); }
  const size = f.pageSize ?? 12;
  const offset = ((f.page ?? 1) - 1) * size;
  const [rows, total] = await Promise.all([
    query<ProCard>(
      `SELECT ${CARD_COLS} FROM sky_pros p JOIN sky_pro_types t ON t.type_key = p.type_key WHERE ${where.join(" AND ")}
       ORDER BY p.featured DESC, FIELD(p.plan_key,'elite','growth','basic','free'), p.rating DESC, p.rating_count DESC, p.id LIMIT ? OFFSET ?`,
      [...params, size, offset],
    ),
    one<{ n: number }>(`SELECT COUNT(*) AS n FROM sky_pros p JOIN sky_pro_types t ON t.type_key = p.type_key WHERE ${where.join(" AND ")}`, params),
  ]);
  return { rows, total: total?.n ?? 0 };
}
export const getPublicPro = (code: string) =>
  one<ProCard & { id: number; accepting: number; service_area: string }>(
    `SELECT p.id, p.accepting, p.service_area, ${CARD_COLS} FROM sky_pros p JOIN sky_pro_types t ON t.type_key = p.type_key WHERE p.public_code = ? AND p.status = 'verified' AND p.deleted_at IS NULL`,
    [code],
  );
export const publicServices = (proId: number) =>
  query<{ id: number; title: string; description: string | null; price_from: number; price_to: number }>("SELECT id, title, description, price_from, price_to FROM sky_pro_services WHERE pro_id = ? AND is_active = 1 ORDER BY id", [proId]);
export const publicReviews = (proId: number, limit = 10) =>
  query<{ id: number; reviewer_name: string; rating: number; body: string | null; reply: string | null; created_at: string }>(
    "SELECT id, reviewer_name, rating, body, reply, created_at FROM sky_pro_reviews WHERE pro_id = ? AND status = 'published' ORDER BY id DESC LIMIT ?", [proId, limit]);
export const publicAvailability = (proId: number) =>
  query<{ weekday: number; is_on: number; start_time: string; end_time: string }>("SELECT weekday, is_on, start_time, end_time FROM sky_pro_availability WHERE pro_id = ? ORDER BY weekday", [proId]);

/** Verified professionals of the types a given type "works with" — the next-professional suggestion on a case. */
export async function suggestNext(fromType: string, city: string | null, limit = 6) {
  const links = await query<{ to_type: string; note: string | null; weight: number; label: string }>(
    `SELECT l.to_type, l.note, l.weight, t.label FROM sky_partner_links l JOIN sky_pro_types t ON t.type_key = l.to_type
     WHERE l.from_type = ? AND l.is_active = 1 AND t.is_active = 1 ORDER BY l.weight DESC`, [fromType]);
  const out: { to_type: string; label: string; note: string | null; pros: ProCard[] }[] = [];
  for (const l of links.slice(0, limit)) {
    const { rows } = await listPublicPros({ type: l.to_type, city: city ?? undefined, pageSize: 3 });
    out.push({ to_type: l.to_type, label: l.label, note: l.note, pros: rows.length ? rows : (await listPublicPros({ type: l.to_type, pageSize: 3 })).rows });
  }
  return out;
}
