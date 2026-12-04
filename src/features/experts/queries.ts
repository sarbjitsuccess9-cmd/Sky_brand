import "server-only";
import { one, query } from "@/lib/db";
import { parseFeatures, toNumber } from "@/lib/format";
import { getSession, type Role, type Session } from "@/lib/session";
import { getSetting } from "@/lib/settings";
import { EXPERT_TYPE_KEYS, PLATFORM_KEYS, type Booking, type Expert, type ExpertPlatform, type ExpertType, type FreeSessionStatus, type Platform } from "./types";

type ExpertRow = Omit<Expert, "provides" | "free_first_session" | "rating"> & { provides: string | null; free_first_session: number; rating: number | string };

const COLS = "c.id, c.slug, c.name, c.photo, c.title, c.type, c.bio, c.provides, c.languages, c.city, c.years_experience, c.rating, c.sessions_done, c.free_first_session";

const toExpert = (r: ExpertRow): Expert => ({
  ...r,
  provides: parseFeatures(r.provides),
  rating: toNumber(r.rating),
  free_first_session: Number(r.free_first_session) === 1,
});

export const isExpertType = (v: unknown): v is ExpertType => EXPERT_TYPE_KEYS.includes(v as ExpertType);
export const isPlatform = (v: unknown): v is Platform => PLATFORM_KEYS.includes(v as Platform);

/**
 * Public directory. `platform` / `online` filter on where experts meet people, so the page only passes them
 * for signed-in visitors (platform details are members-only).
 */
export async function listExperts(f: { type?: ExpertType; platform?: Platform; online?: boolean; freeOnly?: boolean; q?: string; limit?: number } = {}): Promise<Expert[]> {
  const where = ["c.is_active = 1"];
  const params: unknown[] = [];
  if (f.type) {
    where.push("c.type = ?");
    params.push(f.type);
  }
  if (f.platform) {
    where.push("EXISTS (SELECT 1 FROM consultant_platforms p WHERE p.consultant_id = c.id AND p.is_active = 1 AND p.platform = ?)");
    params.push(f.platform);
  }
  if (f.online) where.push("EXISTS (SELECT 1 FROM consultant_platforms p WHERE p.consultant_id = c.id AND p.is_active = 1 AND p.platform IN ('zoom','call','chat'))");
  if (f.freeOnly) where.push("c.free_first_session = 1");
  if (f.q) {
    where.push("(c.name LIKE ? OR c.title LIKE ? OR c.provides LIKE ? OR c.city LIKE ?)");
    const like = `%${f.q.slice(0, 60)}%`;
    params.push(like, like, like, like);
  }
  params.push(Math.min(Math.max(f.limit ?? 60, 1), 100));
  const rows = await query<ExpertRow>(`SELECT ${COLS} FROM consultants c WHERE ${where.join(" AND ")} ORDER BY c.sort_order, c.id LIMIT ?`, params);
  return rows.map(toExpert);
}

export async function getExpert(slug: string): Promise<Expert | null> {
  const r = await one<ExpertRow>(`SELECT ${COLS} FROM consultants c WHERE c.slug = ? AND c.is_active = 1`, [slug.slice(0, 120)]);
  return r ? toExpert(r) : null;
}

export async function countExpertsByType(): Promise<Record<string, number>> {
  const rows = await query<{ type: string; n: number }>("SELECT type, COUNT(*) AS n FROM consultants WHERE is_active = 1 GROUP BY type");
  return Object.fromEntries(rows.map((r) => [r.type, Number(r.n)]));
}

/**
 * Platforms + hourly prices, keyed by consultant id. Members only: returns an empty map when nobody is signed in,
 * so prices never reach a logged-out browser even if a page forgets to check.
 */
export async function platformsForSignedIn(ids: number[]): Promise<Map<number, ExpertPlatform[]>> {
  const out = new Map<number, ExpertPlatform[]>();
  if (!ids.length || !(await getSession())) return out;
  const rows = await query<ExpertPlatform & { consultant_id: number }>(
    `SELECT consultant_id, platform, price_per_hour, details FROM consultant_platforms
     WHERE is_active = 1 AND consultant_id IN (${ids.map(() => "?").join(",")})
     ORDER BY FIELD(platform, 'zoom','in_person','call','chat')`,
    ids,
  );
  for (const r of rows) {
    const list = out.get(r.consultant_id) ?? [];
    list.push({ platform: r.platform, price_per_hour: toNumber(r.price_per_hour), details: r.details });
    out.set(r.consultant_id, list);
  }
  return out;
}

/* ── Free first session ─────────────────────────────────────────────────────────────── */

// Where each kind of account keeps its sign-up date (constants — never user input).
const REGISTERED_AT: Partial<Record<Role, { table: string; col: string }>> = {
  entrepreneur: { table: "eb_vendor_list", col: "registration_date" },
  customer: { table: "client_list", col: "date_created" },
  vendor: { table: "vendor_list", col: "date_created" },
  retailer: { table: "b_vendor_list", col: "registration_date" },
  network: { table: "m_vendor_list", col: "registration_date" },
  franchise: { table: "f_distributor_list", col: "registration_date" },
};

