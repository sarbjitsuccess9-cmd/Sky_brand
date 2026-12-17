"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { PoolConnection } from "mysql2/promise";
import { exec, one, query, transaction } from "@/lib/db";
import { allowShared, clientIp } from "@/lib/rateLimit";
import { getSession } from "@/lib/session";
import { sendEmail } from "@/features/email/mailer";
import { emailPromoted, emailRegistration } from "./notify";
import { hostProfile } from "./queries";
import { crossCheck, makeSlug, registerSchema, staffSchema, toRow, webinarSchema } from "./schema";
import type { WebinarActionResult } from "./types";
import { requirePermission } from "@/features/admin/access";

const ok = (message: string, extra: Partial<NonNullable<WebinarActionResult>> = {}): WebinarActionResult => ({ ok: true, message, ts: Date.now(), ...extra });
const fail = (message: string): WebinarActionResult => ({ ok: false, message, ts: Date.now() });
const firstIssue = (e: z.ZodError) => e.issues[0]?.message ?? "Check the form and try again.";
const formObj = (fd: FormData) => Object.fromEntries([...fd.entries()].filter(([, v]) => typeof v === "string"));
const bust = (slug?: string) => {
  revalidatePath("/webinars");
  if (slug) revalidatePath(`/webinars/${slug}`);
  revalidatePath("/admin/webinars");
};

type Seat = { capacity: number; used: number };
async function seatState(conn: PoolConnection, webinarId: number): Promise<Seat> {
  const r = await one<{ capacity: number; used: number }>(
    `SELECT w.capacity, (SELECT COALESCE(SUM(1 + r.guests), 0) FROM webinar_registrations r WHERE r.webinar_id = w.id AND r.status = 'registered') AS used FROM webinars w WHERE w.id = ?`,
    [webinarId],
    conn,
  );
  return { capacity: Number(r?.capacity ?? 0), used: Number(r?.used ?? 0) };
}

/** Moves waitlisted people (first come, first served) into free seats. Returns who was promoted so the caller can email them. */
async function promoteWaitlist(conn: PoolConnection, webinarId: number) {
  const promoted: { id: number; name: string; email: string; token: string }[] = [];
  const { capacity, used } = await seatState(conn, webinarId);
  if (capacity <= 0) return promoted;
  let free = capacity - used;
  const waiting = await query<{ id: number; name: string; email: string; token: string; guests: number; pay_status: string; amount: number }>(
    "SELECT id, name, email, token, guests, pay_status, amount FROM webinar_registrations WHERE webinar_id = ? AND status = 'waitlist' ORDER BY id",
    [webinarId],
    conn,
  );
  for (const w of waiting) {
    const need = 1 + w.guests;
    if (need > free) continue;
    await exec("UPDATE webinar_registrations SET status = 'registered' WHERE id = ?", [w.id], conn);
    free -= need;
    promoted.push(w);
  }
  return promoted;
}

async function notifyPromoted(webinarId: number, promoted: { name: string; email: string; token: string }[]) {
  if (!promoted.length) return;
  const w = await one<{ slug: string; title: string; starts_at: string; mode: string; city: string | null; venue: string | null }>("SELECT slug, title, starts_at, mode, city, venue FROM webinars WHERE id = ?", [webinarId]);
  if (w) for (const p of promoted) await emailPromoted(w, p);
}

