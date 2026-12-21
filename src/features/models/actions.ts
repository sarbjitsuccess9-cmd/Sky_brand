"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exec, one, transaction, query } from "@/lib/db";
import { saveUpload, UploadError } from "@/lib/storage";
import { slugify } from "@/lib/format";
import { allowShared, clientIp } from "@/lib/rateLimit";
import { notify } from "@/features/notifications/notify";
import { engineUid, fail, ok, type ActionResult } from "@/features/engine/shared/context";
import { addDays, isDate, isTime, istNow, money, newCode } from "./calc";
import { DEFAULT_TIERS, HOLDING, KIND_MODEL, MODELS, PERIODS, ROUTE_MODES, isModel, type MenuItem, type ModelKey, type OfferData, type OfferKind, type PlanPeriod } from "./models";
import { daySlots, getModels, getOffer, getSlot, saveModels, stayQuote, seatList } from "./server";
import type { Offer } from "./types";

const txt = (fd: FormData, k: string, max = 200) => String(fd.get(k) ?? "").replace(/[<>]/g, "").trim().slice(0, max);
const num = (fd: FormData, k: string) => { const n = Number(String(fd.get(k) ?? "").replace(/[, ₹]/g, "")); return Number.isFinite(n) ? n : 0; };
const list = (s: string, sep = /[,\n]/) => s.split(sep).map((x) => x.trim()).filter(Boolean).slice(0, 30);
const refresh = () => { revalidatePath("/engine/offers"); revalidatePath("/engine/bookings"); };

/* ═══ ENGINE: how I sell ═══════════════════════════════════════════════════════════════════ */
export async function saveModelsAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const uid = await engineUid();
  const chosen = fd.getAll("models").map(String).filter(isModel);
  const primary = isModel(String(fd.get("primary"))) ? (String(fd.get("primary")) as ModelKey) : chosen[0];
  if (!primary) return fail("Pick at least one way you sell.");
  await saveModels(uid, chosen, primary);
  refresh(); revalidatePath("/engine");
  return ok("Saved. Your Engine now shows the tools for this way of selling.");
}

/* ═══ ENGINE: offers (routes, rooms, services, events, quote lines, listings) ═════════════ */
async function uniqueSlug(uid: number, base: string, exceptId = 0): Promise<string> {
  const root = slugify(base).slice(0, 100) || "offer";
  for (let i = 0; i < 20; i++) {
    const s = i ? `${root}-${i + 1}` : root;
    if (!(await one("SELECT id FROM sky_offers WHERE eb_vendor_id = ? AND slug = ? AND id <> ?", [uid, s, exceptId]))) return s;
  }
  return `${root}-${Date.now().toString(36)}`;
}

