import "server-only";
import { one, query } from "@/lib/db";
import type { Session } from "@/lib/session";
import type { AgendaItem, FaqItem, Speaker, WebinarCardData, WebinarFull } from "./types";

// Reads for Webinars. Times are UTC strings (see migration 073). Public reads only ever return status = 'published'.
const SEATS = "(SELECT COALESCE(SUM(1 + r.guests), 0) FROM webinar_registrations r WHERE r.webinar_id = w.id AND r.status = 'registered')";
const CARD = `w.id, w.slug, w.title, w.subtitle, w.summary, w.kind, w.topic, w.language, w.mode, w.country_code, w.country, w.state, w.city, w.venue, w.timezone,
  w.starts_at, w.ends_at, w.price, w.capacity, ${SEATS} AS seats_taken, w.cover, w.host_name, w.host_title, w.host_photo, w.host_type,
  w.is_featured, w.is_promoted, w.promo_weight, (w.replay_url IS NOT NULL AND w.replay_url <> '') AS has_replay`;
const NOT_ENDED = "w.ends_at >= UTC_TIMESTAMP()";

function parseJson<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== "string" || !raw) return fallback;
  try {
    const v = JSON.parse(raw);
    return (Array.isArray(fallback) ? (Array.isArray(v) ? v : fallback) : v) as T;
  } catch {
    return fallback;
  }
}

type FullRow = Omit<WebinarFull, "speakers" | "agenda" | "outcomes" | "faq"> & { speakers: string | null; agenda: string | null; outcomes: string | null; faq: string | null };
const hydrate = (r: FullRow): WebinarFull => ({
  ...r,
  speakers: parseJson<Speaker[]>(r.speakers, []),
  agenda: parseJson<AgendaItem[]>(r.agenda, []),
  outcomes: parseJson<string[]>(r.outcomes, []),
  faq: parseJson<FaqItem[]>(r.faq, []),
});

const FULL = `${CARD}, w.description, w.address, w.map_url, w.join_url, w.waitlist_enabled, w.speakers, w.agenda, w.outcomes, w.faq, w.audience, w.certificate,
  w.replay_url, w.slides_url, w.transcript, w.status, w.review_note, w.proposed_by_role, w.proposed_by_id, w.host_ref_id,
  (SELECT ROUND(AVG(r.rating), 1) FROM webinar_registrations r WHERE r.webinar_id = w.id AND r.rating IS NOT NULL) AS rating_avg,
  (SELECT COUNT(*) FROM webinar_registrations r WHERE r.webinar_id = w.id AND r.rating IS NOT NULL) AS rating_count`;

/** Every upcoming (or running) published event, soonest first. The explorer filters these in the browser. */
export async function listUpcoming(limit = 300): Promise<WebinarCardData[]> {
  return query<WebinarCardData>(`SELECT ${CARD} FROM webinars w WHERE w.status = 'published' AND ${NOT_ENDED} ORDER BY w.starts_at LIMIT ?`, [limit]);
}

/** Finished events (replays first). */
export async function listPast(limit = 12): Promise<WebinarCardData[]> {
  return query<WebinarCardData>(
    `SELECT ${CARD} FROM webinars w WHERE w.status = 'published' AND w.ends_at < UTC_TIMESTAMP() ORDER BY (w.replay_url IS NOT NULL) DESC, w.starts_at DESC LIMIT ?`,
    [limit],
  );
}

/**
 * Compact list for other pages (WebinarStrip). Promoted events lead, ordered by `promo_weight`, then by date.
 * Hook for the visibility fork: it only has to set webinars.is_promoted / promo_weight.
 */
export async function stripWebinars(opts: { limit?: number; topic?: string; country?: string } = {}): Promise<WebinarCardData[]> {
  const where = ["w.status = 'published'", NOT_ENDED];
  const params: unknown[] = [];
  if (opts.topic) (where.push("w.topic = ?"), params.push(opts.topic));
  if (opts.country) (where.push("w.country_code = ?"), params.push(opts.country));
  params.push(Math.min(Math.max(opts.limit ?? 6, 1), 24));
  return query<WebinarCardData>(
    `SELECT ${CARD} FROM webinars w WHERE ${where.join(" AND ")} ORDER BY w.is_promoted DESC, w.promo_weight DESC, w.starts_at LIMIT ?`,
    params,
  );
}

