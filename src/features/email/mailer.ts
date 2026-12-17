import "server-only";
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { exec, one } from "@/lib/db";
import { env } from "@/lib/env";
import { allowShared, clientIp } from "@/lib/rateLimit";

// Transactional email through your OWN mailbox over SMTP (no paid email service). Docs: docs/modules/email.md.
// Env: SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS, MAIL_FROM  (e.g. your Hostinger mailbox).

const cfg = () => {
  const port = Number(process.env.SMTP_PORT || 465);
  return {
    host: process.env.SMTP_HOST ?? "",
    port,
    secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE !== "false" && process.env.SMTP_SECURE !== "0" : port === 465,
    user: process.env.SMTP_USER ?? "",
    pass: process.env.SMTP_PASS ?? "",
    from: process.env.MAIL_FROM || (process.env.SMTP_USER ? `Sky Brand <${process.env.SMTP_USER}>` : ""),
  };
};

/** True when an SMTP mailbox is configured. */
export const emailEnabled = () => {
  const c = cfg();
  return Boolean(c.host && c.user && c.pass && c.from);
};

export type SendEmailInput = {
  to: string;
  subject: string;
  /** `message` is the plain-text body. Other keys (name, link…) are accepted for older callers and ignored. */
  templateParams?: Record<string, string | number>;
  /** Optional ready-made HTML body. */
  html?: string;
};
export type SendEmailResult = { sent: boolean; devNote?: string };

// No list separators, quotes, brackets or colons: one plain address only (stops "a@x.com,b@y.com" style recipient tricks).
const EMAIL_RE = /^[^\s@,;<>()"'\\:]+@[^\s@,;<>()"'\\:]+\.[^\s@,;<>()"'\\:]{2,}$/;
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Simple branded HTML from a plain-text message (links become clickable). */
function htmlFrom(text: string) {
  const body = esc(text)
    .replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" style="color:#0a63c9">$1</a>')
    .replace(/\n/g, "<br>");
  return `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.55;color:#14213d;max-width:560px;margin:0 auto;padding:20px">${body}<hr style="border:none;border-top:1px solid #e5e9f0;margin:24px 0 12px"><div style="font-size:12px;color:#6b7280">Sent by Sky Brand</div></div>`;
}

type Transport = { sendMail: (o: Record<string, unknown>) => Promise<unknown> };
let transport: Transport | null = null;
let transportKey = "";
async function getTransport(): Promise<Transport> {
  const c = cfg();
  const key = `${c.host}|${c.port}|${c.secure}|${c.user}`;
  if (transport && key === transportKey) return transport;
  const nodemailer = await import("nodemailer");
  transport = nodemailer.createTransport({ host: c.host, port: c.port, secure: c.secure, auth: { user: c.user, pass: c.pass }, pool: true, maxConnections: 3, connectionTimeout: 15000, socketTimeout: 20000 }) as unknown as Transport;
  transportKey = key;
  return transport;
}

/**
 * Sends one email. Never throws; returns { sent }. Without SMTP settings: development logs it to the server console
 * (returns devNote), production logs a warning without the content.
 */
export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const to = input.to.trim().toLowerCase();
  if (!EMAIL_RE.test(to) || to.length > 150) return { sent: false };
  const subject = input.subject.replace(/[\r\n]+/g, " ").slice(0, 200); // no header injection through a subject line
  const text = String(input.templateParams?.message ?? "").slice(0, 20000);
  if (!emailEnabled()) {
    if (!env.isProd) {
      console.info(`\n[email:dev] To: ${to}\n[email:dev] Subject: ${subject}\n[email:dev] ${text}\n`);
      return { sent: false, devNote: "SMTP settings not set — the email was printed to the server console." };
    }
    console.warn(`[email] SMTP is not configured; "${subject}" was not sent.`);
    return { sent: false };
  }
  const c = cfg();
  try {
    const t = await getTransport();
    await t.sendMail({ from: c.from, to, subject, text, html: input.html ?? htmlFrom(text) });
    return { sent: true };
  } catch (err) {
    // Reason only — never the recipient or the message.
    console.error(`[email] SMTP refused "${subject}":`, (err as Error)?.message?.slice(0, 200));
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
  if (!await allowShared(`otp-ip:${await clientIp()}`, 10, 60 * 60 * 1000)) return { ok: false, sent: false, error: "Too many requests. Please try again later." };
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
  if (!r.sent && !emailEnabled() && !env.isProd) {
    console.info(`[otp:dev] ${p} ${k} → code ${code} (valid ${ttl} min)`); // dev only — never reaches the browser
    return { ok: true, sent: false, devNote: "SMTP settings not set — the code was printed to the server console." };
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
  if (!await allowShared(`otp-verify:${await clientIp()}`, 30, 60 * 60 * 1000)) return { ok: false, error: "Too many attempts. Please try again later." };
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