export async function saveOfferAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const uid = await engineUid();
  const id = Number(fd.get("id")) || 0;
  const kind = txt(fd, "kind", 12) as OfferKind;
  if (!Object.keys(KIND_MODEL).includes(kind)) return fail("Unknown type.");
  const existing = id ? await getOffer(uid, id) : null;
  if (id && !existing) return fail("That item isn't yours or no longer exists.");
  const title = txt(fd, "title", 160);
  if (title.length < 3) return fail("Give it a clear name (at least 3 letters).");
  const from = txt(fd, "from_place", 120), to = txt(fd, "to_place", 120);
  if (kind === "route" && (!from || !to)) return fail("A route needs a starting point and a destination.");
  let price = num(fd, "price_from");
  const capacity = Math.max(1, Math.min(100000, Math.floor(num(fd, "capacity")) || 1));
  const data: OfferData = { ...(existing?.data ?? {}) };
  const extra = txt(fd, "policies", 800); data.policies = extra || undefined;
  data.auto_confirm = fd.get("auto_confirm") ? true : undefined;
  if (kind === "route") {
    const mode = txt(fd, "mode", 12);
    data.mode = (ROUTE_MODES as readonly string[]).includes(mode) ? mode : "bus";
    data.carrier = txt(fd, "carrier", 80) || undefined;
    const tiers = list(txt(fd, "tiers", 300));
    data.tiers = tiers.length ? tiers.slice(0, 8) : DEFAULT_TIERS[data.mode] ?? ["Standard"];
  }
  if (kind === "event") { const tiers = list(txt(fd, "tiers", 300)); data.tiers = tiers.length ? tiers.slice(0, 8) : ["General"]; }
  if (kind === "room") {
    data.amenities = list(txt(fd, "amenities", 400));
    data.min_stay = Math.max(1, Math.min(30, Math.floor(num(fd, "min_stay")) || 1));
    data.max_guests = Math.max(1, Math.min(50, Math.floor(num(fd, "max_guests")) || 2));
    data.checkin = isTime(txt(fd, "checkin", 5)) ? txt(fd, "checkin", 5) : "14:00";
    data.checkout = isTime(txt(fd, "checkout", 5)) ? txt(fd, "checkout", 5) : "11:00";
    data.deposit_pct = Math.max(0, Math.min(100, Math.floor(num(fd, "deposit_pct")) || 0)) || undefined;
    // Seasonal prices: one per line, "2026-12-20 to 2027-01-05 = 9000"
    const seasons: NonNullable<OfferData["seasons"]> = [];
    for (const line of txt(fd, "seasons", 900).split("\n")) {
      const m = /^\s*(\d{4}-\d{2}-\d{2})\s*(?:to|-|–|→)\s*(\d{4}-\d{2}-\d{2})\s*[=:]\s*([\d.,]+)\s*$/i.exec(line);
      if (m && isDate(m[1]) && isDate(m[2]) && m[1]! <= m[2]! && seasons.length < 12) seasons.push({ from: m[1]!, to: m[2]!, price: Number(m[3]!.replace(/,/g, "")) });
    }
    data.seasons = seasons.length ? seasons : undefined;
  }
  if (kind === "service") {
    const hours: NonNullable<OfferData["hours"]> = {};
    for (const d of ["sun", "mon", "tue", "wed", "thu", "fri", "sat"]) {
      const a = txt(fd, `open_${d}`, 5), b = txt(fd, `close_${d}`, 5);
      hours[d] = isTime(a) && isTime(b) && a < b ? [a, b] : null;
    }
    data.hours = hours;
    data.gap_min = Math.max(0, Math.min(120, Math.floor(num(fd, "gap_min")) || 0));
    data.lead_hours = Math.max(0, Math.min(168, Math.floor(num(fd, "lead_hours")) || 0));
  }
  if (kind === "menu") {
    // One dish per line: name | price | veg or nonveg | category | short description
    const items: MenuItem[] = [];
    for (const line of txt(fd, "items", 12000).split("\n")) {
      const [n, p, v, c, ...rest] = line.split("|").map((x) => x.trim());
      const pr = Number((p ?? "").replace(/[, ₹]/g, ""));
      if (n && n.length >= 2 && Number.isFinite(pr) && pr > 0 && items.length < 150) items.push({ name: n.slice(0, 80), price: money(pr), veg: /^veg/i.test(v ?? "") ? true : /^non/i.test(v ?? "") ? false : undefined, cat: c ? c.slice(0, 40) : undefined, desc: rest.join(" | ").slice(0, 160) || undefined });
    }
    if (!items.length) return fail("Add at least one dish. One per line like: Paneer tikka | 280 | veg | Starters | Smoky cottage cheese");
    data.items = items;
    const serve = fd.getAll("serve").map(String).filter((x): x is "dine" | "pickup" | "delivery" => ["dine", "pickup", "delivery"].includes(x));
    data.serve = serve.length ? serve : ["pickup"];
    data.min_order = Math.max(0, Math.floor(num(fd, "min_order"))) || undefined;
    data.prep_min = Math.max(0, Math.min(240, Math.floor(num(fd, "prep_min")))) || undefined;
    data.delivery_note = txt(fd, "delivery_note", 200) || undefined;
    price = Math.min(...items.map((i) => i.price));
  }
  if (kind === "plan") {
    const per = txt(fd, "period", 8) as PlanPeriod;
    data.period = per in PERIODS ? per : "month";
    data.benefits = list(txt(fd, "benefits", 800), /\n|;/);
    data.trial_days = Math.max(0, Math.min(90, Math.floor(num(fd, "trial_days")))) || undefined;
    data.setup_fee = num(fd, "setup_fee") > 0 ? money(num(fd, "setup_fee")) : undefined;
    if (!(price > 0)) return fail("Set the price members pay each period.");
  }
  if (kind === "auction") {
    data.tender = fd.get("tender") ? true : undefined;
    data.show_bids = fd.get("show_bids") ? true : undefined;
    data.step = Math.max(1, num(fd, "step")) || 1;
    data.reserve = num(fd, "reserve") > 0 ? money(num(fd, "reserve")) : undefined;
    const end = txt(fd, "ends_at", 16);
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(end) || !isDate(end.slice(0, 10))) return fail("Choose the date and time bidding closes.");
    if (end.replace("T", " ") <= istNow() && end !== existing?.data.ends_at) return fail("The closing time must be in the future.");
    data.ends_at = end;
    if (!existing) data.closed = undefined;
  }
  if (kind === "campaign") {
    const goal = num(fd, "goal");
    if (!(goal > 0)) return fail("Set the amount you are trying to raise.");
    data.goal = money(goal);
    const on = txt(fd, "ends_on", 10);
    data.ends_on = isDate(on) ? on : undefined;
    data.amounts = list(txt(fd, "amounts", 120)).map((x) => Number(x.replace(/[, ₹]/g, ""))).filter((n) => n > 0 && n <= 10000000).slice(0, 6);
    if (!data.amounts.length) data.amounts = [500, 1000, 2500, 5000];
    data.allow_any = fd.get("allow_any") ? true : undefined;
  }
  const durationMin = kind === "service" ? Math.max(5, Math.min(600, Math.floor(num(fd, "duration_min")) || 30)) : null;
  const unit = kind === "plan" ? PERIODS[data.period ?? "month"].per : txt(fd, "unit", 24) || MODELS.find((m) => m.kind === kind)?.unit || null;
  const slug = existing?.slug ?? (await uniqueSlug(uid, title));
  let image = txt(fd, "image", 300);
  const photo = fd.get("image_file");
  if (photo instanceof File && photo.size > 0) {
    try { image = (await saveUpload(photo, `offers/${uid}`)) ?? image; } catch (e) { return fail(e instanceof UploadError ? e.message : "The photo couldn't be uploaded."); }
  }
  if (fd.get("remove_image")) image = "";
  const vals = [kind, slug, title, txt(fd, "summary", 600) || null, txt(fd, "description", 4000) || null, from || null, to || null, txt(fd, "city", 80) || null,
    image || null, price > 0 ? money(price) : null, unit, capacity, durationMin, JSON.stringify(data), fd.get("paused") ? "paused" : "live"];
  if (id) {
    await exec("UPDATE sky_offers SET kind=?, slug=?, title=?, summary=?, description=?, from_place=?, to_place=?, city=?, image=?, price_from=?, unit=?, capacity=?, duration_min=?, data=?, status=? WHERE id = ? AND eb_vendor_id = ?", [...vals, id, uid]);
    refresh(); return ok("Saved.", id);
  }
  const cur = await getModels(uid); // the Engine should show the tools for whatever they just started selling
  if (!cur.models.includes(KIND_MODEL[kind])) await saveModels(uid, [...cur.models, KIND_MODEL[kind]], cur.primary);
  const r = await exec("INSERT INTO sky_offers (kind, slug, title, summary, description, from_place, to_place, city, image, price_from, unit, capacity, duration_min, data, status, eb_vendor_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", [...vals, uid]);
  refresh(); return ok("Added. Next, set the dates and fares so people can book.", r.insertId);
}

