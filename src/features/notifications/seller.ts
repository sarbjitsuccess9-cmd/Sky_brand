import "server-only";
import { exec } from "@/lib/db";
import { notify } from "./notify";
import type { NotifyTopic } from "./types";

// The Seller Hub used its own feed (seller_notifications). Its bell now reads the shared inbox, so every legacy
// notifySeller() call is forwarded here: kind → topic, one write into sky_notifications (+ push/e-mail by preference).
const TOPIC: Record<string, NotifyTopic> = { order: "orders", return: "orders", stock: "stock", lead: "leads", ad: "offers", compliance: "documents", msme: "documents", tip: "general", info: "general", warning: "general" };

export async function forwardSellerNotification(seller: { role: string; id: number }, n: { kind?: string; title: string; body?: string | null; link?: string | null }) {
  const kind = (n.kind ?? "info").slice(0, 30);
  await notify({ to: { role: seller.role, id: seller.id }, topic: TOPIC[kind] ?? "general", kind, title: n.title.slice(0, 160), body: n.body ?? undefined, link: n.link ?? undefined });
  // Mirror to the legacy feed table (read by older admin views); the Seller Hub itself reads sky_notifications.
  await exec("INSERT INTO seller_notifications (seller_role, seller_id, kind, title, body, link) VALUES (?, ?, ?, ?, ?, ?)", [seller.role, seller.id, kind, n.title.slice(0, 200), n.body ?? null, n.link ?? null]).catch(() => undefined);
}
