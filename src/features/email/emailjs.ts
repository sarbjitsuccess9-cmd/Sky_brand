import "server-only";
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { exec, one } from "@/lib/db";
import { env } from "@/lib/env";
import { allow, clientIp } from "@/lib/rateLimit";

// Transactional email through the EmailJS REST API + one-time email codes. Docs: docs/modules/email.md.
// Env: EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, EMAILJS_PUBLIC_KEY, EMAILJS_PRIVATE_KEY.
// The EmailJS dashboard must have "Allow EmailJS API for non-browser applications" switched on (Account → Security).

const cfg = () => ({
  serviceId: process.env.EMAILJS_SERVICE_ID ?? "",
  templateId: process.env.EMAILJS_TEMPLATE_ID ?? "",
  publicKey: process.env.EMAILJS_PUBLIC_KEY ?? "",
  privateKey: process.env.EMAILJS_PRIVATE_KEY ?? "",
});

export const emailjsEnabled = () => {
  const c = cfg();
  return Boolean(c.serviceId && c.templateId && c.publicKey && c.privateKey);
};

export type SendEmailInput = {
  to: string;
  subject: string;
  /** Extra template variables (e.g. { message: "…", name: "Meera" }). `to_email` and `subject` are always added. */
  templateParams?: Record<string, string | number>;
  /** Override the default template id (e.g. a separate "OTP" template). */
  templateId?: string;
};
export type SendEmailResult = { sent: boolean; devNote?: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Sends one email. Never throws; returns { sent }. Without keys: development logs it to the server console
 * (returns devNote), production logs a warning without the content.
 * Your EmailJS template should use {{to_email}} as "To email", {{subject}} as the subject and {{message}} in the body.
 */
export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const to = input.to.trim().toLowerCase();
  if (!EMAIL_RE.test(to) || to.length > 150) return { sent: false };
  const params = { ...(input.templateParams ?? {}), to_email: to, subject: input.subject.slice(0, 200) };
  if (!emailjsEnabled()) {
    if (!env.isProd) {
      console.info(`\n[email:dev] To: ${to}\n[email:dev] Subject: ${params.subject}\n[email:dev] ${JSON.stringify(input.templateParams ?? {})}\n`);
      return { sent: false, devNote: "EmailJS keys not set — the email was printed to the server console." };
    }
    console.warn(`[email] EmailJS is not configured; "${params.subject}" was not sent.`);
    return { sent: false };
  }
  const c = cfg();
  try {
    const res = await fetch("https://api.emailjs.com/api/v1.0/email/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ service_id: c.serviceId, template_id: input.templateId || c.templateId, user_id: c.publicKey, accessToken: c.privateKey, template_params: params }),
    });
    if (!res.ok) {
      // Status + EmailJS's reason only — never the recipient or template values.
      console.error(`[email] EmailJS refused "${params.subject}": ${res.status} ${(await res.text().catch(() => "")).slice(0, 160)}`);
      return { sent: false };
    }
    return { sent: true };
  } catch (err) {
    console.error("[email] Sending failed", (err as Error)?.message);
    return { sent: false };
  }
}

/* ── One-time codes ─────────────────────────────────────────────────────────────────── */
const MAX_ATTEMPTS = 5;
const hashCode = (purpose: string, key: string, code: string) => createHmac("sha256", env.sessionSecret || "dev-only-insecure-secret-change-me").update(`${purpose}|${key}|${code}`).digest("hex");
const safeKey = (s: string, max: number) => s.trim().slice(0, max);

export type CreateOtpResult = { ok: boolean; sent: boolean; devNote?: string; error?: string };

/**
 * Creates and emails a 6-digit code for (purpose, subjectKey). Only a hash is stored. Older unused codes for the same
 * subject stop working. Limits: 3 codes per email per purpose per 10 minutes, 10 per IP per hour.
 * `sent: false` without `error` means the email wasn't delivered (no keys in dev; devNote explains).
 */
export async function createEmailOtp(purpose: string, subjectKey: string, email: string, ttlMin = 10): Promise<CreateOtpResult> {
  const p = safeKey(purpose, 40);
  const k = safeKey(subjectKey, 80);
  const to = email.trim().toLowerCase();
  if (!p || !k || !EMAIL_RE.test(to)) return { ok: false, sent: false, error: "Enter a valid email address." };
  if (!allow(`otp-ip:${await clientIp()}`, 10, 60 * 60 * 1000)) return { ok: false, sent: false, error: "Too many requests. Please try again later." };
  const recent = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_email_otps WHERE purpose = ? AND email = ? AND created_at > NOW() - INTERVAL 10 MINUTE", [p, to]);
  if (Number(recent?.n) >= 3) return { ok: false, sent: false, error: "A code was sent a moment ago. Check your inbox, or wait a few minutes." };

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const ttl = Math.min(Math.max(Math.round(ttlMin), 1), 60);
  await exec("UPDATE sky_email_otps SET used_at = NOW() WHERE purpose = ? AND subject_key = ? AND used_at IS NULL", [p, k]);
  await exec("INSERT INTO sky_email_otps (purpose, subject_key, email, code_hash, expires_at) VALUES (?, ?, ?, ?, NOW() + INTERVAL ? MINUTE)", [p, k, to, hashCode(p, k, code), ttl]);

  const r = await sendEmail({
    to,
    subject: "Your Sky Brand verification code",
    templateParams: { otp: code, code, message: `Your Sky Brand verification code is ${code}. It expires in ${ttl} minutes. If you didn't ask for it, you can ignore this email.`, expires_in: `${ttl} minutes` },
  });
  if (!r.sent && !emailjsEnabled() && !env.isProd) {
    console.info(`[otp:dev] ${p} ${k} → code ${code} (valid ${ttl} min)`); // dev only — never reaches the browser
    return { ok: true, sent: false, devNote: "EmailJS keys not set — the code was printed to the server console." };
  }
  if (!r.sent) return { ok: false, sent: false, error: "We couldn't send the email right now. Please try again shortly." };
  return { ok: true, sent: true };
}

export type VerifyOtpResult = { ok: boolean; email?: string; error?: string };
const BAD = "That code isn't right or has expired. Ask for a new one.";

/** Checks a code. 5 wrong guesses lock it. A correct code works once. Returns the email it was sent to. */
export async function verifyEmailOtp(purpose: string, subjectKey: string, code: string): Promise<VerifyOtpResult> {
  const p = safeKey(purpose, 40);
  const k = safeKey(subjectKey, 80);
  const c = String(code ?? "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(c)) return { ok: false, error: BAD };
  if (!allow(`otp-verify:${await clientIp()}`, 30, 60 * 60 * 1000)) return { ok: false, error: "Too many attempts. Please try again later." };
  const row = await one<{ id: number; code_hash: string; email: string; attempts: number }>(
    "SELECT id, code_hash, email, attempts FROM sky_email_otps WHERE purpose = ? AND subject_key = ? AND used_at IS NULL AND expires_at > NOW() ORDER BY id DESC LIMIT 1",
    [p, k],
  );
  if (!row || row.attempts >= MAX_ATTEMPTS) return { ok: false, error: BAD };
  const a = Buffer.from(hashCode(p, k, c));
  const b = Buffer.from(row.code_hash);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    await exec("UPDATE sky_email_otps SET attempts = attempts + 1 WHERE id = ?", [row.id]);
    return { ok: false, error: BAD };
  }
  const used = await exec("UPDATE sky_email_otps SET used_at = NOW() WHERE id = ? AND used_at IS NULL", [row.id]);
  return used.affectedRows ? { ok: true, email: row.email } : { ok: false, error: BAD };
}