/* ── Public: register / cancel / feedback ──────────────────────────────────────────────── */
export async function registerAction(_p: WebinarActionResult, fd: FormData): Promise<WebinarActionResult> {
  const parsed = registerSchema.safeParse(formObj(fd));
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const d = parsed.data;
  if (!await allowShared(`webinar-reg:${await clientIp()}`, 20, 60 * 60 * 1000)) return fail("Too many registrations from this network. Please try again in a while.");
  const s = await getSession();
  const member = s && s.role !== "admin" ? s : null;

  const w = await one<{ id: number; slug: string; title: string; price: number; waitlist_enabled: number; starts_at: string; mode: string; city: string | null; venue: string | null; status: string; ended: number }>(
    "SELECT id, slug, title, price, waitlist_enabled, starts_at, mode, city, venue, status, (ends_at < UTC_TIMESTAMP()) AS ended FROM webinars WHERE id = ?",
    [d.webinar_id],
  );
  if (!w || w.status !== "published") return fail("This event isn't open for registration.");
  if (w.ended) return fail("This event has already finished. Watch the replay instead.");
  const price = Number(w.price);
  if (price > 0 && !member) return fail("Log in (or create a free account) to book a paid seat, so your payment and ticket stay in your account.");

  const token = randomBytes(16).toString("hex");
  try {
    const result = await transaction(async (conn) => {
      await one("SELECT id FROM webinars WHERE id = ? FOR UPDATE", [w.id], conn);
      const dup = await one<{ id: number; status: string; token: string }>(
        "SELECT id, status, token FROM webinar_registrations WHERE webinar_id = ? AND (email = ? OR (user_role = ? AND user_id = ?)) LIMIT 1",
        [w.id, d.email, member?.role ?? "-", member?.uid ?? 0],
        conn,
      );
      if (dup && dup.status !== "cancelled") return { kind: "dup" as const, token: dup.token, status: dup.status };
      const { capacity, used } = await seatState(conn, w.id);
      const seats = 1 + d.guests;
      const full = capacity > 0 && used + seats > capacity;
      if (full && !w.waitlist_enabled) return { kind: "full" as const };
      const status = full ? "waitlist" : "registered";
      const amount = price * seats;
      const pay = price > 0 ? "pending" : "free";
      let regId: number;
      if (dup) {
        // Re-joining after a cancellation: reuse the row (unique email) with a fresh token.
        await exec(
          `UPDATE webinar_registrations SET status = ?, name = ?, phone = ?, guests = ?, amount = ?, pay_status = ?, token = ?, user_role = ?, user_id = ?, created_at = UTC_TIMESTAMP(),
             attended = 0, attended_at = NULL, attend_via = NULL, reminder_24h_at = NULL, reminder_1h_at = NULL WHERE id = ?`,
          [status, d.name, d.phone || null, d.guests, amount, pay, token, member?.role ?? null, member?.uid ?? null, dup.id],
          conn,
        );
        regId = dup.id;
      } else {
        const r = await exec(
          `INSERT INTO webinar_registrations (webinar_id, user_role, user_id, name, email, phone, guests, status, amount, pay_status, token, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())`,
          [w.id, member?.role ?? null, member?.uid ?? null, d.name, d.email, d.phone || null, d.guests, status, amount, pay, token],
          conn,
        );
        regId = r.insertId;
      }
      return { kind: "ok" as const, regId, status, pay };
    });
    if (result.kind === "dup") return ok("You're already registered. Here's your ticket.", { token: result.token, status: result.status });
    if (result.kind === "full") return fail("This event is full and the waiting list is closed.");
    await emailRegistration(w, { name: d.name, email: d.email, token, status: result.status as "registered" | "waitlist", pay_status: result.pay as "free" | "pending", guests: d.guests });
    bust(w.slug);
    return ok(
      result.status === "waitlist" ? "You're on the waiting list. We'll email you the moment a seat opens." : result.pay === "pending" ? "Seat held. Complete the payment to confirm it." : "You're in. See you there!",
      { token, status: result.status, id: result.regId },
    );
  } catch (e) {
    console.error("[webinars] register failed", (e as Error).message);
    return fail("We couldn't save your registration. Please try again.");
  }
}

export async function cancelRegistrationAction(_p: WebinarActionResult, fd: FormData): Promise<WebinarActionResult> {
  const token = String(fd.get("token") ?? "");
  if (!/^[a-f0-9]{32}$/.test(token)) return fail("We couldn't find that registration.");
  const r = await one<{ id: number; webinar_id: number; slug: string; paid: number; ended: number }>(
    `SELECT r.id, r.webinar_id, w.slug, (r.pay_status = 'paid') AS paid, (w.ends_at < UTC_TIMESTAMP()) AS ended
     FROM webinar_registrations r JOIN webinars w ON w.id = r.webinar_id WHERE r.token = ? AND r.status <> 'cancelled'`,
    [token],
  );
  if (!r) return fail("We couldn't find that registration.");
  if (r.ended) return fail("This event is over.");
  const promoted = await transaction(async (conn) => {
    await exec("UPDATE webinar_registrations SET status = 'cancelled' WHERE id = ?", [r.id], conn);
    return promoteWaitlist(conn, r.webinar_id);
  });
  await notifyPromoted(r.webinar_id, promoted);
  bust(r.slug);
  return ok(r.paid ? "Registration cancelled. Our team will contact you about your refund." : "Registration cancelled. Your seat goes to the next person.");
}

