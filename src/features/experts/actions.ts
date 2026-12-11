"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exec, one, transaction } from "@/lib/db";
import { getSession } from "@/lib/session";
import { freeKey, freeSessionStatus } from "./queries";
import { BOOKING_STATUSES, PLATFORM_KEYS, type ExpertActionResult } from "./types";
import { requirePermission } from "@/features/admin/access";

const ok = (message: string): ExpertActionResult => ({ ok: true, message, ts: Date.now() });
const fail = (message: string): ExpertActionResult => ({ ok: false, message, ts: Date.now() });

const FREE_MAX_MIN = 60;

const bookingSchema = z.object({
  slug: z.string().trim().min(1).max(120),
  platform: z.enum(PLATFORM_KEYS as [string, ...string[]], { message: "Choose how you'd like to meet." }),
  scheduled_at: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/, "Pick a date and time."),
  duration_min: z.coerce.number().refine((n) => [30, 60, 90].includes(n), "Choose 30, 60 or 90 minutes."),
  topic: z.string().trim().min(3, "Tell the expert what you need help with.").max(200),
  notes: z.string().trim().max(1000).optional().default(""),
  phone: z
    .string()
    .trim()
    .max(20)
    .optional()
    .default("")
    .refine((v) => !v || /^\+?[0-9 ]{7,16}$/.test(v), "Enter a phone number with 7–15 digits."),
  use_free: z.string().optional(),
});

/** Book a session with an expert. Any signed-in person (except staff) can book; the first one may be free. */
export async function bookExpertAction(_prev: ExpertActionResult, fd: FormData): Promise<ExpertActionResult> {
  const s = await getSession();
  if (!s) return fail("Log in to book a session.");
  if (s.role === "admin") return fail("Staff accounts can't book sessions — use a member account.");

  const parsed = bookingSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the form and try again.");
  const d = parsed.data;

  // datetime-local has no zone; experts work in IST, so read the picked wall-clock time as IST.
  const local = d.scheduled_at.slice(0, 16);
  const start = new Date(`${local}:00+05:30`);
  if (Number.isNaN(start.getTime())) return fail("Pick a date and time.");
  if (start.getTime() < Date.now() + 2 * 3_600_000) return fail("Pick a time at least 2 hours from now.");
  if (start.getTime() > Date.now() + 60 * 86_400_000) return fail("Sessions can be booked up to 60 days ahead.");
  const startMin = Number(local.slice(11, 13)) * 60 + Number(local.slice(14, 16));
  if (startMin < 9 * 60 || startMin + d.duration_min > 21 * 60) return fail("Experts are available 9 AM – 9 PM (IST). Pick a time that ends by 9 PM.");

  const startSql = `${local.replace("T", " ")}:00`;
  const endSql = new Date(start.getTime() + d.duration_min * 60_000 + 5.5 * 3_600_000).toISOString().slice(0, 19).replace("T", " ");

  try {
    const result = await transaction(async (conn) => {
      // Lock the expert row so two people can't grab the same slot at once.
      const c = await one<{ id: number; name: string; free_first_session: number }>(
        "SELECT id, name, free_first_session FROM consultants WHERE slug = ? AND is_active = 1 FOR UPDATE",
        [d.slug],
        conn,
      );
      if (!c) return fail("This expert isn't taking bookings right now.");
      const plat = await one<{ price_per_hour: number | string }>(
        "SELECT price_per_hour FROM consultant_platforms WHERE consultant_id = ? AND platform = ? AND is_active = 1",
        [c.id, d.platform],
        conn,
      );
      if (!plat) return fail("This expert doesn't meet on that platform — choose another.");
      const clash = await one(
        `SELECT id FROM consultant_bookings WHERE consultant_id = ? AND status IN ('requested','confirmed')
         AND scheduled_at < ? AND DATE_ADD(scheduled_at, INTERVAL duration_min MINUTE) > ? LIMIT 1`,
        [c.id, endSql, startSql],
        conn,
      );
      if (clash) return fail(`${c.name} is already booked then — try another time.`);

      let isFree = false;
      if (d.use_free === "1" || d.use_free === "on") {
        if (!c.free_first_session) return fail(`${c.name} doesn't offer a free first session.`);
        const st = await freeSessionStatus(s, conn);
        if (!st.eligible) return fail(st.reason === "used" ? "You've already used your free first session." : "Your free first session window has ended.");
        if (d.duration_min > FREE_MAX_MIN) return fail(`Your free session can be up to ${FREE_MAX_MIN} minutes.`);
        isFree = true;
      }
      const price = isFree ? 0 : Math.round((Number(plat.price_per_hour) * d.duration_min) / 60);
      await exec(
        `INSERT INTO consultant_bookings
          (user_role, user_id, user_name, user_email, contact_phone, consultant_id, platform, scheduled_at, duration_min, topic, notes, price_quoted, is_free, free_key, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'requested')`,
        [s.role, s.uid, s.name || null, s.email || null, d.phone || null, c.id, d.platform, startSql, d.duration_min, d.topic, d.notes || null, price, isFree ? 1 : 0, isFree ? freeKey(s) : null],
        conn,
      );
      return ok(isFree ? `Booked — your first session with ${c.name} is on us.` : `Requested — ${c.name}'s team will confirm shortly.`);
    });
    revalidatePath("/experts", "layout");
    revalidatePath("/admin/experts");
    return result;
  } catch (err) {
    if ((err as { code?: string }).code === "ER_DUP_ENTRY") return fail("You've already used your free first session.");
    throw err;
  }
}

