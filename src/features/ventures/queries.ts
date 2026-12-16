import "server-only";
import { cookies } from "next/headers";
import { one, query } from "@/lib/db";
import { getSession } from "@/lib/session";
import { parseJson, type AutoQuestion } from "./lib";

export const VISITOR_COOKIE = "sky_vid";

export type Category = { id: number; slug: string; name: string; blurb: string | null; motif: string; sort_order: number; is_active: number };
export type VentureCardRow = { id: number; slug: string; name: string; tagline: string | null; status: string; motif: string | null; hero_image: string | null; category_id: number | null; category_name: string | null; category_slug: string | null; replaces_label: string | null; replaces_sector: string | null; is_featured: number };
export type Stage = { id: number; step_no: number; title: string; body: string | null; role: string | null; tool: string | null; automation: string; duration: string | null };
export type Infra = { id: number; kind: string; name: string; detail: string | null; qty: string | null };
export type PlanPublic = { id: number; name: string; best_for: string | null; summary: string | null; includes: string[] };
export type PlanPriced = PlanPublic & { price_min: number | null; price_max: number | null };
export type MediaRow = { id: number; kind: string; src: string; poster: string | null; caption: string | null };
export type VentureFull = VentureCardRow & {
  story: string | null; problem: string | null; solution: string | null; replaces_slug: string | null; hero_video: string | null; hero_poster: string | null; timeline_text: string | null;
  capabilities: { label: string; band: string }[]; roi: { title: string; body: string }[]; faqs: { q: string; a: string }[]; compliance: string[]; team: { role: string; skills: string }[];
  tags: string | null; is_published: number; sort_order: number; view_count: number; seo_title: string | null; seo_description: string | null; updated_at: string;
  stages: Stage[]; infra: Infra[]; plans: PlanPublic[]; media: MediaRow[];
};

const CARD = `v.id, v.slug, v.name, v.tagline, v.status, v.motif, v.hero_image, v.category_id, c.name AS category_name, c.slug AS category_slug, v.replaces_label, v.replaces_sector, v.is_featured`;
const CARD_FROM = `FROM sky_ventures v LEFT JOIN sky_venture_categories c ON c.id = v.category_id`;

/** The anonymous visitor id (cookie). Reading never sets it; the actions that save something do. */
export async function visitorKey(): Promise<string | null> {
  const v = (await cookies()).get(VISITOR_COOKIE)?.value;
  return v && /^[a-f0-9]{32}$/.test(v) ? v : null;
}
export async function visitorOwner(): Promise<{ role: string; id: number } | null> {
  const s = await getSession();
  return s && s.role !== "admin" ? { role: s.role, id: s.uid } : null;
}

export const listCategories = () => query<Category>("SELECT id, slug, name, blurb, motif, sort_order, is_active FROM sky_venture_categories WHERE is_active = 1 ORDER BY sort_order, id");

export async function listPublished(f: { cat?: string; q?: string; slugs?: string[] } = {}): Promise<VentureCardRow[]> {
  const where = ["v.is_published = 1"];
  const p: unknown[] = [];
  if (f.cat) { where.push("c.slug = ?"); p.push(f.cat); }
  if (f.q) { where.push("(v.name LIKE ? OR v.tagline LIKE ? OR v.tags LIKE ? OR v.replaces_label LIKE ?)"); p.push(...Array(4).fill(`%${f.q}%`)); }
  if (f.slugs) { if (!f.slugs.length) return []; where.push("v.slug IN (?)"); p.push(f.slugs); }
  return query<VentureCardRow>(`SELECT ${CARD} ${CARD_FROM} WHERE ${where.join(" AND ")} ORDER BY v.is_featured DESC, v.sort_order, v.id`, p);
}