export async function deleteOfferAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const uid = await engineUid();
  const id = Number(fd.get("id"));
  const o = await getOffer(uid, id);
  if (!o) return fail("Not found.");
  const open = await one<{ n: number }>(`SELECT COUNT(*) AS n FROM sky_bookings WHERE offer_id = ? AND status IN ('requested','confirmed','checked_in','quoted','accepted')`, [id]);
  if (Number(open?.n) > 0) return fail(`It still has ${open?.n} open booking(s). Complete or cancel them first, or pause the item instead.`);
  await exec("DELETE FROM sky_offer_slots WHERE offer_id = ? AND eb_vendor_id = ?", [id, uid]);
  await exec("DELETE FROM sky_offers WHERE id = ? AND eb_vendor_id = ?", [id, uid]);
  refresh();
  return ok("Removed.");
}

/** Adds departures / sessions in bulk: a date range, chosen weekdays, one or more times, capacity and fares. */
export async function addSlotsAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const uid = await engineUid();
  const offer = await getOffer(uid, Number(fd.get("offer_id")));
  if (!offer || (offer.kind !== "route" && offer.kind !== "event")) return fail("Pick a route or event first.");
  const from = txt(fd, "from", 10), to = txt(fd, "to", 10) || from;
  if (!isDate(from) || !isDate(to) || to < from) return fail("Choose a valid first and last date.");
  if (from < istNow().slice(0, 10)) return fail("Start dates can't be in the past.");
  const days = fd.getAll("dow").map(Number).filter((n) => n >= 0 && n <= 6);
  const times = list(txt(fd, "times", 200)).filter(isTime);
  if (!times.length) return fail("Add at least one time, like 06:30 or 18:00 (24-hour).");
  const capacity = Math.max(1, Math.floor(num(fd, "capacity")) || offer.capacity);
  const tiers = offer.data.tiers?.length ? offer.data.tiers : ["Standard"];
  const fares: Record<string, number> = {};
  for (const t of tiers) { const v = num(fd, `fare_${t}`); if (v > 0) fares[t] = money(v); }
  if (!Object.keys(fares).length) return fail("Set at least one fare.");
  const dur = Math.max(0, Math.floor(num(fd, "duration_min")));
  const ref = txt(fd, "ref", 40) || null;
  const rows: (string | number | null)[][] = [];
  for (let d = from; d <= to && rows.length < 400; d = addDays(d, 1)) {
    const wd = new Date(d + "T00:00:00Z").getUTCDay();
    if (days.length && !days.includes(wd)) continue;
    for (const t of times) {
      const start = `${d} ${t}:00`;
      const end = dur ? new Date(Date.parse(`${d}T${t}:00Z`) + dur * 60000).toISOString().slice(0, 19).replace("T", " ") : null;
      rows.push([offer.id, uid, start, end, capacity, JSON.stringify(fares), ref, "open"]);
    }
  }
  if (!rows.length) return fail("No dates matched. Check the weekdays you ticked.");
  const clash = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_offer_slots WHERE offer_id = ? AND starts_at BETWEEN ? AND ?", [offer.id, `${from} 00:00:00`, `${to} 23:59:59`]);
  await transaction(async (conn) => { for (const r of rows) await conn.query("INSERT INTO sky_offer_slots (offer_id, eb_vendor_id, starts_at, ends_at, capacity, fares, ref, status) VALUES (?,?,?,?,?,?,?,?)", r); });
  refresh(); revalidatePath(`/engine/offers/${offer.id}`);
  return ok(`${rows.length} ${offer.kind === "route" ? "departures" : "sessions"} added${Number(clash?.n) ? ` (${clash?.n} already existed in that range, check for duplicates)` : ""}.`);
}

