import "server-only";
import { emailEnabled, sendEmail } from "@/features/email/mailer";

// Auth email (password reset). Sent through your own SMTP mailbox (src/features/email/mailer.ts).
// Without SMTP settings, development prints the message to the server console; production logs a warning only,
// so links never end up in production logs.

export type Mail = { to: string; subject: string; text: string; html?: string };

export function mailEnabled() {
  return emailEnabled();
}

export async function sendMail(m: Mail): Promise<boolean> {
  if (emailEnabled()) return (await sendEmail({ to: m.to, subject: m.subject, templateParams: { message: m.text }, html: m.html })).sent;
  if (process.env.NODE_ENV !== "production") {
    console.info(`\n[mail:dev] To: ${m.to}\n[mail:dev] Subject: ${m.subject}\n${m.text}\n`);
  } else {
    console.warn(`[mail] SMTP is not configured; "${m.subject}" was not sent.`);
  }
  return false;
}