export const freeKey = (s: Pick<Session, "role" | "uid">) => `${s.role}:${s.uid}`;

export async function freeWindowDays(): Promise<number> {
  const n = Math.round(Number(await getSetting("free_consult_days", "15")));
  return Number.isFinite(n) && n >= 0 ? Math.min(n, 365) : 15;
}

type Exec = Parameters<typeof query>[2];

/** Is this person's first expert session free? (signed up ≤ free_consult_days ago and no free session held yet) */
export async function freeSessionStatus(s: Session, conn?: Exec): Promise<FreeSessionStatus> {
  const windowDays = await freeWindowDays();
  const src = REGISTERED_AT[s.role];
  if (!src || windowDays === 0) return { eligible: false, daysLeft: 0, windowDays, reason: "staff" };
  const [reg, used] = await Promise.all([
    one<{ days: number | null }>(`SELECT DATEDIFF(CURDATE(), DATE(\`${src.col}\`)) AS days FROM \`${src.table}\` WHERE id = ?`, [s.uid], conn),
    one("SELECT id FROM consultant_bookings WHERE free_key = ?", [freeKey(s)], conn),
  ]);
  if (used) return { eligible: false, daysLeft: 0, windowDays, reason: "used" };
  const days = reg?.days == null ? null : Number(reg.days);
  if (days == null || days > windowDays) return { eligible: false, daysLeft: 0, windowDays, reason: "expired" };
  return { eligible: true, daysLeft: Math.max(0, windowDays - Math.max(0, days)), windowDays };
}

/* ── Bookings ────────────────────────────────────────────────────────────────────────── */

const BOOKING_COLS = `b.id, b.consultant_id, c.slug, c.name, c.photo, c.title, b.platform, b.scheduled_at, b.duration_min, b.topic, b.notes,
  b.price_quoted, b.is_free, b.status, b.staff_note, b.created_at, b.paid_at`;

export async function myBookings(s: Session): Promise<Booking[]> {
  const rows = await query<Booking>(
    `SELECT ${BOOKING_COLS} FROM consultant_bookings b JOIN consultants c ON c.id = b.consultant_id
     WHERE b.user_role = ? AND b.user_id = ?
     ORDER BY b.status IN ('requested','confirmed') DESC,
       CASE WHEN b.status IN ('requested','confirmed') THEN b.scheduled_at END ASC, b.scheduled_at DESC LIMIT 100`,
    [s.role, s.uid],
  );
  return rows.map((r) => ({ ...r, price_quoted: toNumber(r.price_quoted) }));
}

/* ── Admin ───────────────────────────────────────────────────────────────────────────── */

export type AdminBooking = Booking & { user_role: string; user_id: number; user_name: string | null; user_email: string | null; contact_phone: string | null };

export async function adminListBookings(status?: string): Promise<AdminBooking[]> {
  const rows = await query<AdminBooking>(
    `SELECT ${BOOKING_COLS}, b.user_role, b.user_id, b.user_name, b.user_email, b.contact_phone
     FROM consultant_bookings b JOIN consultants c ON c.id = b.consultant_id
     ${status ? "WHERE b.status = ?" : ""}
     ORDER BY b.status = 'requested' DESC, b.scheduled_at ASC LIMIT 300`,
    status ? [status] : [],
  );
  return rows.map((r) => ({ ...r, price_quoted: toNumber(r.price_quoted) }));
}

export async function adminBookingCounts(): Promise<Record<string, number>> {
  const rows = await query<{ status: string; n: number }>("SELECT status, COUNT(*) AS n FROM consultant_bookings GROUP BY status");
  return Object.fromEntries(rows.map((r) => [r.status, Number(r.n)]));
}

export type AdminExpert = Expert & { is_active: boolean; platforms: (ExpertPlatform & { is_active: boolean })[]; open_bookings: number };

export async function adminListExperts(): Promise<AdminExpert[]> {
  const [rows, plats, open] = await Promise.all([
    query<ExpertRow & { is_active: number }>(`SELECT ${COLS}, c.is_active FROM consultants c ORDER BY c.sort_order, c.id`),
    query<ExpertPlatform & { consultant_id: number; is_active: number }>("SELECT consultant_id, platform, price_per_hour, details, is_active FROM consultant_platforms"),
    query<{ consultant_id: number; n: number }>("SELECT consultant_id, COUNT(*) AS n FROM consultant_bookings WHERE status IN ('requested','confirmed') GROUP BY consultant_id"),
  ]);
  const openBy = new Map(open.map((o) => [o.consultant_id, Number(o.n)]));
  return rows.map((r) => ({
    ...toExpert(r),
    is_active: Number(r.is_active) === 1,
    open_bookings: openBy.get(r.id) ?? 0,
    platforms: plats
      .filter((p) => p.consultant_id === r.id)
      .map((p) => ({ platform: p.platform, price_per_hour: toNumber(p.price_per_hour), details: p.details, is_active: Number(p.is_active) === 1 })),
  }));
}