/** Cancel one of my upcoming bookings. A cancelled free session gives the free session back. */
export async function cancelMyBookingAction(_prev: ExpertActionResult, fd: FormData): Promise<ExpertActionResult> {
  const s = await getSession();
  if (!s) return fail("Log in first.");
  const id = Number(fd.get("id"));
  if (!Number.isInteger(id) || id <= 0) return fail("Booking not found.");
  const r = await exec(
    "UPDATE consultant_bookings SET status = 'cancelled', free_key = NULL WHERE id = ? AND user_role = ? AND user_id = ? AND status IN ('requested','confirmed')",
    [id, s.role, s.uid],
  );
  if (!r.affectedRows) return fail("This booking can't be cancelled.");
  revalidatePath("/experts", "layout");
  revalidatePath("/admin/experts");
  return ok("Booking cancelled.");
}

/* ── Admin ──────────────────────────────────────────────────────────────────────────────── */

const guard = () => requirePermission("experts", "edit");
const done = (message: string) => {
  revalidatePath("/admin/experts");
  revalidatePath("/experts", "layout");
  return ok(message);
};

export async function adminUpdateBookingAction(_prev: ExpertActionResult, fd: FormData): Promise<ExpertActionResult> {
  await guard();
  const p = z
    .object({ id: z.coerce.number().int().positive(), status: z.enum(BOOKING_STATUSES), staff_note: z.string().trim().max(500).optional().default("") })
    .safeParse(Object.fromEntries(fd));
  if (!p.success) return fail("Choose a valid status.");
  const { id, status, staff_note } = p.data;
  // Cancelling frees the person's free first session again (free_key is what makes it single-use).
  const r = await exec(
    `UPDATE consultant_bookings SET status = ?, staff_note = ?, free_key = IF(? = 'cancelled', NULL, free_key) WHERE id = ?`,
    [status, staff_note || null, status, id],
  );
  if (!r.affectedRows) return fail("Booking not found.");
  if (status === "done") await exec("UPDATE consultants c JOIN consultant_bookings b ON b.consultant_id = c.id SET c.sessions_done = c.sessions_done + 1 WHERE b.id = ?", [id]);
  return done(`Booking marked ${status}.`);
}

export async function adminToggleExpertAction(_prev: ExpertActionResult, fd: FormData): Promise<ExpertActionResult> {
  await guard();
  const id = Number(fd.get("id"));
  const flag = String(fd.get("flag"));
  if (!Number.isInteger(id) || !["is_active", "free_first_session"].includes(flag)) return fail("Unknown setting.");
  const r = await exec(`UPDATE consultants SET ${flag === "is_active" ? "is_active" : "free_first_session"} = 1 - ${flag === "is_active" ? "is_active" : "free_first_session"} WHERE id = ?`, [id]);
  if (!r.affectedRows) return fail("Expert not found.");
  return done(flag === "is_active" ? "Visibility updated." : "Free first session updated.");
}

export async function adminSavePlatformsAction(_prev: ExpertActionResult, fd: FormData): Promise<ExpertActionResult> {
  await guard();
  const id = Number(fd.get("id"));
  if (!Number.isInteger(id) || id <= 0) return fail("Expert not found.");
  const exists = await one("SELECT id FROM consultants WHERE id = ?", [id]);
  if (!exists) return fail("Expert not found.");
  for (const p of PLATFORM_KEYS) {
    const raw = String(fd.get(`price_${p}`) ?? "").trim();
    const active = fd.get(`active_${p}`) === "on" || fd.get(`active_${p}`) === "1";
    const details = String(fd.get(`details_${p}`) ?? "").trim().slice(0, 255) || null;
    if (!raw && !active) {
      await exec("UPDATE consultant_platforms SET is_active = 0 WHERE consultant_id = ? AND platform = ?", [id, p]);
      continue;
    }
    const price = Number(raw);
    if (!Number.isFinite(price) || price < 0 || price > 500000) return fail(`Enter a valid hourly price for ${p.replace("_", " ")}.`);
    await exec(
      `INSERT INTO consultant_platforms (consultant_id, platform, price_per_hour, details, is_active) VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE price_per_hour = VALUES(price_per_hour), details = VALUES(details), is_active = VALUES(is_active)`,
      [id, p, Math.round(price), details, active ? 1 : 0],
    );
  }
  return done("Prices saved.");
}

export async function adminSaveFreeWindowAction(_prev: ExpertActionResult, fd: FormData): Promise<ExpertActionResult> {
  await guard();
  const days = Number(fd.get("days"));
  if (!Number.isInteger(days) || days < 0 || days > 365) return fail("Enter 0 to 365 days.");
  await exec("INSERT INTO settings (`key`, `value`) VALUES ('free_consult_days', ?) ON DUPLICATE KEY UPDATE `value` = VALUES(`value`)", [String(days)]);
  return done(days ? `New members get a free first session for ${days} days.` : "Free first sessions are off.");
}
