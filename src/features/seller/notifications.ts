import "server-only";
import { exec, query } from "@/lib/db";
import type { Seller } from "./identity";

// Seller notification feed (bell + scrolling bar). Any Seller Hub module can call notifySeller().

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
    `SELECT id, kind, title, body, link, read_at, created_at FROM seller_notifications
     WHERE seller_role = ? AND seller_id = ? ORDER BY created_at DESC, id DESC LIMIT ?`,
    [seller.role, seller.id, limit],
  );
}

export async function notifySeller(
  seller: Pick<Seller, "role" | "id">,
  n: { kind?: string; title: string; body?: string | null; link?: string | null },
): Promise<void> {
  await exec("INSERT INTO seller_notifications (seller_role, seller_id, kind, title, body, link) VALUES (?, ?, ?, ?, ?, ?)", [
    seller.role,
    seller.id,
    (n.kind ?? "info").slice(0, 30),
    n.title.slice(0, 200),
    n.body ?? null,
    n.link ?? null,
  ]);
}