export async function getWebinar(slug: string): Promise<WebinarFull | null> {
  const r = await one<FullRow>(`SELECT ${FULL} FROM webinars w WHERE w.slug = ? AND w.status IN ('published','cancelled')`, [slug]);
  return r ? hydrate(r) : null;
}

/** Same row for staff and for the proposer (any status). */
export async function getWebinarById(id: number): Promise<WebinarFull | null> {
  const r = await one<FullRow>(`SELECT ${FULL} FROM webinars w WHERE w.id = ?`, [id]);
  return r ? hydrate(r) : null;
}

export async function relatedWebinars(w: { id: number; topic: string }, limit = 3): Promise<WebinarCardData[]> {
  return query<WebinarCardData>(
    `SELECT ${CARD} FROM webinars w WHERE w.status = 'published' AND ${NOT_ENDED} AND w.id <> ? ORDER BY (w.topic = ?) DESC, w.starts_at LIMIT ?`,
    [w.id, w.topic, limit],
  );
}

/** Where the signed-in member is, if we know (entrepreneur / retailer / network profile). */
export async function memberLocation(s: Session | null): Promise<{ state: string; city: string } | null> {
  if (!s) return null;
  let r: { state: string | null; city: string | null } | null = null;
  if (s.role === "entrepreneur") r = await one("SELECT business_state AS state, business_city AS city FROM eb_vendor_list WHERE id = ?", [s.uid]);
  else if (s.role === "retailer") r = await one("SELECT company_state AS state, company_city AS city FROM b_vendor_list WHERE id = ?", [s.uid]);
  else if (s.role === "network") r = await one("SELECT state, city FROM m_vendor_list WHERE id = ?", [s.uid]);
  else if (s.role === "franchise") r = await one("SELECT outlet_state AS state, outlet_city AS city FROM f_distributor_list WHERE id = ?", [s.uid]);
  return r?.state || r?.city ? { state: r.state ?? "", city: r.city ?? "" } : null;
}

export type Registration = {
  id: number;
  webinar_id: number;
  name: string;
  email: string;
  phone: string | null;
  guests: number;
  status: "registered" | "waitlist" | "cancelled";
  amount: number;
  pay_status: "free" | "pending" | "paid";
  token: string;
  attended: number;
  attend_via: string | null;
  rating: number | null;
  feedback: string | null;
  certificate_no: string | null;
  created_at: string;
};
const REG = "id, webinar_id, name, email, phone, guests, status, amount, pay_status, token, attended, attend_via, rating, feedback, certificate_no, created_at";

/** The visitor's own registration: by private token (ticket link) or by who is signed in. Cancelled ones are ignored. */
export async function findRegistration(webinarId: number, s: Session | null, token?: string): Promise<Registration | null> {
  if (token && /^[a-f0-9]{32}$/.test(token)) {
    const r = await one<Registration>(`SELECT ${REG} FROM webinar_registrations WHERE webinar_id = ? AND token = ? AND status <> 'cancelled'`, [webinarId, token]);
    if (r) return r;
  }
  if (s && s.role !== "admin") {
    return one<Registration>(
      `SELECT ${REG} FROM webinar_registrations WHERE webinar_id = ? AND status <> 'cancelled' AND ((user_role = ? AND user_id = ?) OR email = ?) ORDER BY id DESC LIMIT 1`,
      [webinarId, s.role, s.uid, s.email.toLowerCase()],
    );
  }
  return null;
}

/** My registrations (signed-in member), upcoming first. */
export async function myRegistrations(s: Session): Promise<(Registration & { w: WebinarCardData })[]> {
  const rows = await query<Registration & { webinar_id: number }>(
    `SELECT ${REG} FROM webinar_registrations WHERE status <> 'cancelled' AND ((user_role = ? AND user_id = ?) OR email = ?) ORDER BY id DESC LIMIT 100`,
    [s.role, s.uid, s.email.toLowerCase()],
  );
  if (!rows.length) return [];
  const ws = await query<WebinarCardData>(`SELECT ${CARD} FROM webinars w WHERE w.id IN (?)`, [rows.map((r) => r.webinar_id)]);
  const byId = new Map(ws.map((w) => [w.id, w]));
  return rows
    .map((r) => ({ ...r, w: byId.get(r.webinar_id)! }))
    .filter((r) => r.w)
    .sort((a, b) => b.w.starts_at.localeCompare(a.w.starts_at));
}