async function children(id: number) {
  const [stages, infra, plans, media] = await Promise.all([
    query<Stage>("SELECT id, step_no, title, body, role, tool, automation, duration FROM sky_venture_stages WHERE venture_id = ? ORDER BY step_no, id", [id]),
    query<Infra>("SELECT id, kind, name, detail, qty FROM sky_venture_infra WHERE venture_id = ? ORDER BY sort_order, id", [id]),
    // NOTE: price_min / price_max are deliberately NOT selected here. Prices come only from getPlanPrices() after approval.
    query<{ id: number; name: string; best_for: string | null; summary: string | null; includes: string | null }>("SELECT id, name, best_for, summary, includes FROM sky_venture_plans WHERE venture_id = ? ORDER BY sort_order, id", [id]),
    query<MediaRow>("SELECT id, kind, src, poster, caption FROM sky_venture_media WHERE venture_id = ? ORDER BY sort_order, id", [id]),
  ]);
  return { stages, infra, plans: plans.map((p) => ({ ...p, includes: String(p.includes ?? "").split("\n").map((x) => x.trim()).filter(Boolean) })), media };
}

type Raw = Omit<VentureFull, "capabilities" | "roi" | "faqs" | "compliance" | "team" | "stages" | "infra" | "plans" | "media"> & { capabilities: string | null; roi: string | null; faqs: string | null; compliance: string | null; team: string | null };
const shape = (r: Raw, kids: Awaited<ReturnType<typeof children>>): VentureFull => ({
  ...r, capabilities: parseJson(r.capabilities, []), roi: parseJson(r.roi, []), faqs: parseJson(r.faqs, []), compliance: parseJson(r.compliance, []), team: parseJson(r.team, []), ...kids,
});

export async function getVenture(slug: string, opts: { includeDraft?: boolean } = {}): Promise<VentureFull | null> {
  const r = await one<Raw>(`SELECT ${CARD}, v.story, v.problem, v.solution, v.replaces_slug, v.hero_video, v.hero_poster, v.timeline_text, v.capabilities, v.roi, v.faqs, v.compliance, v.team, v.tags, v.is_published, v.sort_order, v.view_count, v.seo_title, v.seo_description, v.updated_at ${CARD_FROM} WHERE v.slug = ? ${opts.includeDraft ? "" : "AND v.is_published = 1"}`, [slug]);
  return r ? shape(r, await children(r.id)) : null;
}
export async function getVentureById(id: number): Promise<VentureFull | null> {
  const r = await one<Raw>(`SELECT ${CARD}, v.story, v.problem, v.solution, v.replaces_slug, v.hero_video, v.hero_poster, v.timeline_text, v.capabilities, v.roi, v.faqs, v.compliance, v.team, v.tags, v.is_published, v.sort_order, v.view_count, v.seo_title, v.seo_description, v.updated_at ${CARD_FROM} WHERE v.id = ?`, [id]);
  return r ? shape(r, await children(id)) : null;
}

export async function related(v: { id: number; category_id: number | null; replaces_sector: string | null }, limit = 3): Promise<VentureCardRow[]> {
  return query<VentureCardRow>(`SELECT ${CARD} ${CARD_FROM} WHERE v.is_published = 1 AND v.id <> ? AND (v.category_id <=> ? OR v.replaces_sector <=> ?) ORDER BY (v.category_id <=> ?) DESC, v.sort_order LIMIT ?`, [v.id, v.category_id, v.replaces_sector, v.category_id, limit]);
}

/* ── picks ── */
export async function myPickSlugs(): Promise<string[]> {
  const [key, owner] = await Promise.all([visitorKey(), visitorOwner()]);
  if (!key && !owner) return [];
  const rows = await query<{ slug: string }>(
    `SELECT DISTINCT v.slug FROM sky_venture_picks p JOIN sky_ventures v ON v.id = p.venture_id WHERE v.is_published = 1 AND (${key ? "p.visitor_key = ?" : "0"}${owner ? " OR (p.owner_role = ? AND p.owner_id = ?)" : ""}) ORDER BY p.created_at`,
    [...(key ? [key] : []), ...(owner ? [owner.role, owner.id] : [])],
  );
  return rows.map((r) => r.slug);
}

