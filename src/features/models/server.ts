import "server-only";
import type mysql from "mysql2/promise";
import { exec, one, query } from "@/lib/db";
import { addDays, dow, hhmm, isDate, istNow, istToday, minutes, money, nightPrice, nightsBetween } from "./calc";
import { HOLDING, MODELS, isModel, type ModelKey, type OfferData, type OfferKind } from "./models";
import type { Booking, BookingWith, Offer, Slot } from "./types";

const HOLD = HOLDING.map((s) => `'${s}'`).join(",");
const json = <T>(s: string | null | undefined, fallback: T): T => { try { return s ? (JSON.parse(s) as T) : fallback; } catch { return fallback; } };

/* ── which models a business runs ─────────────────────────────────────────────────────────── */
export async function getModels(uid: number): Promise<{ primary: ModelKey; models: ModelKey[] }> {
  const r = await one<{ primary_model: string; models: string }>("SELECT primary_model, models FROM sky_biz_models WHERE eb_vendor_id = ?", [uid]).catch(() => null);
  if (!r) return { primary: "shop", models: ["shop"] };
  const models = r.models.split(",").filter(isModel);
  const primary = isModel(r.primary_model) ? r.primary_model : "shop";
  return { primary, models: models.length ? models : [primary] };
}
export async function saveModels(uid: number, models: ModelKey[], primary: ModelKey) {
  const list = [...new Set([primary, ...models])].filter((m) => MODELS.some((x) => x.key === m));
  await exec(
    `INSERT INTO sky_biz_models (eb_vendor_id, primary_model, models) VALUES (?,?,?)
     ON DUPLICATE KEY UPDATE primary_model = VALUES(primary_model), models = VALUES(models)`, [uid, primary, list.join(",")]);
}

/* ── offers and slots ─────────────────────────────────────────────────────────────────────── */
const OFFER_COLS = "id, eb_vendor_id, kind, slug, title, summary, description, from_place, to_place, city, image, price_from, unit, capacity, duration_min, data, status, sort";
type OfferRow = Omit<Offer, "data"> & { data: string | null };
const toOffer = (r: OfferRow): Offer => ({ ...r, data: json<OfferData>(r.data, {}) });

export async function listOffers(uid: number, opts: { kind?: OfferKind; live?: boolean } = {}): Promise<Offer[]> {
  const rows = await query<OfferRow>(
    `SELECT ${OFFER_COLS} FROM sky_offers WHERE eb_vendor_id = ?${opts.kind ? " AND kind = ?" : ""}${opts.live ? " AND status = 'live'" : ""} ORDER BY sort, id DESC LIMIT 200`,
    opts.kind ? [uid, opts.kind] : [uid]).catch(() => []);
  return rows.map(toOffer);
}
export async function getOffer(uid: number, id: number): Promise<Offer | null> {
  const r = await one<OfferRow>(`SELECT ${OFFER_COLS} FROM sky_offers WHERE id = ? AND eb_vendor_id = ?`, [id, uid]);
  return r ? toOffer(r) : null;
}
export async function getOfferBySlug(uid: number, slug: string): Promise<Offer | null> {
  const r = await one<OfferRow>(`SELECT ${OFFER_COLS} FROM sky_offers WHERE slug = ? AND eb_vendor_id = ? AND status = 'live'`, [slug, uid]).catch(() => null);
  return r ? toOffer(r) : null;
}

type SlotRow = Omit<Slot, "fares"> & { fares: string | null };
const toSlot = (r: SlotRow): Slot => ({ ...r, booked: Number(r.booked ?? 0), fares: json<Record<string, number>>(r.fares, {}) });
/** Upcoming (or all, for the owner) departures / sessions of an offer with how many seats are already held. */
export async function listSlots(offerId: number, opts: { upcoming?: boolean; limit?: number } = {}): Promise<Slot[]> {
  const rows = await query<SlotRow>(
    `SELECT s.id, s.offer_id, s.starts_at, s.ends_at, s.capacity, s.fares, s.ref, s.status, s.delay_min, s.note,
            COALESCE((SELECT SUM(b.qty) FROM sky_bookings b WHERE b.slot_id = s.id AND b.status IN (${HOLD})), 0) AS booked
       FROM sky_offer_slots s WHERE s.offer_id = ?${opts.upcoming ? " AND s.starts_at >= ?" : ""} ORDER BY s.starts_at LIMIT ?`,
    opts.upcoming ? [offerId, istNow() + ":00", opts.limit ?? 40] : [offerId, opts.limit ?? 200]).catch(() => []);
  return rows.map(toSlot);
}
export async function getSlot(offerId: number, slotId: number, conn?: mysql.PoolConnection): Promise<Slot | null> {
  const rows = await query<SlotRow>(
    `SELECT s.id, s.offer_id, s.starts_at, s.ends_at, s.capacity, s.fares, s.ref, s.status, s.delay_min, s.note,
            COALESCE((SELECT SUM(b.qty) FROM sky_bookings b WHERE b.slot_id = s.id AND b.status IN (${HOLD})), 0) AS booked
       FROM sky_offer_slots s WHERE s.id = ? AND s.offer_id = ?`, [slotId, offerId], conn);
  return rows[0] ? toSlot(rows[0]) : null;
}
/** Lowest fare shown on cards: the cheapest tier of the next open departures, else the offer's "from" price. */
export async function fromPrice(offer: Offer): Promise<number | null> {
  if (offer.price_from) return Number(offer.price_from);
  const s = await listSlots(offer.id, { upcoming: true, limit: 10 });
  const all = s.filter((x) => x.status !== "cancelled").flatMap((x) => Object.values(x.fares)).filter((n) => n > 0);
  return all.length ? Math.min(...all) : null;
}

