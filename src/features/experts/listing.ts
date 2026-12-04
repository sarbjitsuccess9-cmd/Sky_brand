"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exec, one, transaction } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { saveUpload, UploadError } from "@/lib/storage";
import { slugify } from "@/lib/format";
import { EXPERT_TYPE_KEYS, PLATFORM_KEYS, type ExpertActionResult } from "./types";

// Members list their own consultancy (any category: soap manufacturing, trading, sales, clinics…). Staff approve it.
const ok = (message: string): ExpertActionResult => ({ ok: true, message, ts: Date.now() });
const fail = (message: string): ExpertActionResult => ({ ok: false, message, ts: Date.now() });
const MEMBER_ROLES = ["customer", "entrepreneur", "vendor", "retailer", "network", "franchise"] as const;

const Listing = z.object({
  name: z.string().trim().min(2, "Your name").max(120),
  title: z.string().trim().min(3, "A short title, e.g. “Soap manufacturing consultant”").max(160),
  type: z.enum(EXPERT_TYPE_KEYS as [string, ...string[]]),
  specialty: z.string().trim().min(2, "Your speciality").max(120),
  bio: z.string().trim().min(40, "Tell people a little more about you (40+ characters)").max(2000),
  provides: z.string().trim().min(3, "List what you help with").max(1500),
  languages: z.string().trim().max(160).optional().default(""),
  city: z.string().trim().max(80).optional().default(""),
  years_experience: z.coerce.number().int().min(0).max(60),
  phone: z.string().trim().regex(/^[+\d][\d\s-]{7,18}$/, "A valid phone number"),
  email: z.string().trim().email("A valid email").max(150),
  free_first_session: z.boolean(),
});

export async function applyAsExpertAction(_p: ExpertActionResult, fd: FormData): Promise<ExpertActionResult> {
  const s = await requireRole([...MEMBER_ROLES], "/experts/apply");
  const v = Listing.safeParse({
    name: fd.get("name"),
    title: fd.get("title"),
    type: fd.get("type"),
    specialty: fd.get("specialty"),
    bio: fd.get("bio"),
    provides: fd.get("provides"),
    languages: fd.get("languages") ?? "",
    city: fd.get("city") ?? "",
    years_experience: fd.get("years_experience") ?? 0,
    phone: fd.get("phone"),
    email: fd.get("email"),
    free_first_session: fd.get("free_first_session") === "on",
  });
  if (!v.success) return fail(v.error.issues[0]?.message ?? "Please check the form.");

  const platforms = PLATFORM_KEYS.filter((k) => fd.get(`p_${k}`) === "on").map((k) => ({
    platform: k,
    price: Number(fd.get(`price_${k}`) ?? 0),
    details: String(fd.get(`details_${k}`) ?? "").trim().slice(0, 255) || null,
  }));
  if (!platforms.length) return fail("Pick at least one way to meet — Zoom, face to face, call or chat.");
  if (platforms.some((p) => !Number.isFinite(p.price) || p.price < 0 || p.price > 100000)) return fail("Hourly prices must be between ₹0 and ₹1,00,000.");
  if (platforms.some((p) => p.platform === "in_person" && !p.details)) return fail("Add the city or address for face-to-face meetings.");

  let photo: string | null = null;
  try {
    photo = await saveUpload(fd.get("photo") as File | null, "experts");
  } catch (e) {
    if (e instanceof UploadError) return fail(e.message);
    throw e;
  }
  const provides = JSON.stringify(v.data.provides.split(/\r?\n|,/).map((x) => x.trim()).filter(Boolean).slice(0, 12));
  const existing = await one<{ id: number; photo: string | null }>("SELECT id, photo FROM consultants WHERE owner_role = ? AND owner_id = ? ORDER BY id DESC LIMIT 1", [s.role, s.uid]);

  await transaction(async (conn) => {
    let id = existing?.id;
    const values = [
      v.data.name,
      v.data.title,
      v.data.type,
      v.data.specialty,
      v.data.bio,
      provides,
      v.data.languages || null,
      v.data.city || null,
      v.data.years_experience,
      v.data.phone,
      v.data.email,
      v.data.free_first_session ? 1 : 0,
      photo ?? existing?.photo ?? null,
    ];
    if (id) {
      // Edits go back to review (the profile is hidden until approved again).
      await exec(
        `UPDATE consultants SET name = ?, title = ?, type = ?, specialty = ?, bio = ?, provides = ?, languages = ?, city = ?, years_experience = ?,
           phone = ?, email = ?, free_first_session = ?, photo = ?, listing_status = 'pending', is_active = 0, review_note = NULL WHERE id = ?`,
        [...values, id],
        conn,
      );
      await exec("DELETE FROM consultant_platforms WHERE consultant_id = ?", [id], conn);
    } else {
      const slug = `${slugify(v.data.name).slice(0, 90) || "expert"}-${randomBytes(3).toString("hex")}`;
      const r = await exec(
        `INSERT INTO consultants (name, title, type, specialty, bio, provides, languages, city, years_experience, phone, email, free_first_session, photo,
           slug, rating, sessions_done, is_active, sort_order, listing_status, owner_role, owner_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, 500, 'pending', ?, ?)`,
        [...values, slug, s.role, s.uid],
        conn,
      );
      id = r.insertId;
    }
    for (const p of platforms) {
      await exec("INSERT INTO consultant_platforms (consultant_id, platform, price_per_hour, details, is_active) VALUES (?, ?, ?, ?, 1)", [id, p.platform, p.price, p.details], conn);
    }
  });
  revalidatePath("/experts/apply");
  return ok(existing ? "Changes sent for review — we'll re-publish your profile within a working day." : "Application received! Our experts desk reviews it within one working day.");
}

/* ── Staff review ──────────────────────────────────────────────────────────────────── */
export async function reviewListingAction(_p: ExpertActionResult, fd: FormData): Promise<ExpertActionResult> {
  await requireRole("admin");
  const id = Number(fd.get("id"));
  const decision = String(fd.get("decision"));
  const note = String(fd.get("note") ?? "").trim().slice(0, 500) || null;
  if (!id || !["approve", "reject"].includes(decision)) return fail("Choose approve or reject.");
  if (decision === "reject" && !note) return fail("Tell the applicant what to fix.");
  const r = await exec(
    "UPDATE consultants SET listing_status = ?, is_active = ?, review_note = ? WHERE id = ? AND listing_status = 'pending'",
    [decision === "approve" ? "approved" : "rejected", decision === "approve" ? 1 : 0, note, id],
  );
  revalidatePath("/admin/experts");
  revalidatePath("/experts");
  return r.affectedRows ? ok(decision === "approve" ? "Approved — the profile is live on /experts." : "Rejected — the applicant sees your note.") : fail("Already reviewed.");
}
