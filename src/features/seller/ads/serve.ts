import "server-only";
import { exec, one, query } from "@/lib/db";
import { idSlug } from "@/lib/format";
import { resolveImage } from "@/lib/media";
import type { AdPlacement, AdType } from "./queries";
import { forwardSellerNotification } from "@/features/notifications/seller";

// Ad serving + tracking. Any page can show seller ads:
//   const ads = await getServableAds({ placement: "home", limit: 3 });
//   await recordImpressions(ads.map((a) => a.id));
//   <a href={a.href}>…</a>          // href goes through /seller/ads/go/[id] which counts the click
// Billing model: cost per click (seller_ad_campaigns.cpc). A campaign stops serving when it hits its
// daily cap for today or its total budget (then it is marked 'ended' and the seller is notified).

export type ServedAd = {
  id: number;
  type: AdType;
  headline: string;
  image: string;
  video: string | null;
  href: string;
  seller_role: string;
  seller_id: number;
};

export async function getServableAds({
  placement,
  limit = 4,
  exclude,
}: {
  placement: AdPlacement;
  limit?: number;
  exclude?: { role: string; id: number };
}): Promise<ServedAd[]> {
  const rows = await query<{
    id: number;
    type: AdType;
    headline: string | null;
    name: string;
    image_path: string | null;
    product_image: string | null;
    product_name: string | null;
    video_path: string | null;
    seller_role: string;
    seller_id: number;
  }>(
    `SELECT c.id, c.type, c.headline, c.name, c.image_path, p.image_path AS product_image, p.name AS product_name, c.video_path, c.seller_role, c.seller_id
     FROM seller_ad_campaigns c LEFT JOIN product_list p ON p.id = c.product_id
     WHERE c.placement = ? AND c.status = 'active' AND c.start_date <= CURDATE() AND (c.end_date IS NULL OR c.end_date >= CURDATE())
       AND c.spend < c.budget
       AND COALESCE((SELECT s.spend FROM seller_ad_stats_daily s WHERE s.campaign_id = c.id AND s.day = CURDATE()), 0) < c.daily_cap
       AND NOT (c.seller_role = ? AND c.seller_id = ?)
     ORDER BY RAND() LIMIT ?`,
    [placement, exclude?.role ?? "", exclude?.id ?? 0, limit],
  );
  return rows.map((r) => ({
    id: r.id,
    type: r.type,
    headline: r.headline || r.product_name || r.name,
    image: resolveImage(r.image_path || r.product_image),
    video: r.type === "video" ? r.video_path : null,
    href: `/seller/ads/go/${r.id}`,
    seller_role: r.seller_role,
    seller_id: r.seller_id,
  }));
}

export async function recordImpressions(ids: number[]) {
  const clean = [...new Set(ids.filter((n) => Number.isInteger(n) && n > 0))];
  if (!clean.length) return;
  await exec("UPDATE seller_ad_campaigns SET impressions = impressions + 1 WHERE id IN (?)", [clean]);
  await exec(
    `INSERT INTO seller_ad_stats_daily (campaign_id, day, impressions) VALUES ${clean.map(() => "(?, CURDATE(), 1)").join(", ")}
     ON DUPLICATE KEY UPDATE impressions = impressions + 1`,
    clean,
  );
}

/** Counts a click, charges the CPC (never past the budget) and returns where to send the visitor. */
export async function recordClick(id: number): Promise<string> {
  const c = await one<{
    id: number;
    status: string;
    cpc: number;
    budget: number;
    spend: number;
    link_url: string | null;
    product_id: number | null;
    product_name: string | null;
    seller_role: string;
    seller_id: number;
    name: string;
  }>(
    `SELECT c.id, c.status, c.cpc, c.budget, c.spend, c.link_url, c.product_id, p.name AS product_name, c.seller_role, c.seller_id, c.name
     FROM seller_ad_campaigns c LEFT JOIN product_list p ON p.id = c.product_id WHERE c.id = ?`,
    [id],
  );
  if (!c) return "/";
  const dest = c.link_url || (c.product_id && c.product_name ? `/shop/p/${idSlug(c.product_id, c.product_name)}` : "/shop");
  if (c.status !== "active") return dest;

  const charge = Math.max(0, Math.min(Number(c.cpc), Number(c.budget) - Number(c.spend)));
  await exec("UPDATE seller_ad_campaigns SET clicks = clicks + 1, spend = spend + ? WHERE id = ?", [charge, c.id]);
  await exec(
    `INSERT INTO seller_ad_stats_daily (campaign_id, day, clicks, spend) VALUES (?, CURDATE(), 1, ?)
     ON DUPLICATE KEY UPDATE clicks = clicks + 1, spend = spend + VALUES(spend)`,
    [c.id, charge],
  );
  if (Number(c.spend) + charge >= Number(c.budget)) {
    const r = await exec("UPDATE seller_ad_campaigns SET status = 'ended' WHERE id = ? AND status = 'active'", [c.id]);
    if (r.affectedRows) {
      await exec("INSERT INTO seller_notifications (seller_role, seller_id, kind, title, body, link) VALUES (?, ?, 'ads', ?, ?, '/seller/ads')", [
        c.seller_role,
        c.seller_id,
        `Your ad “${c.name}” used its full budget`,
        "Top it up by creating a new campaign — your best performers are worth running again.",
      ]);
      await forwardSellerNotification({ role: c.seller_role, id: c.seller_id }, { kind: "ad", title: `Your ad “${c.name}” used its full budget`, body: "Top it up by creating a new campaign — your best performers are worth running again.", link: "/seller/ads" });
    }
  }
  return dest;
}
