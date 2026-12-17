"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exec, one } from "@/lib/db";
import { publicChanged } from "@/lib/publicCache";
import { requirePermission } from "@/features/admin/access";
import { deleteAllSamples, setSamplesVisible } from "./samples";

// Staff-only server actions for Admin → SEO & content → Sample content / Testimonials. Each starts with requirePermission and validates with zod.
const str = (max: number) => z.string().trim().max(max);
const opt = (max: number) => str(max).optional().transform((v) => (v ? v : null));
const refresh = () => {
  publicChanged("site");
  revalidatePath("/stores");
  revalidatePath("/business/[slug]", "page");
  revalidatePath("/admin/seo/samples");
  revalidatePath("/admin/seo/testimonials");
};

export async function setSamplesVisibleAction(fd: FormData) {
  const s = await requirePermission("settings", "edit");
  await setSamplesVisible(fd.get("visible") === "1", s.uid);
  refresh();
}

export async function deleteAllSamplesAction(fd: FormData) {
  await requirePermission("settings", "delete");
  if (String(fd.get("confirm") ?? "").trim() !== "DELETE SAMPLES") return; // typed confirmation
  await deleteAllSamples();
  refresh();
}

const TSchema = z.object({
  id: z.coerce.number().int().min(0).default(0),
  name: str(120).min(2),
  role_title: opt(160), company: opt(160), city: opt(80),
  audience: z.enum(["any", "entrepreneur", "seller", "buyer", "b2b", "partner"]).default("any"),
  quote: str(1200).min(10),
  rating: z.coerce.number().int().min(0).max(5).optional().transform((v) => (v ? v : null)),
  photo: opt(255),
  consent_given: z.literal("1", { message: "Tick the consent box: a testimonial may only be published with the person's permission." }),
  consent_at: str(10).regex(/^\d{4}-\d{2}-\d{2}$/, "Enter the date the person gave consent"),
  consent_note: opt(300),
  show_on: z.array(z.enum(["home", "you", "business", "store"])).default([]),
  business_slug: opt(80),
  status: z.enum(["draft", "published", "hidden"]).default("draft"),
  sort_order: z.coerce.number().int().min(-1000).max(1000).default(0),
  review_ref_id: z.coerce.number().int().min(0).optional().transform((v) => (v ? v : null)),
});

export async function saveTestimonialAction(fd: FormData) {
  const s = await requirePermission("seo", "edit");
  const raw = Object.fromEntries(fd.entries());
  const parsed = TSchema.parse({ ...raw, show_on: fd.getAll("show_on") });
  let { name, quote, rating } = parsed;
  let refType: string | null = null;
  let refId: number | null = null;
  // Promote from a real review: the text/rating/name come from the review itself, never typed in.
  if (parsed.review_ref_id) {
    const r = await one<{ name: string; rating: number; review: string }>("SELECT name, rating, review FROM product_reviews WHERE id = ? AND status = 1", [parsed.review_ref_id]);
    if (!r) throw new Error("That review does not exist or is not published.");
    name = parsed.name || r.name; quote = r.review; rating = Number(r.rating); refType = "product_review"; refId = parsed.review_ref_id;
  }
  const cols = [name, parsed.role_title, parsed.company, parsed.city, parsed.audience, quote, rating, parsed.photo, refType ? "review" : "staff", refType, refId, parsed.consent_at, parsed.consent_note, parsed.show_on.join(",") || "home,you,business", parsed.business_slug, parsed.status, parsed.sort_order];
  if (parsed.id) {
    await exec("UPDATE sky_testimonials SET name=?, role_title=?, company=?, city=?, audience=?, quote=?, rating=?, photo=?, source=?, review_ref_type=?, review_ref_id=?, consent_given=1, consent_at=?, consent_note=?, show_on=?, business_slug=?, status=?, sort_order=? WHERE id=?", [...cols, parsed.id]);
  } else {
    await exec("INSERT INTO sky_testimonials (name, role_title, company, city, audience, quote, rating, photo, source, review_ref_type, review_ref_id, consent_given, consent_at, consent_note, show_on, business_slug, status, sort_order, created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,1,?,?,?,?,?,?,?)", [...cols, s.uid]);
  }
  refresh();
}

export async function setTestimonialStatusAction(fd: FormData) {
  await requirePermission("seo", "edit");
  const id = Number(fd.get("id"));
  const status = z.enum(["draft", "published", "hidden"]).parse(fd.get("status"));
  await exec("UPDATE sky_testimonials SET status = ? WHERE id = ?", [status, id]);
  refresh();
}

export async function deleteTestimonialAction(fd: FormData) {
  await requirePermission("seo", "delete");
  await exec("DELETE FROM sky_testimonials WHERE id = ?", [Number(fd.get("id"))]);
  refresh();
}

export async function saveRatingMinAction(fd: FormData) {
  await requirePermission("seo", "edit");
  const n = z.coerce.number().int().min(3).max(1000).parse(fd.get("min"));
  await exec("INSERT INTO sky_content_settings (k, v) VALUES ('rating_min_count', ?) ON DUPLICATE KEY UPDATE v = VALUES(v)", [String(n)]);
  refresh();
}
