"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { one, exec } from "@/lib/db";
import { allowShared, clientIp } from "@/lib/rateLimit";
import { getSession } from "@/lib/session";
import { notifyStaff, notifyTemplate } from "@/features/notifications/notify";
import { redactContacts } from "@/features/privacy/redact";
import { createEnquiry } from "./enquiryAdapter";
import { refreshRating } from "./lifecycle";
import { getProByCode } from "./queries";
import { proNumber } from "./settings";

// Public side of the partner network: "Ask this professional" (an anonymised enquiry — the professional only sees a first name until they pick it),
// reviews and complaints from clients who actually had a case. Nothing here reveals a professional's phone or e-mail.

export type PublicState = { ok?: boolean; error?: string; message?: string } | undefined;

const Ask = z.object({
  name: z.string().trim().min(2, "Tell us your first name.").max(60),
  need: z.string().trim().min(15, "Write a line or two about what you need.").max(1500),
  category: z.string().trim().regex(/^[a-z0-9_]{2,40}$/, "Choose what you need help with."),
  city: z.string().trim().max(80).optional().default(""),
  state: z.string().trim().max(80).optional().default(""),
  budget: z.enum(["", "under_5k", "5k_25k", "25k_1l", "1l_5l", "above_5l"]).optional().default(""),
  urgency: z.enum(["", "now", "this_week", "this_month", "exploring"]).optional().default(""),
  phone: z.string().trim().max(20).optional().default(""),
  email: z.string().trim().max(160).optional().default(""),
});

export async function askProAction(_p: PublicState, fd: FormData): Promise<PublicState> {
  const code = String(fd.get("code") ?? "");
  const pro = code ? await getProByCode(code) : null;
  if (code && (!pro || pro.status !== "verified")) return { error: "That professional isn't taking enquiries right now." };
  const v = Ask.safeParse(Object.fromEntries(["name", "need", "category", "city", "state", "budget", "urgency", "phone", "email"].map((k) => [k, String(fd.get(k) ?? "")])));
  if (!v.success) return { error: v.error.issues[0]?.message ?? "Please check the form." };
  const max = await proNumber("ask_per_ip_hour", 5);
  if (!await allowShared(`pro-ask:${await clientIp()}`, max, 60 * 60_000)) return { error: "You've sent a few enquiries already — please wait a little before sending another." };
  const s = await getSession();
  const owner = s && ["customer", "entrepreneur", "vendor", "retailer", "network", "franchise"].includes(s.role) ? { role: s.role, id: s.uid } : null;
  if (!owner && !v.data.phone && !v.data.email) return { error: "Add a phone number or e-mail so Sky can reach you. The professional never sees it." };
  let e: { id: number; code: string };
  try {
    e = await createEnquiry({
      category: v.data.category, need: v.data.need, firstName: v.data.name, fullName: v.data.name, phone: v.data.phone || null, email: v.data.email || null,
      city: v.data.city || null, state: v.data.state || null, budgetBand: v.data.budget || null, urgency: v.data.urgency || null,
      ownerRole: owner?.role ?? null, ownerId: owner?.id ?? null, source: "pro_enquiry", sourceRef: pro ? `pro:${pro.public_code}` : null, directProId: pro?.id ?? null,
    });
  } catch (err) {
    return { error: err instanceof Error ? err.message : "We couldn't send that. Please try again." };
  }
  return { ok: true, message: `Thank you, ${v.data.name.split(" ")[0]}. We've passed your enquiry (${e.code}) to ${pro ? "them" : "professionals who fit"}. They only see your first name and what you need until they pick it up — then a recorded chat opens.` };
}

/** Review: only the client of a closed (won/closed) case, once, inside the review window. */
export async function reviewProAction(_p: PublicState, fd: FormData): Promise<PublicState> {
  const s = await getSession();
  if (!s) return { error: "Sign in to review." };
  const rating = Number(fd.get("rating"));
  if (!(rating >= 1 && rating <= 5)) return { error: "Pick a rating from 1 to 5." };
  const c = await one<{ id: number; pro_id: number; closed_at: string | null }>(
    `SELECT c.id, c.pro_id, c.closed_at FROM sky_pro_cases c JOIN sky_pros p ON p.id = c.pro_id
     WHERE c.id = ? AND c.client_role = ? AND c.client_id = ? AND c.status IN ('won','closed')`, [Number(fd.get("case_id")), s.role, s.uid]);
  if (!c) return { error: "You can review a professional after they have closed a case for you." };
  const win = await proNumber("review_window_days", 60);
  if (c.closed_at && Date.now() - new Date(c.closed_at.replace(" ", "T")).getTime() > win * 86_400_000) return { error: "The review window for this case has closed." };
  const body = redactContacts(String(fd.get("body") ?? "").trim().slice(0, 1000)).text;
  const name = s.name.split(/\s+/)[0]!.slice(0, 40);
  try {
    await exec("INSERT INTO sky_pro_reviews (pro_id, case_id, reviewer_role, reviewer_id, reviewer_name, rating, body) VALUES (?, ?, ?, ?, ?, ?, ?)", [c.pro_id, c.id, s.role, s.uid, name, rating, body || null]);
  } catch (e) {
    if ((e as { code?: string }).code === "ER_DUP_ENTRY") return { error: "You've already reviewed this case." };
    throw e;
  }
  await refreshRating(c.pro_id);
  await notifyTemplate("pro.review", { role: "pro", id: c.pro_id }, { rating, preview: body.slice(0, 120) || "No comment" });
  revalidatePath("/pros", "layout");
  return { ok: true, message: "Thanks — your review is live." };
}

export async function complainAboutProAction(_p: PublicState, fd: FormData): Promise<PublicState> {
  const s = await getSession();
  if (!s) return { error: "Sign in to report a problem." };
  const body = redactContacts(String(fd.get("body") ?? "").trim().slice(0, 1500)).text;
  if (body.length < 15) return { error: "Tell us what happened in a line or two." };
  const c = await one<{ id: number; pro_id: number }>("SELECT id, pro_id FROM sky_pro_cases WHERE id = ? AND client_role = ? AND client_id = ?", [Number(fd.get("case_id")), s.role, s.uid]);
  if (!c) return { error: "You can report a professional you've worked with." };
  if (!await allowShared(`pro-complain:${s.role}:${s.uid}`, 5, 24 * 60 * 60_000)) return { error: "You've reported a few already — our team is looking at them." };
  await exec("INSERT INTO sky_pro_complaints (pro_id, case_id, from_role, from_id, body) VALUES (?, ?, ?, ?, ?)", [c.pro_id, c.id, s.role, s.uid, body]);
  await notifyStaff({ topic: "general", title: "Complaint about a professional", body: body.slice(0, 140), link: "/admin/pros?tab=complaints" });
  return { ok: true, message: "We've received it. Our team will look into it and write back." };
}

