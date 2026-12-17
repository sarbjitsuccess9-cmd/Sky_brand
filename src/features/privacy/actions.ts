"use server";

import { z } from "zod";
import { exec, one } from "@/lib/db";
import { allowShared, clientIp } from "@/lib/rateLimit";
import { getSession } from "@/lib/session";
import { isBusinessRole } from "./contact";
import { nameOf, phoneOf } from "./parties";
import { getPrefs, savePrefs, type Visibility } from "./prefs";
import { openBusinessThread, postSkyNotice } from "@/features/messaging/service";
import { emitEvent } from "@/features/automation/emit"; // AU

type Result = { ok: boolean; error?: string; message?: string; needLogin?: boolean; phone?: string };

// ── My privacy settings (any business account) ──────────────────────────────────────────────
const PrefsIn = z.object({
  directory_visibility: z.enum(["public", "members_only", "hidden"]),
  public_contact: z.boolean(),
  allow_downline_contact: z.boolean(),
  urgent_calls: z.boolean(),
});

export async function savePrivacyAction(input: z.input<typeof PrefsIn>): Promise<Result> {
  const s = await getSession();
  if (!s || !isBusinessRole(s.role)) return { ok: false, error: "Sign in to your business first." };
  const v = PrefsIn.safeParse(input);
  if (!v.success) return { ok: false, error: "Please check your choices." };
  await savePrefs(s.role, s.uid, { ...v.data, directory_visibility: v.data.directory_visibility as Visibility });
  return { ok: true, message: "Privacy settings saved." };
}

// ── Customer "URGENT call" ──────────────────────────────────────────────────────────────────
const UrgentIn = z.object({
  targetRole: z.enum(["entrepreneur", "vendor", "retailer", "network", "franchise"]),
  targetId: z.coerce.number().int().positive(),
  reason: z.string().trim().min(12, "Tell us what's urgent (at least a few words).").max(300),
  mode: z.enum(["reveal", "callback"]),
  phone: z.string().trim().regex(/^[0-9+\s-]{8,15}$/, "Enter a valid phone number.").optional(),
  context: z.string().trim().max(80).optional(),
});

/**
 * A signed-in customer states why it is urgent; we log it (sky_contact_reveals: who, target, reason, time, ip) and either show the
 * number once or book a Sky call-back to their phone. Max 3 per customer per day. Businesses never reach this — they use chat.
 */
export async function requestUrgentCallAction(input: z.input<typeof UrgentIn>): Promise<Result> {
  const s = await getSession();
  if (!s || s.role !== "customer") return { ok: false, needLogin: !s, error: s ? "Only customers can ask for an urgent call. Use the message button to chat." : "Sign in to continue." };
  const v = UrgentIn.safeParse(input);
  if (!v.success) return { ok: false, error: v.error.issues[0]?.message ?? "Please check the form." };
  const d = v.data;
  const ip = await clientIp();
  if (!await allowShared(`urgent:${ip}`, 10, 24 * 60 * 60_000)) return { ok: false, error: "Too many requests from this network today." };
  const used = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_contact_reveals WHERE viewer_role = 'customer' AND viewer_id = ? AND created_at > DATE_SUB(NOW(), INTERVAL 1 DAY)", [s.uid]);
  if (Number(used?.n ?? 0) >= 3) return { ok: false, error: "You've used today's 3 urgent requests. Please message them instead — they'll see it straight away." };
  const prefs = await getPrefs(d.targetRole, d.targetId);
  if (!prefs.urgent_calls) return { ok: false, error: "This business takes messages only. Send them a message." };
  const phone = await phoneOf(d.targetRole, d.targetId);
  if (!phone) return { ok: false, error: "This business hasn't added a phone number. Send them a message." };

  await exec("INSERT INTO sky_contact_reveals (viewer_role, viewer_id, target_role, target_id, channel, reason, context, ip) VALUES ('customer', ?, ?, ?, ?, ?, ?, ?)", [
    s.uid, d.targetRole, d.targetId, d.mode === "reveal" ? "phone" : "callback", d.reason, d.context ?? null, ip,
  ]);

  try {
    const th = await openBusinessThread({ me: { role: "customer", id: s.uid }, target: { role: d.targetRole, id: d.targetId }, contextType: "seller", contextRef: "", contextLabel: "Urgent request" });
    if (th.ok) await postSkyNotice(th.threadId, `Urgent: this customer asked for a call. Reason: ${d.reason}`);
  } catch {}

  if (d.mode === "reveal") return { ok: true, phone, message: "Here's the number. Please call only about the urgent matter." };
  const own = d.phone ?? (await phoneOf("customer", s.uid));
  if (!own) return { ok: false, error: "Add your phone number so we can call you back." };
  await exec(
    "INSERT INTO sky_callback_requests (topic, team, context, member_role, member_id, name, phone, note, ip) VALUES (?, 'general', ?, 'customer', ?, ?, ?, ?, ?)",
    [`urgent:${d.targetRole}:${d.targetId}`.slice(0, 80), `Urgent call to ${await nameOf(d.targetRole, d.targetId)}`.slice(0, 255), s.uid, s.name || "Customer", own.slice(0, 20), d.reason.slice(0, 500), ip.slice(0, 45)],
  );
  await emitEvent("callback.requested", { topic: "urgent", kind: "urgent_call", name: (s.name || "Customer").split(" ")[0], userRole: "customer", userId: s.uid }, { role: "customer", id: s.uid }); // AU
  return { ok: true, message: "Done — a Sky team member will call you back and connect you." };
}
