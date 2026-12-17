"use server";

import { allowShared, clientIp } from "@/lib/rateLimit";
import { captureLeadSafe } from "@/features/leads/core"; // LD
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exec, one } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/password";
import { createSession, getSession } from "@/lib/session";
import { checkPassword } from "@/lib/passwordPolicy";
import { revokeSessionsFor } from "@/lib/sessionRevoke";
import { field } from "@/lib/utils";
import { idSlug } from "@/lib/format";
import type { ProductCardData } from "@/features/catalog/queries";
import { hasPurchased, hasReviewed, productsByIds } from "./queries";

export type FormState = { ok?: boolean; error?: string; message?: string } | undefined;

/* ── Reviews ──────────────────────────────────────────────────────────────────────────── */
export async function submitReviewAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const session = await getSession();
  if (!session || session.role !== "customer") return { error: "Sign in with your shopping account to write a review." };
  const productId = Number(field(fd, "productId"));
  const rating = Number(field(fd, "rating"));
  const title = field(fd, "title").slice(0, 200);
  const review = field(fd, "review");
  if (!productId) return { error: "Product not found." };
  if (!(rating >= 1 && rating <= 5)) return { error: "Choose a star rating from 1 to 5." };
  if (review.length < 10) return { error: "Tell other shoppers a little more — at least 10 characters." };
  if (await hasReviewed(session.uid, productId)) return { error: "You've already reviewed this product. Thank you!" };
  const product = await one<{ id: number; name: string }>("SELECT id, name FROM product_list WHERE id = ? AND delete_flag = 0", [productId]);
  if (!product) return { error: "Product not found." };
  const verified = await hasPurchased(session.uid, productId);
  await exec(
    "INSERT INTO product_reviews (product_id, user_id, name, email, rating, title, review, verified_purchase, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)",
    [productId, session.uid, session.name || "Sky shopper", session.email, rating, title || null, review.slice(0, 2000), verified ? 1 : 0],
  );
  revalidatePath(`/shop/p/${idSlug(product.id, product.name)}`);
  return { ok: true, message: verified ? "Thanks! Your verified review is live." : "Thanks! Your review is live." };
}

/* ── Wishlist (ids live in the browser) ──────────────────────────────────────────────── */
export async function wishlistProductsAction(ids: number[]): Promise<ProductCardData[]> {
  return productsByIds(Array.isArray(ids) ? ids.map(Number) : []);
}

/* ── Support contact form → partner_leads (interest 'support') ───────────────────────── */
const contactSchema = z.object({
  name: z.string().min(2, "Enter your name.").max(120),
  email: z.email("Enter a valid email."),
  phone: z.string().max(20).optional(),
  message: z.string().min(10, "Tell us a little more so we can help — at least 10 characters.").max(3000),
});
export async function supportContactAction(_prev: FormState, fd: FormData): Promise<FormState> {
  if (!(await allowShared(`support-contact:${await clientIp()}`, 6, 3600_000))) return { error: "Too many messages from this connection. Please try again in a little while." };
  const raw = { name: field(fd, "name"), email: field(fd, "email"), phone: field(fd, "phone"), message: field(fd, "message") };
  const p = contactSchema.safeParse(raw);
  if (!p.success) return { error: p.error.issues[0]?.message };
  const topic = field(fd, "topic");
  const order = field(fd, "order");
  const message = [topic && `Topic: ${topic}`, order && `Order: ${order}`, p.data.message].filter(Boolean).join("\n");
  const ins = await exec("INSERT INTO partner_leads (name, email, phone, interest, message) VALUES (?, ?, ?, 'support', ?)", [
    p.data.name,
    p.data.email.toLowerCase(),
    p.data.phone || null,
    message,
  ]);
  await captureLeadSafe({ source: "contact_form", sourceRef: `partner_leads:${ins.insertId}`, interest: "support", name: p.data.name, email: p.data.email, phone: p.data.phone, message }); // LD
  return { ok: true, message: "Got it — a real person will reply within 2 hours (9 am – 9 pm IST)." };
}

/* ── Account profile ──────────────────────────────────────────────────────────────────── */
const profileSchema = z.object({
  firstname: z.string().min(1, "Enter your first name.").max(60),
  lastname: z.string().max(60),
  contact: z.string().regex(/^[0-9+\s-]{8,15}$/, "Enter a valid mobile number.").or(z.literal("")),
  gender: z.enum(["", "Male", "Female", "Other"]),
  address: z.string().max(400),
});
export async function updateProfileAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const session = await getSession();
  if (!session || session.role !== "customer") return { error: "Please sign in again." };
  const p = profileSchema.safeParse({
    firstname: field(fd, "firstname"),
    lastname: field(fd, "lastname"),
    contact: field(fd, "contact"),
    gender: field(fd, "gender"),
    address: field(fd, "address"),
  });
  if (!p.success) return { error: p.error.issues[0]?.message };
  const d = p.data;
  await exec("UPDATE client_list SET firstname = ?, lastname = ?, contact = ?, gender = ?, address = ?, date_updated = NOW() WHERE id = ?", [
    d.firstname,
    d.lastname,
    d.contact,
    d.gender,
    d.address,
    session.uid,
  ]);
  await createSession({ ...session, name: `${d.firstname} ${d.lastname}`.trim() });
  revalidatePath("/account", "layout");
  return { ok: true, message: "Profile saved." };
}

export async function changePasswordAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const session = await getSession();
  if (!session || session.role !== "customer") return { error: "Please sign in again." };
  const current = field(fd, "current");
  const next = field(fd, "next");
  if (next !== field(fd, "confirm")) return { error: "The new passwords don't match." };
  const row = await one<{ password: string; google_id: string | null }>("SELECT password, google_id FROM client_list WHERE id = ?", [session.uid]);
  if (!row) return { error: "Account not found." };
  const v = await verifyPassword(current, row.password);
  if (!v.ok) return { error: row.google_id ? "You signed up with Google — use 'Forgot password' to set one, or keep using Google." : "Your current password is incorrect." };
  const bad = await checkPassword(next, { email: session.email, name: session.name });
  if (bad) return { error: bad };
  await exec("UPDATE client_list SET password = ?, date_updated = NOW() WHERE id = ?", [await hashPassword(next), session.uid]);
  await revokeSessionsFor("customer", session.uid, { reason: "Password changed", keepNewest: true });
  await createSession({ uid: session.uid, role: "customer", name: session.name, email: session.email });
  return { ok: true, message: "Password updated. Other devices were signed out." };
}