export async function myProposals(s: Session): Promise<{ id: number; slug: string; title: string; status: string; starts_at: string; review_note: string | null }[]> {
  return query(
    "SELECT id, slug, title, status, starts_at, review_note FROM webinars WHERE proposed_by_role = ? AND proposed_by_id = ? ORDER BY id DESC LIMIT 30",
    [s.role, s.uid],
  );
}

/** What a member can host as: expert if they own an approved consultancy listing, entrepreneur if they run a business. */
export async function hostProfile(s: Session): Promise<{ type: "expert" | "entrepreneur" | "partner"; refId: number | null; name: string; title: string | null; photo: string | null }> {
  const c = await one<{ id: number; name: string; title: string | null; photo: string | null }>(
    "SELECT id, name, title, photo FROM consultants WHERE owner_role = ? AND owner_id = ? AND listing_status = 'approved' AND is_active = 1 LIMIT 1",
    [s.role, s.uid],
  );
  if (c) return { type: "expert", refId: c.id, name: c.name, title: c.title, photo: c.photo };
  if (s.role === "entrepreneur") {
    const e = await one<{ business_name: string | null; profile_image: string | null }>("SELECT business_name, profile_image FROM eb_vendor_list WHERE id = ?", [s.uid]);
    return { type: "entrepreneur", refId: s.uid, name: s.name, title: e?.business_name ? `Founder, ${e.business_name}` : "Entrepreneur", photo: e?.profile_image ?? null };
  }
  return { type: "partner", refId: null, name: s.name, title: null, photo: null };
}

/* ── Admin ─────────────────────────────────────────────────────────────────────────────── */
export type AdminRow = WebinarCardData & { status: string; registered: number; waitlisted: number; attended_count: number; proposed_by_role: string | null; proposed_by_id: number | null };
export async function adminList(filter: "upcoming" | "pending" | "past" | "all", q?: string): Promise<AdminRow[]> {
  const where: string[] = [];
  const params: unknown[] = [];
  if (filter === "upcoming") where.push("w.status = 'published'", NOT_ENDED);
  else if (filter === "pending") where.push("w.status = 'pending'");
  else if (filter === "past") where.push("w.ends_at < UTC_TIMESTAMP()");
  if (q) (where.push("(w.title LIKE ? OR w.city LIKE ? OR w.state LIKE ? OR w.host_name LIKE ?)"), params.push(...Array(4).fill(`%${q}%`)));
  return query<AdminRow>(
    `SELECT ${CARD}, w.status, w.proposed_by_role, w.proposed_by_id,
      (SELECT COUNT(*) FROM webinar_registrations r WHERE r.webinar_id = w.id AND r.status = 'registered') AS registered,
      (SELECT COUNT(*) FROM webinar_registrations r WHERE r.webinar_id = w.id AND r.status = 'waitlist') AS waitlisted,
      (SELECT COUNT(*) FROM webinar_registrations r WHERE r.webinar_id = w.id AND r.attended = 1) AS attended_count
     FROM webinars w ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
     ORDER BY ${filter === "past" || filter === "all" ? "w.starts_at DESC" : "w.starts_at"} LIMIT 200`,
    params,
  );
}

export async function adminCounts(): Promise<{ upcoming: number; pending: number; past: number; all: number; registrations: number }> {
  const r = await one<{ upcoming: number; pending: number; past: number; all: number; registrations: number }>(
    `SELECT SUM(status='published' AND ends_at >= UTC_TIMESTAMP()) AS upcoming, SUM(status='pending') AS pending, SUM(ends_at < UTC_TIMESTAMP()) AS past, COUNT(*) AS \`all\`,
            (SELECT COUNT(*) FROM webinar_registrations WHERE status = 'registered') AS registrations FROM webinars`,
  );
  return { upcoming: Number(r?.upcoming ?? 0), pending: Number(r?.pending ?? 0), past: Number(r?.past ?? 0), all: Number(r?.all ?? 0), registrations: Number(r?.registrations ?? 0) };
}

export type AdminReg = Registration & { user_role: string | null; user_id: number | null; paid_at: string | null; attended_at: string | null };
export async function adminRegistrations(webinarId: number): Promise<AdminReg[]> {
  return query<AdminReg>(
    `SELECT ${REG}, user_role, user_id, paid_at, attended_at FROM webinar_registrations WHERE webinar_id = ? ORDER BY FIELD(status,'registered','waitlist','cancelled'), id`,
    [webinarId],
  );
}