/* ── hotels / rentals / venues: availability by date ──────────────────────────────────────── */
export type StayQuote = { ok: boolean; reason?: string; nights: number; perNight: { date: string; price: number }[]; total: number; left: number; minStay: number };
export async function stayQuote(offer: Offer, from: string, to: string, qty: number, conn?: mysql.PoolConnection): Promise<StayQuote> {
  const minStay = Math.max(1, offer.data.min_stay ?? 1);
  const bad = (reason: string): StayQuote => ({ ok: false, reason, nights: 0, perNight: [], total: 0, left: 0, minStay });
  if (!isDate(from) || !isDate(to)) return bad("Choose check-in and check-out dates.");
  if (from < istToday()) return bad("Check-in can't be in the past.");
  const nights = nightsBetween(from, to);
  if (!nights.length) return bad("Check-out must be after check-in (up to 90 nights).");
  if (nights.length < minStay) return bad(`Minimum stay is ${minStay} night${minStay > 1 ? "s" : ""}.`);
  const held = await query<{ date_from: string; date_to: string; qty: number }>(
    `SELECT date_from, date_to, qty FROM sky_bookings WHERE offer_id = ? AND status IN (${HOLD}) AND date_from < ? AND date_to > ?`, [offer.id, to, from], conn);
  let left = offer.capacity;
  for (const n of nights) {
    const used = held.filter((h) => h.date_from <= n && h.date_to > n).reduce((a, h) => a + Number(h.qty), 0);
    left = Math.min(left, offer.capacity - used);
  }
  const base = Number(offer.price_from ?? 0);
  const perNight = nights.map((date) => ({ date, price: nightPrice(date, base, offer.data.seasons) }));
  const total = money(perNight.reduce((a, n) => a + n.price, 0) * qty);
  if (left < qty) return { ok: false, reason: left <= 0 ? "Not available on those dates." : `Only ${left} left on those dates.`, nights: nights.length, perNight, total, left: Math.max(0, left), minStay };
  return { ok: true, nights: nights.length, perNight, total, left, minStay };
}

/* ── appointments: slots worked out from weekly hours ─────────────────────────────────────── */
export type DaySlot = { time: string; left: number };
export async function daySlots(offer: Offer, date: string, conn?: mysql.PoolConnection): Promise<DaySlot[]> {
  if (!isDate(date) || date < istToday()) return [];
  const hours = offer.data.hours?.[["sun", "mon", "tue", "wed", "thu", "fri", "sat"][dow(date)]!];
  if (!hours) return [];
  const dur = Math.max(5, offer.duration_min ?? 30), step = dur + Math.max(0, offer.data.gap_min ?? 0);
  const open = minutes(hours[0]), close = minutes(hours[1]);
  const earliest = offer.data.lead_hours ? minutes(istNow().slice(11)) + offer.data.lead_hours * 60 : 0;
  const isToday = date === istToday();
  const held = await query<{ t: string; n: number }>(
    `SELECT TIME_FORMAT(starts_at, '%H:%i') AS t, SUM(qty) AS n FROM sky_bookings WHERE offer_id = ? AND DATE(starts_at) = ? AND status IN (${HOLD}) GROUP BY t`, [offer.id, date], conn);
  const out: DaySlot[] = [];
  for (let m = open; m + dur <= close && out.length < 48; m += step) {
    if (isToday && m < earliest) continue;
    const used = Number(held.find((h) => h.t === hhmm(m))?.n ?? 0);
    out.push({ time: hhmm(m), left: Math.max(0, offer.capacity - used) });
  }
  return out;
}