export async function updateSlotAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const uid = await engineUid();
  const id = Number(fd.get("id"));
  const op = txt(fd, "op", 12);
  const slot = await one<{ id: number; offer_id: number; status: string }>("SELECT id, offer_id, status FROM sky_offer_slots WHERE id = ? AND eb_vendor_id = ?", [id, uid]);
  if (!slot) return fail("Not found.");
  if (op === "cancel") {
    await exec("UPDATE sky_offer_slots SET status = 'cancelled', note = ? WHERE id = ?", [txt(fd, "note", 240) || "Cancelled by the operator", id]);
    const held = await query<{ phone: string; code: string }>("SELECT phone, code FROM sky_bookings WHERE slot_id = ? AND status IN ('requested','confirmed')", [id]);
    await exec("UPDATE sky_bookings SET status = 'cancelled', owner_note = 'Departure cancelled by the operator' WHERE slot_id = ? AND status IN ('requested','confirmed')", [id]);
    refresh();
    return ok(`Cancelled. ${held.length} booking(s) were marked cancelled: contact those customers (Bookings → filter).`);
  }
  if (op === "delay") {
    const m = Math.max(0, Math.min(1440, Math.floor(num(fd, "delay_min"))));
    await exec("UPDATE sky_offer_slots SET status = ?, delay_min = ?, note = ? WHERE id = ?", [m ? "delayed" : "open", m, txt(fd, "note", 240) || null, id]);
    refresh(); return ok(m ? `Marked delayed by ${m} min. The booking page shows it.` : "Back on time.");
  }
  if (op === "close" || op === "open") { await exec("UPDATE sky_offer_slots SET status = ? WHERE id = ? AND status <> 'cancelled'", [op === "close" ? "closed" : "open", id]); refresh(); return ok(op === "close" ? "Sales closed for this one." : "Open for booking."); }
  if (op === "delete") {
    const n = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_bookings WHERE slot_id = ?", [id]);
    if (Number(n?.n)) return fail("It has bookings: cancel it instead of deleting.");
    await exec("DELETE FROM sky_offer_slots WHERE id = ? AND eb_vendor_id = ?", [id, uid]); refresh(); return ok("Deleted.");
  }
  return fail("Unknown action.");
}

/* ═══ ENGINE: bookings ═════════════════════════════════════════════════════════════════════ */
export async function setBookingStatusAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const uid = await engineUid();
  const id = Number(fd.get("id"));
  const to = txt(fd, "status", 12);
  if (!["confirmed", "checked_in", "completed", "cancelled", "declined", "requested"].includes(to)) return fail("Unknown status.");
  const b = await one<{ status: string; code: string }>("SELECT status, code FROM sky_bookings WHERE id = ? AND eb_vendor_id = ?", [id, uid]);
  if (!b) return fail("Not found.");
  const note = txt(fd, "owner_note", 400);
  await exec("UPDATE sky_bookings SET status = ?, owner_note = COALESCE(NULLIF(?, ''), owner_note), checked_in_at = IF(? = 'checked_in', NOW(), checked_in_at) WHERE id = ? AND eb_vendor_id = ?", [to, note, to, id, uid]);
  refresh();
  return ok(to === "confirmed" ? "Confirmed. The customer's page shows it." : to === "checked_in" ? "Checked in." : "Updated.");
}

/** Gate / boarding: type or scan a code. Marks it checked in once; a second scan is refused. */
export async function validateCodeAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const uid = await engineUid();
  const code = txt(fd, "code", 14).toUpperCase().replace(/\s/g, "");
  if (!code) return fail("Type or scan the code.");
  const b = await one<{ id: number; status: string; name: string; qty: number; tier: string | null; seats: string | null; slot_status: string | null }>(
    "SELECT b.id, b.status, b.name, b.qty, b.tier, b.seats, s.status AS slot_status FROM sky_bookings b LEFT JOIN sky_offer_slots s ON s.id = b.slot_id WHERE b.code = ? AND b.eb_vendor_id = ?", [code, uid]);
  if (!b) return fail("No booking with that code for your business.");
  if (b.status === "checked_in") return fail(`${b.name}: already checked in. This code was used.`);
  if (b.slot_status === "cancelled") return fail("This departure or session was cancelled.");
  if (b.status !== "confirmed" && b.status !== "requested") return fail(`Can't check in: the booking is ${b.status.replace("_", " ")}.`);
  await exec("UPDATE sky_bookings SET status = 'checked_in', checked_in_at = NOW() WHERE id = ?", [b.id]);
  refresh();
  return ok(`✓ ${b.name}: ${b.qty} ${b.qty > 1 ? "people" : "person"}${b.tier ? ` · ${b.tier}` : ""}${b.seats ? ` · seats ${b.seats}` : ""}`);
}

export async function sendQuoteAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const uid = await engineUid();
  const id = Number(fd.get("id"));
  const amt = num(fd, "quote_amount");
  if (!(amt > 0)) return fail("Enter the quoted price.");
  const until = txt(fd, "quote_until", 10);
  const r = await exec("UPDATE sky_bookings SET quote_amount = ?, quote_note = ?, quote_until = ?, status = 'quoted' WHERE id = ? AND eb_vendor_id = ? AND kind = 'quote' AND status IN ('requested','quoted')",
    [money(amt), txt(fd, "quote_note", 600) || null, isDate(until) ? until : null, id, uid]);
  refresh();
  return r.affectedRows ? ok("Quote sent. The customer can accept it on their booking page.") : fail("That request can't be quoted any more.");
}

/* ═══ PUBLIC: create a booking / enquiry ═══════════════════════════════════════════════════ */
class Refuse extends Error {}
const phoneOk = (p: string) => /^\+?[\d ()-]{8,18}$/.test(p) && p.replace(/\D/g, "").length >= 8;