const feedbackSchema = z.object({
  token: z.string().regex(/^[a-f0-9]{32}$/),
  rating: z.coerce.number().int().min(1, "Choose a star rating.").max(5),
  feedback: z.string().trim().max(1000).optional().default(""),
});
export async function feedbackAction(_p: WebinarActionResult, fd: FormData): Promise<WebinarActionResult> {
  const parsed = feedbackSchema.safeParse(formObj(fd));
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const { token, rating, feedback } = parsed.data;
  const r = await one<{ id: number; slug: string; started: number }>(
    `SELECT r.id, w.slug, (w.starts_at < UTC_TIMESTAMP()) AS started FROM webinar_registrations r JOIN webinars w ON w.id = r.webinar_id WHERE r.token = ? AND r.status = 'registered'`,
    [token],
  );
  if (!r) return fail("Only registered guests can leave feedback.");
  if (!r.started) return fail("Feedback opens once the event has started.");
  await exec("UPDATE webinar_registrations SET rating = ?, feedback = ?, feedback_at = UTC_TIMESTAMP() WHERE id = ?", [rating, feedback || null, r.id]);
  bust(r.slug);
  return ok("Thank you. Your feedback helps us plan the next one.");
}

/* ── Members: propose a webinar (pending until staff approve) ──────────────────────────── */
export async function proposeWebinarAction(_p: WebinarActionResult, fd: FormData): Promise<WebinarActionResult> {
  const s = await getSession();
  if (!s || s.role === "admin") return fail("Log in with your member account to host a webinar.");
  if (!await allowShared(`webinar-propose:${s.role}:${s.uid}`, 5, 24 * 60 * 60 * 1000)) return fail("You've sent several proposals today. Please wait for our team to review them.");
  const parsed = webinarSchema.safeParse(formObj(fd));
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const d = parsed.data;
  const bad = crossCheck(d);
  if (bad) return fail(bad);
  const row = toRow(d);
  if (!row) return fail("Pick the start date and time.");
  if (new Date(`${row.starts.replace(" ", "T")}Z`).getTime() < Date.now() + 3 * 86_400_000) return fail("Propose a date at least 3 days from now, so we have time to review and promote it.");
  const host = await hostProfile(s);
  const slug = await uniqueSlug(makeSlug(d.title));
  await exec(
    `INSERT INTO webinars (slug, title, subtitle, summary, description, kind, topic, language, mode, country_code, country, state, city, venue, address, map_url, timezone, starts_at, ends_at,
       price, capacity, waitlist_enabled, join_url, cover, host_type, host_ref_id, host_name, host_title, host_photo, speakers, agenda, outcomes, faq, audience, certificate, status, proposed_by_role, proposed_by_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
    [
      slug, d.title, d.subtitle || null, d.summary || null, d.description || null, d.kind, d.topic, d.language, d.mode, d.country_code, row.country, row.state, row.city, d.venue || null, d.address || null, d.map_url || null, d.timezone, row.starts, row.ends,
      d.price, d.capacity, d.waitlist_enabled, d.join_url || null, d.cover || null, host.type, host.refId, host.name, host.title, host.photo, row.speakers, row.agenda, row.outcomes, row.faq, d.audience || null, d.certificate, s.role, s.uid,
    ],
  );
  revalidatePath("/admin/webinars");
  revalidatePath("/webinars/host");
  return ok("Thank you! Our team will review your webinar within 2 working days and email you.");
}

async function uniqueSlug(base: string, exceptId = 0): Promise<string> {
  let slug = base;
  for (let i = 2; i < 50; i++) {
    const hit = await one<{ id: number }>("SELECT id FROM webinars WHERE slug = ? AND id <> ?", [slug, exceptId]);
    if (!hit) return slug;
    slug = `${base}-${i}`;
  }
  return `${base}-${randomBytes(3).toString("hex")}`;
}

/* ── Staff ─────────────────────────────────────────────────────────────────────────────── */
export async function saveWebinarAction(_p: WebinarActionResult, fd: FormData): Promise<WebinarActionResult> {
  await requirePermission("academy", "edit");
  const parsed = staffSchema.safeParse(formObj(fd));
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const d = parsed.data;
  const bad = crossCheck(d);
  if (bad) return fail(bad);
  const row = toRow(d);
  if (!row) return fail("Pick the start date and time.");
  const base = [
    d.title, d.subtitle || null, d.summary || null, d.description || null, d.kind, d.topic, d.language, d.mode, d.country_code, row.country, row.state, row.city, d.venue || null, d.address || null, d.map_url || null, d.timezone, row.starts, row.ends,
    d.price, d.capacity, d.waitlist_enabled, d.join_url || null, d.cover || null, d.host_type, d.host_ref_id || null, d.host_name, d.host_title || null, d.host_photo || null,
    row.speakers, row.agenda, row.outcomes, row.faq, d.audience || null, d.certificate, d.replay_url || null, d.slides_url || null, d.transcript || null, d.is_featured, d.is_promoted, d.promo_weight, d.status, d.review_note || null,
  ];
  const SET = `title=?, subtitle=?, summary=?, description=?, kind=?, topic=?, language=?, mode=?, country_code=?, country=?, state=?, city=?, venue=?, address=?, map_url=?, timezone=?, starts_at=?, ends_at=?,
    price=?, capacity=?, waitlist_enabled=?, join_url=?, cover=?, host_type=?, host_ref_id=?, host_name=?, host_title=?, host_photo=?, speakers=?, agenda=?, outcomes=?, faq=?, audience=?, certificate=?,
    replay_url=?, slides_url=?, transcript=?, is_featured=?, is_promoted=?, promo_weight=?, status=?, review_note=?`;
  let id = d.id ?? 0;
  if (id) {
    const cur = await one<{ slug: string; status: string }>("SELECT slug, status FROM webinars WHERE id = ?", [id]);
    if (!cur) return fail("That webinar no longer exists.");
    await exec(`UPDATE webinars SET ${SET} WHERE id = ?`, [...base, id]);
    // Capacity raised → let the waiting list in.
    const promoted = await transaction((conn) => promoteWaitlist(conn, id));
    await notifyPromoted(id, promoted);
    bust(cur.slug);
    return ok("Saved.", { id });
  }
  const slug = await uniqueSlug(makeSlug(d.title));
  const r = await exec(`INSERT INTO webinars SET slug = ?, ${SET}, proposed_by_role = NULL`, [slug, ...base]);
  id = r.insertId;
  bust(slug);
  return ok("Webinar created.", { id, redirect: `/admin/webinars/${id}` });
}

const statusSchema = z.object({ id: z.coerce.number().int().positive(), status: z.enum(["draft", "published", "cancelled", "rejected"]), note: z.string().trim().max(400).optional().default("") });
export async function setWebinarStatusAction(_p: WebinarActionResult, fd: FormData): Promise<WebinarActionResult> {
  await requirePermission("academy", "edit");
  const parsed = statusSchema.safeParse(formObj(fd));
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const { id, status, note } = parsed.data;
  const w = await one<{ slug: string; title: string; status: string }>("SELECT slug, title, status FROM webinars WHERE id = ?", [id]);
  if (!w) return fail("That webinar no longer exists.");
  await exec("UPDATE webinars SET status = ?, review_note = COALESCE(NULLIF(?, ''), review_note) WHERE id = ?", [status, note, id]);
  if (status === "cancelled" && w.status !== "cancelled") {
    const regs = await query<{ name: string; email: string }>("SELECT name, email FROM webinar_registrations WHERE webinar_id = ? AND status IN ('registered','waitlist')", [id]);
    for (const r of regs) {
      await sendEmail({ to: r.email, subject: `Cancelled: ${w.title}`, templateParams: { name: r.name, message: `Hi ${r.name},\n\nWe're sorry, "${w.title}" has been cancelled.${note ? ` ${note}` : ""} If you paid, our team will contact you about a refund.\n\n— Sky Brand` } });
    }
  }
  bust(w.slug);
  return ok(status === "published" ? "Published. It's live on /webinars." : status === "rejected" ? "Proposal declined." : status === "cancelled" ? "Cancelled. Registrants were emailed." : "Moved to drafts.");
}

