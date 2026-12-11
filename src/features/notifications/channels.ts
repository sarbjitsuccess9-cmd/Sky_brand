import "server-only";
import { emailjsEnabled, sendEmail } from "@/features/email/emailjs";
import { pushConfigured, pushStored } from "@/features/appsupport/push";
import { env } from "@/lib/env";
import type { Channel } from "./types";
import type { Recipient } from "./recipients";

/**
 * Delivery channels besides the inbox. Every channel implements the same adapter interface, so WhatsApp / SMS providers can be
 * plugged in later with `registerAdapter()` and no change to notify(). Adapters never throw.
 */
export type Outbound = { notificationId: number; to: Recipient; topic: string; title: string; body: string; link: string; subject?: string };
export type DeliveryResult = { status: "sent" | "failed" | "skipped"; reason?: string };
export interface ChannelAdapter {
  channel: Channel;
  /** Is a provider configured (keys present)? When false the channel is shown as "not connected" and nothing is attempted. */
  configured(): boolean;
  send(m: Outbound): Promise<DeliveryResult>;
}

const abs = (link: string) => (link.startsWith("/") ? `${env.appUrl}${link}` : link);

const push: ChannelAdapter = {
  channel: "push",
  configured: () => pushConfigured(),
  async send(m) {
    const r = await pushStored({ role: m.to.role, id: m.to.id }, m.notificationId, { title: m.title, body: m.body, link: m.link, topic: m.topic });
    return r.status === "sent" ? { status: "sent" } : r.status === "failed" ? { status: "failed", reason: "FCM refused the message" } : { status: "skipped", reason: r.note };
  },
};

const email: ChannelAdapter = {
  channel: "email",
  configured: () => emailjsEnabled(),
  async send(m) {
    if (!m.to.email) return { status: "skipped", reason: "no e-mail address on file" };
    if (!emailjsEnabled()) return { status: "skipped", reason: "e-mail provider not configured" };
    const open = m.link ? `\n\nOpen: ${abs(m.link)}` : "";
    const r = await sendEmail({
      to: m.to.email,
      subject: m.subject || m.title,
      templateParams: { name: m.to.name, message: `Hi ${m.to.name},\n\n${m.title}${m.body ? `\n${m.body}` : ""}${open}\n\n— Sky Brand` },
    });
    return r.sent ? { status: "sent" } : { status: "failed", reason: "e-mail provider refused the message" };
  },
};

/** Placeholder for providers that are not connected yet (WhatsApp Business / SMS gateway). Replace via registerAdapter(). */
const notConnected = (channel: "whatsapp" | "sms"): ChannelAdapter => ({
  channel,
  configured: () => false,
  send: async () => ({ status: "skipped", reason: `${channel === "sms" ? "SMS" : "WhatsApp"} provider not connected yet` }),
});

const adapters: Record<Channel, ChannelAdapter> = { push, email, whatsapp: notConnected("whatsapp"), sms: notConnected("sms") };
export const adapterFor = (c: Channel) => adapters[c];
/** Plug a real provider in: registerAdapter({ channel: "whatsapp", configured: () => Boolean(process.env.WA_TOKEN), send: … }). */
export function registerAdapter(a: ChannelAdapter) {
  adapters[a.channel] = a;
}
export const channelStatus = () => (Object.keys(adapters) as Channel[]).map((c) => ({ channel: c, configured: adapters[c].configured() }));