export async function createBookingAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ip = await clientIp();
  if (!(await allowShared(`booking:${ip}`, 10, 30 * 60 * 1000))) return fail("Too many requests from this network. Please try again in a little while.");
  if (String(fd.get("website") ?? "")) return ok("Thanks!"); // honeypot field real people never see
  const offerId = Number(fd.get("offer_id"));
  const row = await one<{ id: number; eb_vendor_id: number }>(
    `SELECT o.id, o.eb_vendor_id FROM sky_offers o JOIN user_websites w ON w.user_id = o.eb_vendor_id AND w.is_published = 1 AND COALESCE(w.is_sample, 0) = 0
      WHERE o.id = ? AND o.status = 'live' LIMIT 1`, [offerId]).catch(() => null);
  if (!row) return fail("This isn't open for booking right now.");
  const offer = (await getOffer(row.eb_vendor_id, row.id))!;
  if (offer.kind === "auction") return fail("Bids are placed with the bid form.");
  const name = txt(fd, "name", 120), phone = txt(fd, "phone", 24), email = txt(fd, "email", 160);
  if (name.length < 2) return fail("Please enter your name.");
  if (!phoneOk(phone)) return fail("Enter a phone number we can reach you on.");
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return fail("That email address doesn't look right.");
  const message = txt(fd, "message", 1000);

  let code = "";
  try {
    code = await transaction(async (conn) => {
      await conn.query("SELECT id FROM sky_offers WHERE id = ? FOR UPDATE", [offer.id]); // one booking at a time per offer, so nothing is sold twice
      const b = { slot_id: null as number | null, qty: 1, tier: null as string | null, from: null as string | null, to: null as string | null, at: null as string | null, amount: null as number | null, seats: null as string | null, details: {} as Record<string, unknown> };
      if (offer.kind === "route" || offer.kind === "event") {
        const slot = await getSlot(offer.id, Number(fd.get("slot_id")), conn);
        if (!slot) throw new Refuse("Pick a date and time.");
        if (slot.status === "closed" || slot.status === "cancelled") throw new Refuse(slot.status === "cancelled" ? "That one was cancelled." : "Booking for that one is closed.");
        if (slot.starts_at < istNow() + ":00") throw new Refuse("That one has already left.");
        const tier = txt(fd, "tier", 40);
        const fare = slot.fares[tier];
        if (!fare) throw new Refuse("Pick a fare type.");
        const qty = Math.floor(num(fd, "qty"));
        const maxQty = offer.kind === "route" ? 9 : 20;
        if (qty < 1 || qty > maxQty) throw new Refuse(`You can book 1 to ${maxQty} at a time.`);
        // Locks the slot row's booked total as of now: the offer row is locked above, so this count can't change under us.
        const live = await getSlot(offer.id, slot.id, conn);
        const left = (live?.capacity ?? 0) - (live?.booked ?? 0);
        if (left < qty) throw new Refuse(left <= 0 ? "Sold out. Try another date." : `Only ${left} left.`);
        b.slot_id = slot.id; b.qty = qty; b.tier = tier; b.amount = money(fare * qty); b.at = slot.starts_at;
        if (offer.kind === "route") {
          b.seats = seatList(live!.booked, qty);
          const pax: { name: string; age: number | null; gender: string }[] = [];
          for (let i = 0; i < qty; i++) {
            const pn = txt(fd, `pax_name_${i}`, 80);
            if (pn.length < 2) throw new Refuse(`Enter the name of passenger ${i + 1}.`);
            const age = Math.floor(num(fd, `pax_age_${i}`));
            pax.push({ name: pn, age: age > 0 && age < 120 ? age : null, gender: txt(fd, `pax_gender_${i}`, 8) });
          }
          b.details.passengers = pax;
          const bag = txt(fd, "baggage", 60); if (bag) b.details.baggage = bag;
        }
      } else if (offer.kind === "room") {
        const from = txt(fd, "from", 10), to = txt(fd, "to", 10);
        const qty = Math.max(1, Math.min(10, Math.floor(num(fd, "qty")) || 1));
        const guests = Math.max(1, Math.floor(num(fd, "guests")) || 1);
        if (guests > (offer.data.max_guests ?? 2) * qty) throw new Refuse(`This holds up to ${(offer.data.max_guests ?? 2) * qty} guest(s) for ${qty} unit(s).`);
        const q = await stayQuote(offer, from, to, qty, conn);
        if (!q.ok) throw new Refuse(q.reason ?? "Not available.");
        b.qty = qty; b.from = from; b.to = to; b.amount = q.total; b.details.guests = guests; b.details.nights = q.nights;
      } else if (offer.kind === "service") {
        const date = txt(fd, "date", 10), time = txt(fd, "time", 5);
        const qty = Math.max(1, Math.min(20, Math.floor(num(fd, "qty")) || 1));
        const open = (await daySlots(offer, date, conn)).find((s) => s.time === time);
        if (!open) throw new Refuse("That time isn't available. Pick another.");
        if (open.left < qty) throw new Refuse(open.left <= 0 ? "That slot just got taken. Pick another." : `Only ${open.left} place(s) left in that slot.`);
        b.qty = qty; b.at = `${date} ${time}:00`; b.from = date; b.amount = offer.price_from ? money(Number(offer.price_from) * qty) : null;
      } else if (offer.kind === "menu") {
        const items = offer.data.items ?? [];
        const lines: { name: string; qty: number; price: number }[] = [];
        let total = 0, count = 0;
        items.forEach((it, i) => {
          const q = Math.max(0, Math.min(20, Math.floor(num(fd, `q_${i}`))));
          if (q > 0) { lines.push({ name: it.name, qty: q, price: it.price }); total += it.price * q; count += q; }
        });
        if (!lines.length) throw new Refuse("Add at least one dish to your order.");
        if (count > 60) throw new Refuse("That's a big order. Please call the restaurant for more than 60 items.");
        if (offer.data.min_order && total < offer.data.min_order) throw new Refuse(`The minimum order is ₹${offer.data.min_order}.`);
        const serve = offer.data.serve?.length ? offer.data.serve : ["pickup"];
        const mode = txt(fd, "mode", 10);
        if (!(serve as string[]).includes(mode)) throw new Refuse("Choose how you want it: " + serve.join(", ") + ".");
        if (mode === "delivery") { const a = txt(fd, "address", 300); if (a.length < 8) throw new Refuse("Enter the full delivery address."); b.details.address = a; }
        if (mode === "dine") { const t = txt(fd, "table", 20); if (t) b.details.table = t; const g = Math.floor(num(fd, "guests")); if (g > 0 && g < 100) b.details.guests = g; }
        const when = txt(fd, "when", 5); if (isTime(when)) b.details.when = when;
        b.details.mode = mode; b.details.items = lines;
        b.qty = count; b.amount = money(total);
      } else if (offer.kind === "plan") {
        const start = txt(fd, "start", 10);
        const today = istNow().slice(0, 10);
        if (!isDate(start) || start < today || start > addDays(today, 60)) throw new Refuse("Pick a start date within the next 60 days.");
        const per = PERIODS[offer.data.period ?? "month"];
        const trial = offer.data.trial_days ?? 0;
        b.from = addDays(start, trial); b.to = addDays(b.from, per.days);
        b.amount = money(Number(offer.price_from ?? 0) + (offer.data.setup_fee ?? 0));
        b.details.period = offer.data.period ?? "month"; if (trial) b.details.trial_days = trial; if (offer.data.setup_fee) b.details.setup_fee = offer.data.setup_fee;
      } else if (offer.kind === "campaign") {
        const end = offer.data.ends_on;
        if (end && end < istNow().slice(0, 10)) throw new Refuse("This campaign has ended. Thank you for caring.");
        const amt = money(num(fd, "amount"));
        if (!(amt >= 10)) throw new Refuse("Enter an amount of at least ₹10.");
        if (amt > 10000000) throw new Refuse("For gifts above ₹1 crore please contact the organisers directly.");
        if (!offer.data.allow_any && !(offer.data.amounts ?? []).includes(amt)) throw new Refuse("Pick one of the suggested amounts.");
        b.amount = amt;
        if (fd.get("anonymous")) b.details.anonymous = true;
      } else if (offer.kind === "quote") {
        if (message.length < 15) throw new Refuse("Describe what you need (size, quantity, material, delivery place and date) so we can price it properly.");
        b.qty = Math.max(1, Math.floor(num(fd, "qty")) || 1);
        for (const k of ["weight", "dimensions", "pickup", "drop", "needed_by"]) { const v = txt(fd, k, 120); if (v) b.details[k] = v; }
      } else {
        const v = txt(fd, "visit_date", 10);
        if (v && isDate(v)) b.from = v;
        if (message.length < 3 && !b.from) throw new Refuse("Tell us what you'd like to know, or pick a date to visit.");
      }
      if (message) b.details.message = message;
      const status = offer.kind === "quote" || offer.kind === "listing" || offer.kind === "campaign" || offer.kind === "plan" ? "requested" : (offer.data.auto_confirm ? "confirmed" : "requested");
      for (let i = 0; i < 5; i++) {
        const c = newCode();
        const [r] = (await conn.query("INSERT IGNORE INTO sky_bookings (code, eb_vendor_id, offer_id, slot_id, kind, name, phone, email, qty, tier, date_from, date_to, starts_at, details, amount, status, seats) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
          [c, offer.eb_vendor_id, offer.id, b.slot_id, offer.kind, name, phone, email || null, b.qty, b.tier, b.from, b.to, b.at, JSON.stringify(b.details), b.amount, status, b.seats])) as unknown as [{ affectedRows: number }];
        if (r.affectedRows) return c;
      }
      throw new Refuse("Couldn't create the booking, please try again.");
    });
  } catch (e) {
    if (e instanceof Refuse) return fail(e.message);
    console.error("[booking]", e);
    return fail("Something went wrong on our side. Please try again.");
  }
  void notify({ to: { role: "entrepreneur", id: offer.eb_vendor_id }, topic: "leads", kind: "booking", title: offer.kind === "quote" ? `New quote request: ${offer.title}` : offer.kind === "menu" ? `New food order: ${offer.title}` : offer.kind === "plan" ? `New member: ${offer.title}` : offer.kind === "campaign" ? `New pledge: ${offer.title}` : `New ${offer.kind === "listing" ? "enquiry" : "booking"}: ${offer.title}`, body: `${name} · ${phone}`, link: "/engine/bookings", dedupe: `booking:${offer.eb_vendor_id}` });
  redirect(`/booking/${code}`);
}