/* ── bookings ─────────────────────────────────────────────────────────────────────────────── */
const B_COLS = `b.id, b.code, b.eb_vendor_id, b.offer_id, b.slot_id, b.kind, b.name, b.phone, b.email, b.qty, b.tier, b.date_from, b.date_to, b.starts_at, b.details,
  b.amount, b.status, b.seats, b.owner_note, b.quote_amount, b.quote_note, b.quote_until, b.checked_in_at, b.created_at,
  o.title AS offer_title, o.slug AS offer_slug, o.from_place, o.to_place, s.ref AS slot_ref, s.status AS slot_status, s.starts_at AS slot_starts`;
const FROM_B = "FROM sky_bookings b JOIN sky_offers o ON o.id = b.offer_id LEFT JOIN sky_offer_slots s ON s.id = b.slot_id";
type BRow = Omit<BookingWith, "details"> & { details: string | null };
const toBooking = (r: BRow): BookingWith => ({ ...r, details: json<Record<string, unknown>>(r.details, {}) });

export async function listBookings(uid: number, opts: { status?: string; kind?: string; offerId?: number; slotId?: number; limit?: number } = {}): Promise<BookingWith[]> {
  const w = ["b.eb_vendor_id = ?"]; const p: (string | number)[] = [uid];
  if (opts.status) { w.push("b.status = ?"); p.push(opts.status); }
  if (opts.kind) { w.push("b.kind = ?"); p.push(opts.kind); }
  if (opts.offerId) { w.push("b.offer_id = ?"); p.push(opts.offerId); }
  if (opts.slotId) { w.push("b.slot_id = ?"); p.push(opts.slotId); }
  p.push(opts.limit ?? 200);
  const rows = await query<BRow>(`SELECT ${B_COLS} ${FROM_B} WHERE ${w.join(" AND ")} ORDER BY b.id DESC LIMIT ?`, p).catch(() => []);
  return rows.map(toBooking);
}
export async function bookingCounts(uid: number): Promise<Record<string, number>> {
  const rows = await query<{ status: string; n: number }>("SELECT status, COUNT(*) AS n FROM sky_bookings WHERE eb_vendor_id = ? GROUP BY status", [uid]).catch(() => []);
  return Object.fromEntries(rows.map((r) => [r.status, Number(r.n)]));
}
/** Public lookup by code: the code is the secret. Returns the owner's brand name so the page can say who it is with. */
export async function bookingByCode(code: string): Promise<(BookingWith & { brand: string; store_slug: string | null }) | null> {
  const r = await one<BRow & { brand: string | null; store_slug: string | null }>(
    `SELECT ${B_COLS}, COALESCE(NULLIF(e.business_name, ''), e.name, 'Sky Brand seller') AS brand, w.subdomain AS store_slug
       ${FROM_B} LEFT JOIN eb_vendor_list e ON e.id = b.eb_vendor_id LEFT JOIN user_websites w ON w.user_id = b.eb_vendor_id AND w.is_published = 1
      WHERE b.code = ? LIMIT 1`, [code.toUpperCase().slice(0, 12)]).catch(() => null);
  return r ? { ...toBooking(r), brand: r.brand ?? "Sky Brand seller", store_slug: r.store_slug } : null;
}
/** Seat numbers handed out in order for a departure: "12, 13". Taken from how many are already held. */
export function seatList(held: number, qty: number): string { return Array.from({ length: qty }, (_, i) => String(held + i + 1)).join(", "); }

/** Cards for the storefront: live offers with their "from" price. */
export type OfferCard = { id: number; slug: string; kind: OfferKind; title: string; summary: string | null; image: string | null; from_place: string | null; to_place: string | null; city: string | null; price: number | null; unit: string | null; mode: string | null; tag: string | null };
export async function offerCards(uid: number): Promise<OfferCard[]> {
  const offers = await listOffers(uid, { live: true });
  const prices = await Promise.all(offers.map((o) => fromPrice(o)));
  return offers.map((o, i) => ({ id: o.id, slug: o.slug, kind: o.kind, title: o.title, summary: o.summary, image: o.image, from_place: o.from_place, to_place: o.to_place, city: o.city, price: prices[i] ?? null, unit: o.unit, mode: o.data.mode ?? null, tag: cardTag(o) }));
}

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
/** A one-line status for cards of the models whose "price" isn't a plain price. */
function cardTag(o: Offer): string | null {
  const d = o.data;
  if (o.kind === "campaign") return d.goal ? `Goal ${inr(d.goal)}${d.ends_on ? ` · ends ${d.ends_on}` : ""}` : "Support this cause";
  if (o.kind === "auction") return d.closed || (d.ends_at && d.ends_at.replace("T", " ") <= istNow()) ? "Bidding closed" : d.tender ? "Sealed tender" : o.price_from ? `Starting bid ${inr(Number(o.price_from))}` : "Open for bids";
  if (o.kind === "menu") return `${d.items?.length ?? 0} dishes${(d.serve ?? []).length ? ` · ${(d.serve ?? []).map((x) => (x === "dine" ? "dine in" : x)).join(", ")}` : ""}`;
  return null;
}