/* ── price access: approved request containing this venture, for this visitor or this member ── */
export async function approvedVentureIds(): Promise<Set<number>> {
  const [key, owner] = await Promise.all([visitorKey(), visitorOwner()]);
  if (!key && !owner) return new Set();
  const rows = await query<{ venture_id: number }>(
    `SELECT i.venture_id FROM sky_venture_request_items i JOIN sky_venture_requests r ON r.id = i.request_id WHERE r.status = 'approved' AND (${key ? "r.visitor_key = ?" : "0"}${owner ? " OR (r.owner_role = ? AND r.owner_id = ?)" : ""})`,
    [...(key ? [key] : []), ...(owner ? [owner.role, owner.id] : [])],
  );
  return new Set(rows.map((r) => r.venture_id));
}
export async function getPlanPrices(ventureId: number): Promise<PlanPriced[]> {
  const rows = await query<{ id: number; name: string; best_for: string | null; summary: string | null; includes: string | null; price_min: number | null; price_max: number | null }>("SELECT id, name, best_for, summary, includes, price_min, price_max FROM sky_venture_plans WHERE venture_id = ? ORDER BY sort_order, id", [ventureId]);
  return rows.map((p) => ({ ...p, includes: String(p.includes ?? "").split("\n").map((x) => x.trim()).filter(Boolean) }));
}
/** The visitor's open or decided requests that mention a venture (to say "your request is pending"). */
export async function myRequestFor(ventureId: number): Promise<{ code: string; status: string; access_token: string } | null> {
  const [key, owner] = await Promise.all([visitorKey(), visitorOwner()]);
  if (!key && !owner) return null;
  return one(
    `SELECT r.code, r.status, r.access_token FROM sky_venture_requests r JOIN sky_venture_request_items i ON i.request_id = r.id WHERE i.venture_id = ? AND (${key ? "r.visitor_key = ?" : "0"}${owner ? " OR (r.owner_role = ? AND r.owner_id = ?)" : ""}) ORDER BY r.id DESC LIMIT 1`,
    [ventureId, ...(key ? [key] : []), ...(owner ? [owner.role, owner.id] : [])],
  );
}

export type RequestView = { id: number; code: string; status: string; name: string; created_at: string; decided_at: string | null; decline_reason: string | null; ventures: { id: number; slug: string; name: string }[] };
export async function getRequestByToken(token: string): Promise<RequestView | null> {
  if (!/^[a-f0-9]{40}$/.test(token)) return null;
  const r = await one<Omit<RequestView, "ventures">>("SELECT id, code, status, name, created_at, decided_at, decline_reason FROM sky_venture_requests WHERE access_token = ?", [token]);
  if (!r) return null;
  const ventures = await query<{ id: number; slug: string; name: string }>("SELECT v.id, v.slug, v.name FROM sky_venture_request_items i JOIN sky_ventures v ON v.id = i.venture_id WHERE i.request_id = ? ORDER BY v.sort_order", [r.id]);
  return { ...r, ventures };
}

/* ── automation intake ── */
export async function automationQuestions(sector: string): Promise<AutoQuestion[]> {
  return query<AutoQuestion>("SELECT id, sector, grp, q_key, label, help, type, options, show_if, sort_order FROM sky_automation_questions WHERE is_active = 1 AND (sector = '' OR sector = ?) ORDER BY sort_order, id", [sector]);
}
export const listSectors = () => query<{ slug: string; name: string }>("SELECT slug, name FROM sky_business_sectors ORDER BY name");
export const listBusinessTypes = () => query<{ slug: string; name: string; sector: string }>("SELECT slug, name, sector FROM sky_business_types ORDER BY name");

export async function getBriefByToken(token: string) {
  if (!/^[a-f0-9]{40}$/.test(token)) return null;
  return one<{ id: number; code: string; business_name: string; contact_name: string; sector: string | null; score: number; tier: string; brief: string | null; status: string; created_at: string; team_label: string | null }>(
    "SELECT b.id, b.code, b.business_name, b.contact_name, b.sector, b.score, b.tier, b.brief, b.status, b.created_at, r.team_label FROM sky_automation_briefs b LEFT JOIN sky_automation_routes r ON r.id = b.route_id WHERE b.access_token = ?",
    [token],
  );
}