export async function deleteWebinarAction(_p: WebinarActionResult, fd: FormData): Promise<WebinarActionResult> {
  await requirePermission("academy", "edit");
  const id = Number(fd.get("id"));
  if (!id) return fail("Pick a webinar.");
  const n = await one<{ n: number }>("SELECT COUNT(*) AS n FROM webinar_registrations WHERE webinar_id = ? AND status <> 'cancelled'", [id]);
  if (Number(n?.n) > 0) return fail("It has registrations. Cancel the event instead, so people are told.");
  await exec("DELETE FROM webinar_registrations WHERE webinar_id = ?", [id]);
  await exec("DELETE FROM webinars WHERE id = ?", [id]);
  bust();
  return ok("Deleted.", { redirect: "/admin/webinars" });
}

const regSchema = z.object({ id: z.coerce.number().int().positive(), op: z.enum(["checkin", "undo_checkin", "cancel", "confirm", "mark_paid"]) });
/** Check-in, cancel, move off the waiting list, or mark an offline payment as received. */
export async function setRegistrationAction(_p: WebinarActionResult, fd: FormData): Promise<WebinarActionResult> {
  await requirePermission("academy", "edit");
  const parsed = regSchema.safeParse(formObj(fd));
  if (!parsed.success) return fail("Pick a registration.");
  const { id, op } = parsed.data;
  const r = await one<{ id: number; webinar_id: number; name: string; slug: string; certificate: number; attended: number }>(
    "SELECT r.id, r.webinar_id, r.name, w.slug, w.certificate, r.attended FROM webinar_registrations r JOIN webinars w ON w.id = r.webinar_id WHERE r.id = ?",
    [id],
  );
  if (!r) return fail("Registration not found.");
  let msg = "Done.";
  if (op === "checkin") {
    await exec(
      "UPDATE webinar_registrations SET attended = 1, attended_at = COALESCE(attended_at, UTC_TIMESTAMP()), attend_via = COALESCE(attend_via, 'checkin'), certificate_no = COALESCE(certificate_no, ?) WHERE id = ? AND status = 'registered'",
      [r.certificate ? `SKY-W${r.webinar_id}-${String(r.id).padStart(5, "0")}` : null, id],
    );
    msg = `${r.name} checked in.`;
  } else if (op === "undo_checkin") {
    await exec("UPDATE webinar_registrations SET attended = 0, attended_at = NULL, attend_via = NULL WHERE id = ?", [id]);
    msg = "Check-in undone.";
  } else if (op === "mark_paid") {
    await exec("UPDATE webinar_registrations SET pay_status = 'paid', paid_at = UTC_TIMESTAMP() WHERE id = ? AND pay_status = 'pending'", [id]);
    msg = "Marked as paid.";
  } else if (op === "cancel") {
    const promoted = await transaction(async (conn) => {
      await exec("UPDATE webinar_registrations SET status = 'cancelled' WHERE id = ?", [id], conn);
      return promoteWaitlist(conn, r.webinar_id);
    });
    await notifyPromoted(r.webinar_id, promoted);
    msg = promoted.length ? `Cancelled. ${promoted.length} from the waiting list got the seat.` : "Cancelled.";
  } else {
    await exec("UPDATE webinar_registrations SET status = 'registered' WHERE id = ? AND status = 'waitlist'", [id]);
    msg = `${r.name} moved off the waiting list.`;
  }
  bust(r.slug);
  revalidatePath(`/admin/webinars/${r.webinar_id}`);
  revalidatePath(`/admin/webinars/${r.webinar_id}/checkin`);
  return ok(msg);
}

