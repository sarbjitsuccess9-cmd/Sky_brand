import "server-only";
import { emailjsEnabled, sendEmail } from "@/features/email/emailjs";

// Auth email (password reset). Order: EmailJS (src/features/email/emailjs.ts) when its keys exist, else Resend's HTTP API
// when RESEND_API_KEY and MAIL_FROM are set. Without either, development prints the message to the server console;
// production logs a warning only, so links never end up in production logs.
//   RESEND_API_KEY=re_xxx
//   MAIL_FROM="Sky Brand <hello@your-domain.com>"

export type Mail = { to: string; subject: string; text: string; html?: string };

export function mailEnabled() {
  return emailjsEnabled() || Boolean(process.env.RESEND_API_KEY && process.env.MAIL_FROM);
}

export async function sendMail(m: Mail): Promise<boolean> {
  if (emailjsEnabled()) return (await sendEmail({ to: m.to, subject: m.subject, templateParams: { message: m.text } })).sent;
  if (!mailEnabled()) {
    if (process.env.NODE_ENV !== "production") {
      console.info(`\n[mail:dev] To: ${m.to}\n[mail:dev] Subject: ${m.subject}\n${m.text}\n`);
    } else {
      console.warn(`[mail] Email is not configured (RESEND_API_KEY / MAIL_FROM); "${m.subject}" was not sent.`);
    }
    return false;
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.MAIL_FROM, to: [m.to], subject: m.subject, text: m.text, html: m.html }),
    });
    if (!res.ok) console.error(`[mail] Resend refused "${m.subject}": ${res.status}`);
    return res.ok;
  } catch (err) {
    console.error("[mail] Sending failed", err);
    return false;
  }
}
