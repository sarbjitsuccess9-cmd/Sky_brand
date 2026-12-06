import "server-only";
import { env } from "@/lib/env";
import { sendEmail } from "@/features/email/emailjs";
import { dateLong, timeShort, tzAbbr } from "./time";
import { utc } from "./types";
import type { Registration } from "./queries";

// Email copy for webinars (EmailJS template uses {{message}}). Used by actions and scripts/webinar-reminders.mjs.
type Ev = { slug: string; title: string; starts_at: string; mode: string; city: string | null; venue: string | null; join_url?: string | null };

export const webinarUrl = (slug: string, token?: string) => `${env.appUrl}/webinars/${slug}${token ? `?t=${token}` : ""}`;

function when(w: Ev) {
  const d = utc(w.starts_at);
  return `${dateLong(d)}, ${timeShort(d)} ${tzAbbr(d)}`;
}
function where(w: Ev) {
  return w.mode === "online" ? "Online" : [w.venue, w.city].filter(Boolean).join(", ");
}

export async function emailRegistration(w: Ev, r: Pick<Registration, "name" | "email" | "token" | "status" | "pay_status" | "guests">) {
  const link = webinarUrl(w.slug, r.token);
  const head =
    r.status === "waitlist"
      ? `You're on the waiting list for "${w.title}". We'll email you the moment a seat opens.`
      : `You're registered for "${w.title}"${r.guests ? ` (you + ${r.guests} guest${r.guests > 1 ? "s" : ""})` : ""}.`;
  const pay = r.pay_status === "pending" ? "\nYour seat is held. Complete the payment on your ticket page to confirm it." : "";
  return sendEmail({
    to: r.email,
    subject: r.status === "waitlist" ? `Waiting list: ${w.title}` : `You're in: ${w.title}`,
    templateParams: { name: r.name, message: `Hi ${r.name},\n\n${head}\nWhen: ${when(w)} (IST shown, your calendar will convert it)\nWhere: ${where(w)}${pay}\n\nYour ticket and join link: ${link}\n\n— Sky Brand` },
  });
}

export async function emailPromoted(w: Ev, r: Pick<Registration, "name" | "email" | "token">) {
  return sendEmail({
    to: r.email,
    subject: `A seat opened: ${w.title}`,
    templateParams: { name: r.name, message: `Hi ${r.name},\n\nGood news, a seat opened up and you're now registered for "${w.title}".\nWhen: ${when(w)}\n\nTicket: ${webinarUrl(w.slug, r.token)}\n\n— Sky Brand` },
  });
}

export async function emailReminder(w: Ev, r: Pick<Registration, "name" | "email" | "token">, kind: "24h" | "1h") {
  const join = w.join_url ? `\nJoin link: ${env.appUrl}/webinars/${w.slug}/join?t=${r.token}` : "";
  return sendEmail({
    to: r.email,
    subject: kind === "24h" ? `Tomorrow: ${w.title}` : `Starting in 1 hour: ${w.title}`,
    templateParams: {
      name: r.name,
      message: `Hi ${r.name},\n\n"${w.title}" ${kind === "24h" ? "is tomorrow" : "starts in about an hour"}.\nWhen: ${when(w)}\nWhere: ${where(w)}${join}\n\nYour ticket: ${webinarUrl(w.slug, r.token)}\n\n— Sky Brand`,
    },
  });
}