export async function respondQuoteAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  if (!(await allowShared(`bkact:${await clientIp()}`, 15, 60 * 60 * 1000))) return fail("Too many tries from this network. Please try again in a while.");
  const code = txt(fd, "code", 12).toUpperCase();
  const to = txt(fd, "to", 10) === "accept" ? "accepted" : "declined";
  const phoneTail = txt(fd, "phone_tail", 6).replace(/\D/g, "");
  const b = await one<{ id: number; eb_vendor_id: number; phone: string; quote_until: string | null; title: string }>(
    "SELECT b.id, b.eb_vendor_id, b.phone, b.quote_until, o.title FROM sky_bookings b JOIN sky_offers o ON o.id = b.offer_id WHERE b.code = ? AND b.status = 'quoted'", [code]);
  if (!b) return fail("This quote can't be changed any more.");
  if (b.phone.replace(/\D/g, "").slice(-4) !== phoneTail.slice(-4) || phoneTail.length < 4) return fail("Enter the last 4 digits of the phone number you booked with.");
  if (b.quote_until && b.quote_until < istNow().slice(0, 10)) return fail("This quote has expired. Ask for a new one.");
  await exec("UPDATE sky_bookings SET status = ? WHERE id = ?", [to, b.id]);
  void notify({ to: { role: "entrepreneur", id: b.eb_vendor_id }, topic: "leads", kind: "quote", title: `Quote ${to}: ${b.title}`, link: "/engine/bookings" });
  revalidatePath(`/booking/${code}`);
  return ok(to === "accepted" ? "Accepted. The seller will contact you to finish the order." : "Declined.");
}

