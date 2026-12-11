import "server-only";
import { sendPush } from "@/features/appsupport/push";

/**
 * NOTIFICATION CONTRACT — one call tells any user of any panel (customer, entrepreneur, vendor, retailer, network, franchise, pro, admin):
 *   await notify({ to: { role: "customer", id: 12 }, topic: "orders", title: "Your order shipped", body: "…", link: "/account/orders/SKY1" })
 * The real implementation (inbox + bell in every panel, e-mail, push, WhatsApp-ready, preferences, templates, broadcast) is workstream NT
 * behind this same signature. Never throws.
 */
export type NotifyTarget = { role: string; id: number };
export type NotifyInput = { to: NotifyTarget | NotifyTarget[]; topic?: "orders" | "support" | "offers" | "account" | "general"; title: string; body?: string; link?: string };
export async function notify(n: NotifyInput): Promise<void> {
  try {
    await sendPush(n.to, { title: n.title, body: n.body, link: n.link, topic: n.topic });
  } catch {
    /* notifications must never break the action that caused them */
  }
}
