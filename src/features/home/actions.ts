"use server";

import { allowShared, clientIp } from "@/lib/rateLimit";
import { captureLeadSafe } from "@/features/leads/core"; // LD
import { z } from "zod";
import { exec } from "@/lib/db";
import { field } from "@/lib/utils";

export type LeadState = { ok?: boolean; error?: string; fields?: Record<string, string> } | undefined;

const INTERESTS = ["seller", "distributor", "franchise", "white_label", "affiliate", "investor", "support", "other"] as const;

const schema = z.object({
  name: z.string().min(2, "Tell us your name.").max(120),
  email: z.email("Enter a valid email address."),
  phone: z.string().regex(/^[0-9+\s-]{8,15}$/, "Enter a valid phone number.").or(z.literal("")),
  company: z.string().max(160),
  interest: z.enum(INTERESTS),
  message: z.string().max(2000),
});

/** /partner enquiry form → partner_leads (worked in Admin → Leads). */
export async function partnerLeadAction(_prev: LeadState, fd: FormData): Promise<LeadState> {
  if (!(await allowShared(`partner-lead:${await clientIp()}`, 6, 3600_000))) return { error: "That's a lot of requests from one place. Please try again in a little while." } as LeadState;
  const raw = {
    name: field(fd, "name"),
    email: field(fd, "email").toLowerCase(),
    phone: field(fd, "phone"),
    company: field(fd, "company"),
    interest: field(fd, "interest") || "other",
    message: field(fd, "message"),
  };
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message, fields: raw };
  const d = parsed.data;
  const ins = await exec("INSERT INTO partner_leads (name, email, phone, company, interest, message) VALUES (?, ?, ?, ?, ?, ?)", [
    d.name,
    d.email,
    d.phone || null,
    d.company || null,
    d.interest,
    d.message || null,
  ]);
  await captureLeadSafe({ source: d.interest === "seller" ? "become_seller" : "partner_form", sourceRef: `partner_leads:${ins.insertId}`, interest: d.interest, name: d.name, email: d.email, phone: d.phone, company: d.company, message: d.message }); // LD
  return { ok: true };
}
