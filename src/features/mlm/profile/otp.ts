import "server-only";
import { createHash } from "node:crypto";
import { allowShared } from "@/lib/rateLimit";
import { createEmailOtp, verifyEmailOtp } from "@/features/email/mailer";

// Member-panel one-time codes (change password, confirm a new email). The code is generated, hashed, expired (10 min)
// and attempt-limited by the shared email module (src/features/email/mailer.ts); it is mailed to the member and
// never returned to the browser or put in a URL. This file only adds per-member throttling and the subject keys.

export type OtpPurpose = "password" | "email";
const purpose = (p: OtpPurpose) => `mlm_${p}`;
const subject = (memberId: number, p: OtpPurpose, newEmail?: string) =>
  p === "email" ? `m${memberId}:${createHash("sha1").update((newEmail ?? "").toLowerCase()).digest("hex").slice(0, 20)}` : `m${memberId}`;

export const maskEmail = (e: string) => e.replace(/^(.).*(@.*)$/, (_m, a: string, d: string) => `${a}•••${d}`);

export type IssueResult = { ok: true; sentTo: string; devNote?: string } | { ok: false; error: string };

/** Mails a fresh code to `to` (the member's own email, or the new address being confirmed). */
export async function issueOtp(o: { memberId: number; purpose: OtpPurpose; to: string; newEmail?: string }): Promise<IssueResult> {
  if (!await allowShared(`mlm-otp:${o.purpose}:${o.memberId}`, 4, 10 * 60_000)) return { ok: false, error: "Too many codes requested. Please wait a few minutes and try again." };
  const r = await createEmailOtp(purpose(o.purpose), subject(o.memberId, o.purpose, o.newEmail), o.to);
  return r.ok ? { ok: true, sentTo: maskEmail(o.to), devNote: r.devNote } : { ok: false, error: r.error ?? "We couldn't send the code." };
}

export async function verifyOtp(o: { memberId: number; purpose: OtpPurpose; code: string; newEmail?: string }) {
  return verifyEmailOtp(purpose(o.purpose), subject(o.memberId, o.purpose, o.newEmail), o.code);
}
