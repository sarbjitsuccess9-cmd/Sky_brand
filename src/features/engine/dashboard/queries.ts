import "server-only";
import { one } from "@/lib/db";

export type SetupCounts = {
  products: number;
  live_products: number;
  views: number;
  suppliers: number;
  docs_done: number;
  docs_pending: number;
  orders: number;
  marketplaces: number;
  ideas: number;
  low_stock: number;
  campaigns: number;
};

export async function setupCounts(uid: number): Promise<SetupCounts> {
  const r = await one<SetupCounts>(
    `SELECT
      (SELECT COUNT(*) FROM product_list WHERE eb_vendor_id = ? AND delete_flag = 0) AS products,
      (SELECT COUNT(*) FROM product_list WHERE eb_vendor_id = ? AND delete_flag = 0 AND status = 1) AS live_products,
      (SELECT COALESCE(SUM(total_views), 0) FROM product_list WHERE eb_vendor_id = ? AND delete_flag = 0) AS views,
      (SELECT COUNT(*) FROM eb_suppliers WHERE user_id = ?) AS suppliers,
      (SELECT COUNT(*) FROM user_registrations WHERE user_id = ? AND status IN ('approved','completed')) AS docs_done,
      (SELECT COUNT(*) FROM user_registrations WHERE user_id = ? AND status = 'pending') AS docs_pending,
      (SELECT COUNT(DISTINCT oi.order_id) FROM order_items oi JOIN product_list p ON p.id = oi.product_id WHERE p.eb_vendor_id = ?) AS orders,
      (SELECT COUNT(*) FROM user_marketplace WHERE user_id = ? AND is_connected = 1) AS marketplaces,
      (SELECT COUNT(*) FROM eb_ideas WHERE user_id = ?) AS ideas,
      (SELECT COUNT(*) FROM product_list WHERE eb_vendor_id = ? AND delete_flag = 0 AND status = 1 AND CAST(stock AS UNSIGNED) <= 5) AS low_stock,
      (SELECT COUNT(*) FROM ad_campaigns WHERE user_id = ? AND status IN ('active','paused','completed')) AS campaigns`,
    [uid, uid, uid, uid, uid, uid, uid, uid, uid, uid, uid],
  );
  const z = (v: unknown) => Number(v ?? 0);
  return {
    products: z(r?.products),
    live_products: z(r?.live_products),
    views: z(r?.views),
    suppliers: z(r?.suppliers),
    docs_done: z(r?.docs_done),
    docs_pending: z(r?.docs_pending),
    orders: z(r?.orders),
    marketplaces: z(r?.marketplaces),
    ideas: z(r?.ideas),
    low_stock: z(r?.low_stock),
    campaigns: z(r?.campaigns),
  };
}

export type NextMeeting = { id: number; topic: string; mode: string; scheduled_at: string; status: string; advisor: string | null };
export async function nextMeeting(uid: number) {
  return one<NextMeeting>(
    `SELECT m.id, m.topic, m.mode, m.scheduled_at, m.status, a.name AS advisor
     FROM eb_meetings m LEFT JOIN operations_advisors a ON a.id = m.advisor_id
     WHERE m.user_id = ? AND m.scheduled_at >= NOW() AND m.status IN ('requested','confirmed')
     ORDER BY m.scheduled_at LIMIT 1`,
    [uid],
  );
}
