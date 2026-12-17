"use server";

import { allowShared, clientIp } from "@/lib/rateLimit";
import { exec, one } from "@/lib/db";
import { field } from "@/lib/utils";

export type NewsletterState = { ok?: boolean; message?: string } | undefined;

export async function subscribeAction(_prev: NewsletterState, fd: FormData): Promise<NewsletterState> {
  if (!(await allowShared(`newsletter:${await clientIp()}`, 8, 3600_000))) return { ok: false, message: "Too many attempts. Please try again later." };
  const email = field(fd, "email").toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, message: "Enter a valid email address." };
  const existing = await one<{ id: number }>("SELECT id FROM newsletter_subscribers WHERE email = ? LIMIT 1", [email]);
  if (existing) await exec("UPDATE newsletter_subscribers SET status = 1 WHERE id = ?", [existing.id]);
  else await exec("INSERT INTO newsletter_subscribers (email, status) VALUES (?, 1)", [email]);
  return { ok: true, message: "You're in. Watch your inbox for this week's deals and founder stories." };
}
