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
import { DEFAULT_TIERS, HOLDING, KIND_MODEL, MODELS, ROUTE_MODES, isModel, type ModelKey, type OfferData, type OfferKind } from "./models";
import { daySlots, getOffer, getSlot, saveModels, stayQuote, seatList } from "./server";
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
  const price = num(fd, "price_from");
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
  const durationMin = kind === "service" ? Math.max(5, Math.min(600, Math.floor(num(fd, "duration_min")) || 30)) : null;
  const unit = txt(fd, "unit", 24) || MODELS.find((m) => m.kind === kind)?.unit || null;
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
      const status = offer.kind === "quote" || offer.kind === "listing" ? "requested" : (offer.data.auto_confirm ? "confirmed" : "requested");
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
  void notify({ to: { role: "entrepreneur", id: offer.eb_vendor_id }, topic: "leads", kind: "booking", title: offer.kind === "quote" ? `New quote request: ${offer.title}` : `New ${offer.kind === "listing" ? "enquiry" : "booking"}: ${offer.title}`, body: `${name} · ${phone}`, link: "/engine/bookings", dedupe: `booking:${offer.eb_vendor_id}` });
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
  const b = await one<{ id: number; eb_vendor_id: number; phone: string; status: string; starts_at: string | null; date_from: string | null; title: string }>(
    "SELECT b.id, b.eb_vendor_id, b.phone, b.status, b.starts_at, b.date_from, o.title FROM sky_bookings b JOIN sky_offers o ON o.id = b.offer_id WHERE b.code = ?", [code]);
  if (!b || !(HOLDING as readonly string[]).includes(b.status) || b.status === "checked_in" || b.status === "accepted") return fail("This booking can't be cancelled here.");
  if (phoneTail.length < 4 || b.phone.replace(/\D/g, "").slice(-4) !== phoneTail.slice(-4)) return fail("Enter the last 4 digits of the phone number you booked with.");
  if ((b.starts_at ?? `${b.date_from} 23:59:59`) < istNow() + ":00") return fail("It's too late to cancel online. Please contact the business.");
  await exec("UPDATE sky_bookings SET status = 'cancelled', owner_note = 'Cancelled by the customer' WHERE id = ?", [b.id]);
  void notify({ to: { role: "entrepreneur", id: b.eb_vendor_id }, topic: "leads", kind: "booking", title: `Booking cancelled: ${b.title}`, link: "/engine/bookings" });
  revalidatePath(`/booking/${code}`);
  return ok("Cancelled. Your seats / dates are released. Refunds, if you paid anything, are handled by the business.");
}
