import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { one, query } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { getEntrepreneur, type Entrepreneur } from "@/features/accounts/entrepreneurs";

// Who is using the Engine + their storefront row. Every Engine page/action starts here,
// and every query filters by `me.id` (eb_vendor_list.id).

export type SiteRow = {
  id: number;
  subdomain: string;
  title: string | null;
  template_id: number;
  is_published: number;
  settings: string | null;
};

export const getEngine = cache(async (): Promise<{ me: Entrepreneur; site: SiteRow | null }> => {
  const session = await requireRole("entrepreneur", "/engine");
  const me = await getEntrepreneur(session.uid);
  if (!me || !me.is_active) redirect("/login?as=business");
  const site = await one<SiteRow>(
    "SELECT id, subdomain, title, template_id, is_published, settings FROM user_websites WHERE user_id = ? ORDER BY id LIMIT 1",
    [me.id],
  );
  return { me, site };
});

/** For server actions: the signed-in entrepreneur's id (redirects to login if the session is gone). */
export async function engineUid(): Promise<number> {
  const s = await requireRole("entrepreneur", "/engine");
  return s.uid;
}

export type ActionResult = { ok?: boolean; error?: string; message?: string; id?: number; at?: number } | undefined;
export const ok = (message: string, id?: number): ActionResult => ({ ok: true, message, id, at: Date.now() });
export const fail = (error: string): ActionResult => ({ ok: false, error, at: Date.now() });

// Asked by the Engine layout AND by the page in the same request: one query per request.
export const unreadTeamMessages = cache(async (uid: number): Promise<number> => {
  const r = await one<{ n: number }>("SELECT COUNT(*) AS n FROM eb_messages WHERE user_id = ? AND sender = 'team' AND read_at IS NULL", [uid]);
  return Number(r?.n ?? 0);
});

export type MyCategory = { id: number; name: string; own: number };
/** Marketplace categories + the entrepreneur's own categories. */
export async function myCategories(uid: number): Promise<MyCategory[]> {
  return query<MyCategory>(
    `SELECT id, name, IF(eb_vendor_id IS NULL, 0, 1) AS own FROM category_list
     WHERE delete_flag = 0 AND ((eb_vendor_id IS NULL AND status = 1) OR eb_vendor_id = ?)
     ORDER BY own DESC, sort_order, name`,
    [uid],
  );
}
