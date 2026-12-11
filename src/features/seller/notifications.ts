import "server-only";
import { query } from "@/lib/db";
import { forwardSellerNotification } from "@/features/notifications/seller";
import type { Seller } from "./identity";

// Seller notification feed (scrolling bar). Reads the shared inbox (sky_notifications) — the bell is the shared NotificationBell. Any Seller Hub module can call notifySeller().

export type SellerNotification = {
  id: number;
  kind: string;
  title: string;
  body: string | null;
  link: string | null;
  read_at: string | null;
  created_at: string;
};

export async function listNotifications(seller: Pick<Seller, "role" | "id">, limit = 12): Promise<SellerNotification[]> {
  return query<SellerNotification>(
    `SELECT id, COALESCE(kind, topic) AS kind, title, NULLIF(body, '') AS body, NULLIF(link, '') AS link, read_at, created_at FROM sky_notifications
     WHERE user_role = ? AND user_id = ? ORDER BY created_at DESC, id DESC LIMIT ?`,
    [seller.role, seller.id, limit],
  );
}

export async function notifySeller(
  seller: Pick<Seller, "role" | "id">,
  n: { kind?: string; title: string; body?: string | null; link?: string | null },
): Promise<void> {
  await forwardSellerNotification(seller, n);
}