export async function cancelOwnBookingAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  if (!(await allowShared(`bkact:${await clientIp()}`, 15, 60 * 60 * 1000))) return fail("Too many tries from this network. Please try again in a while.");
  const code = txt(fd, "code", 12).toUpperCase();
  const phoneTail = txt(fd, "phone_tail", 6).replace(/\D/g, "");
  const b = await one<{ id: number; eb_vendor_id: number; phone: string; status: string; starts_at: string | null; date_from: string | null; title: string; kind: string }>(
    "SELECT b.id, b.eb_vendor_id, b.phone, b.status, b.starts_at, b.date_from, o.title, b.kind FROM sky_bookings b JOIN sky_offers o ON o.id = b.offer_id WHERE b.code = ?", [code]);
  if (!b || !(HOLDING as readonly string[]).includes(b.status) || b.status === "checked_in" || b.status === "accepted") return fail("This booking can't be cancelled here.");
  if (phoneTail.length < 4 || b.phone.replace(/\D/g, "").slice(-4) !== phoneTail.slice(-4)) return fail("Enter the last 4 digits of the phone number you booked with.");
  if (["auction", "campaign"].includes(b.kind)) return fail("This one can't be cancelled here. Please contact the business.");
  if (b.kind === "menu" && b.status !== "requested") return fail("The kitchen has already accepted your order. Please call them to change it.");
  if (b.kind !== "menu" && (b.starts_at ?? `${b.date_from ?? "9999-12-31"} 23:59:59`) < istNow() + ":00") return fail("It's too late to cancel online. Please contact the business.");
  await exec("UPDATE sky_bookings SET status = 'cancelled', owner_note = 'Cancelled by the customer' WHERE id = ?", [b.id]);
  void notify({ to: { role: "entrepreneur", id: b.eb_vendor_id }, topic: "leads", kind: "booking", title: `Booking cancelled: ${b.title}`, link: "/engine/bookings" });
  revalidatePath(`/booking/${code}`);
  return ok("Cancelled. Your seats / dates are released. Refunds, if you paid anything, are handled by the business.");
}

/* ═══ AUCTIONS & TENDERS ═══════════════════════════════════════════════════════════════════ */
export async function placeBidAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ip = await clientIp();
  if (!(await allowShared(`bid:${ip}`, 20, 30 * 60 * 1000))) return fail("Too many bids from this network. Please try again in a little while.");
  if (String(fd.get("website") ?? "")) return ok("Thanks!");
  const offerId = Number(fd.get("offer_id"));
  const row = await one<{ id: number; eb_vendor_id: number; title: string }>(
    `SELECT o.id, o.eb_vendor_id, o.title FROM sky_offers o JOIN user_websites w ON w.user_id = o.eb_vendor_id AND w.is_published = 1 AND COALESCE(w.is_sample, 0) = 0
      WHERE o.id = ? AND o.status = 'live' AND o.kind = 'auction' LIMIT 1`, [offerId]).catch(() => null);
  if (!row) return fail("Bidding isn't open here.");
  const name = txt(fd, "name", 120), phone = txt(fd, "phone", 24), email = txt(fd, "email", 160), note = txt(fd, "note", 400);
  if (name.length < 2) return fail("Please enter your name.");
  if (!phoneOk(phone)) return fail("Enter a phone number we can reach you on if you win.");
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return fail("That email address doesn't look right.");
  const amount = money(num(fd, "amount"));
  if (!(amount > 0) || amount > 1000000000) return fail("Enter your bid amount.");
  try {
    await transaction(async (conn) => {
      const [rows] = (await conn.query("SELECT data, price_from FROM sky_offers WHERE id = ? FOR UPDATE", [row.id])) as unknown as [{ data: string | null; price_from: number | null }[]];
      const d: OfferData = (() => { try { return JSON.parse(rows[0]?.data ?? "{}"); } catch { return {}; } })();
      if (d.closed || (d.ends_at && d.ends_at.replace("T", " ") <= istNow())) throw new Refuse("Bidding has closed.");
      const start = Number(rows[0]?.price_from ?? 0), step = Math.max(1, Number(d.step ?? 1));
      const [t] = (await conn.query("SELECT MAX(amount) AS top FROM sky_bids WHERE offer_id = ? AND status <> 'void'", [row.id])) as unknown as [{ top: number | null }[]];
      const top = t[0]?.top != null ? Number(t[0].top) : null;
      const min = d.tender ? start : top == null ? start : top + step;
      if (amount < min) throw new Refuse(d.tender ? `The minimum bid is ₹${start}.` : `Bid at least ₹${min} (the current top bid plus the minimum raise).`);
      if (d.tender) await conn.query("UPDATE sky_bids SET status = 'void' WHERE offer_id = ? AND phone = ? AND status = 'live'", [row.id, phone]); // a tender bidder's newest sealed bid replaces the old one
      await conn.query("INSERT INTO sky_bids (offer_id, eb_vendor_id, name, phone, email, amount, note) VALUES (?,?,?,?,?,?,?)", [row.id, row.eb_vendor_id, name, phone, email || null, amount, note || null]);
    });
  } catch (e) {
    if (e instanceof Refuse) return fail(e.message);
    console.error("[bid]", e);
    return fail("Something went wrong on our side. Please try again.");
  }
  void notify({ to: { role: "entrepreneur", id: row.eb_vendor_id }, topic: "leads", kind: "bid", title: `New bid: ${row.title}`, body: `${name} · ₹${amount}`, link: `/engine/offers/${row.id}`, dedupe: `bid:${row.id}` });
  return ok(`Your bid of ₹${amount.toLocaleString("en-IN")} is in.`);
}

