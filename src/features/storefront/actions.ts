"use server";

import { storefrontGate } from "@/features/devstudio/gate";
import { z } from "zod";
import { exec, one } from "@/lib/db";
import { allowShared, clientIp } from "@/lib/rateLimit";
import { getSession } from "@/lib/session";
import { parseSettings } from "./types";
import { notifyEnquiry } from "@/features/notifications/events";
import { emitEvent } from "@/features/automation/emit"; // AU

/** Owner switches their storefront design (template). */
export async function changeDesignAction(slug: string, templateSlug: string): Promise<{ ok: boolean; error?: string; name?: string }> {
  const s = await getSession();
  if (!s || s.role !== "entrepreneur") return { ok: false, error: "Sign in to your business account to change the design." };
  const w = await one<{ id: number; user_id: number; settings: string | null }>("SELECT id, user_id, settings FROM user_websites WHERE subdomain = ? LIMIT 1", [slug]);
  if (!w || w.user_id !== s.uid) return { ok: false, error: "Only the owner of this store can change its design." };
  const t = await one<{ id: number; name: string; slug: string }>("SELECT id, name, slug FROM website_templates WHERE slug = ? AND is_active = 1 LIMIT 1", [templateSlug]);
  if (!t) return { ok: false, error: "That design isn't available." };
  const settings = parseSettings(w.settings);
  const gate = await storefrontGate(s.uid, { template: t.slug, currentTemplate: settings.template });
  if (gate) return { ok: false, error: gate };
  settings.template = t.slug;
  delete settings.accent; // an accent picked for the old design rarely suits the new one
  await exec("UPDATE user_websites SET template_id = ?, settings = ?, updated_at = NOW() WHERE id = ?", [t.id, JSON.stringify(settings), w.id]);
  // Tokens customised for the old design (colours, fonts, layouts) don't carry over to the new one.
  try {
    await exec("DELETE FROM sky_storefront_themes WHERE website_id = ?", [w.id]);
  } catch {
    /* sky_storefront_themes not migrated yet */
  }
  return { ok: true, name: t.name };
}

const ENQUIRY_KINDS = ["booking", "table", "prescription", "quote", "demo", "general"] as const;
const enquirySchema = z.object({
  slug: z.string().trim().min(1).max(100),
  kind: z.enum(ENQUIRY_KINDS),
  name: z.string().trim().min(2, "Tell us your name.").max(120),
  phone: z.string().trim().regex(/^[0-9+\s-]{8,15}$/, "Enter a valid phone number."),
  email: z.union([z.literal(""), z.string().trim().email("Enter a valid email.").max(150)]),
  preferredAt: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/, "Pick a valid date.")]),
  quantity: z.string().trim().max(60),
  message: z.string().trim().max(2000),
});

export type EnquiryResult = { ok: true } | { ok: false; error: string };

/** Visitor sends a booking / table reservation / prescription / bulk quote / demo request from a storefront. */
export async function sendStoreEnquiryAction(input: z.input<typeof enquirySchema>): Promise<EnquiryResult> {
  const parsed = enquirySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  const d = parsed.data;
  const ip = await clientIp();
  if (!await allowShared(`enquiry:${ip}`, 10, 60 * 60 * 1000)) return { ok: false, error: "Too many requests from this network — please try again in an hour." };
  const w = await one<{ id: number; user_id: number }>(
    "SELECT w.id, w.user_id FROM user_websites w JOIN eb_vendor_list e ON e.id = w.user_id WHERE w.subdomain = ? AND w.is_published = 1 AND e.is_active = 1 LIMIT 1",
    [d.slug],
  );
  if (!w) return { ok: false, error: "This store isn't taking requests right now." };
  const when = d.preferredAt ? (d.preferredAt.includes("T") ? `${d.preferredAt.replace("T", " ")}:00` : `${d.preferredAt} 10:00:00`) : null;
  const enq = await exec(
    "INSERT INTO sky_store_enquiries (website_id, owner_id, kind, name, phone, email, preferred_at, quantity, message, ip) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [w.id, w.user_id, d.kind, d.name, d.phone, d.email || null, when, d.quantity || null, d.message || null, ip],
  );
  await notifyEnquiry(w.user_id, d.name, d.kind.replace(/[_-]/g, " "), d.message || null);
  await emitEvent("enquiry.created", { enquiryId: enq.insertId, kind: d.kind, name: d.name.split(" ")[0], ownerRole: "entrepreneur", ownerId: w.user_id, websiteId: w.id }, null); // AU
  return { ok: true };
}