/** Close bidding and award a lot. With no bid_id the highest bid wins; for a tender the owner can pick any bid (e.g. the lowest for a purchase). */
export async function closeAuctionAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const uid = await engineUid();
  const offer = await getOffer(uid, Number(fd.get("offer_id")));
  if (!offer || offer.kind !== "auction") return fail("Not found.");
  if (offer.data.closed) return fail("Already closed.");
  const bidId = Number(fd.get("bid_id")) || 0;
  const bid = bidId
    ? await one<{ id: number; name: string; phone: string; email: string | null; amount: number }>("SELECT id, name, phone, email, amount FROM sky_bids WHERE id = ? AND offer_id = ? AND eb_vendor_id = ? AND status <> 'void'", [bidId, offer.id, uid])
    : await one<{ id: number; name: string; phone: string; email: string | null; amount: number }>("SELECT id, name, phone, email, amount FROM sky_bids WHERE offer_id = ? AND eb_vendor_id = ? AND status <> 'void' ORDER BY amount DESC, id ASC LIMIT 1", [offer.id, uid]);
  const data: OfferData = { ...offer.data, closed: true };
  if (!bid) {
    await exec("UPDATE sky_offers SET data = ? WHERE id = ? AND eb_vendor_id = ?", [JSON.stringify(data), offer.id, uid]);
    refresh(); revalidatePath(`/engine/offers/${offer.id}`);
    return ok("Closed. There were no bids.");
  }
  if (!bidId && !offer.data.tender && offer.data.reserve && Number(bid.amount) < offer.data.reserve) {
    await exec("UPDATE sky_offers SET data = ? WHERE id = ? AND eb_vendor_id = ?", [JSON.stringify(data), offer.id, uid]);
    refresh(); revalidatePath(`/engine/offers/${offer.id}`);
    return ok(`Closed. The top bid (₹${bid.amount}) is below your reserve, so nothing was awarded.`);
  }
  let code = "";
  await transaction(async (conn) => {
    for (let i = 0; i < 5 && !code; i++) {
      const c = newCode();
      const [r] = (await conn.query("INSERT IGNORE INTO sky_bookings (code, eb_vendor_id, offer_id, kind, name, phone, email, qty, details, amount, status) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
        [c, uid, offer.id, "auction", bid.name, bid.phone, bid.email, 1, JSON.stringify({ bid_id: bid.id, tender: !!offer.data.tender }), bid.amount, "requested"])) as unknown as [{ affectedRows: number }];
      if (r.affectedRows) code = c;
    }
    if (!code) throw new Error("code");
    await conn.query("UPDATE sky_bids SET status = 'won' WHERE id = ?", [bid.id]);
    await conn.query("UPDATE sky_offers SET data = ? WHERE id = ? AND eb_vendor_id = ?", [JSON.stringify({ ...data, winner_code: code }), offer.id, uid]);
  });
  refresh(); revalidatePath(`/engine/offers/${offer.id}`);
  return ok(`Awarded to ${bid.name} at ₹${Number(bid.amount).toLocaleString("en-IN")}. It is in Bookings (${code}) so you can confirm and collect payment.`);
}

/** Memberships: extend an active or ended plan by one more period from today or its end date, whichever is later. */
export async function renewMembershipAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const uid = await engineUid();
  const b = await one<{ id: number; date_to: string | null; offer_id: number; details: string | null }>("SELECT id, date_to, offer_id, details FROM sky_bookings WHERE id = ? AND eb_vendor_id = ? AND kind = 'plan' AND status IN ('confirmed','completed')", [Number(fd.get("id")), uid]);
  if (!b) return fail("That membership can't be renewed.");
  const offer = await getOffer(uid, b.offer_id);
  const per = PERIODS[offer?.data.period ?? "month"];
  const base = b.date_to && b.date_to > istNow().slice(0, 10) ? b.date_to : istNow().slice(0, 10);
  let d: Record<string, unknown> = {};
  try { d = b.details ? JSON.parse(b.details) : {}; } catch { /* ignore */ }
  d.renewals = Number(d.renewals ?? 0) + 1;
  await exec("UPDATE sky_bookings SET date_to = ?, status = 'confirmed', details = ? WHERE id = ? AND eb_vendor_id = ?", [addDays(base, per.days), JSON.stringify(d), b.id, uid]);
  refresh();
  return ok(`Renewed until ${addDays(base, per.days)}. Collect the payment from the member yourself.`);
}
