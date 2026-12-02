import "server-only";
import { one, query } from "@/lib/db";
import { resolveImage } from "@/lib/media";
import type { Seller } from "../identity";

export type AdType = "banner" | "slider" | "video";
export type AdPlacement = "home" | "category" | "search" | "seller_corner";
export type AdStatus = "draft" | "active" | "paused" | "ended";

export const AD_TYPES: { value: AdType; label: string; cpc: number; hint: string }[] = [
  { value: "banner", label: "Banner", cpc: 4, hint: "One bold image with your headline" },
  { value: "slider", label: "Slider", cpc: 5, hint: "Rotates in the hero carousel" },
  { value: "video", label: "Video", cpc: 7, hint: "Muted looping clip — the most eye-catching" },
];
export const AD_PLACEMENTS: { value: AdPlacement; label: string; hint: string }[] = [
  { value: "home", label: "Home page", hint: "Every shopper sees it first" },
  { value: "category", label: "Category pages", hint: "Shoppers already browsing your kind of product" },
  { value: "search", label: "Search results", hint: "Top of results for matching searches" },
  { value: "seller_corner", label: "Seller corner", hint: "Other sellers' hubs — perfect for B2B supply" },
];
/** Stock clips a video ad can use (uploads are images only). */
export const AD_VIDEOS: { path: string; poster: string; label: string }[] = [
  { path: "/media/video/shopping.mp4", poster: "/media/video/shopping.jpg", label: "Shopping bags" },
  { path: "/media/video/warehouse.mp4", poster: "/media/video/warehouse.jpg", label: "Warehouse & dispatch" },
  { path: "/media/video/workspace.mp4", poster: "/media/video/workspace.jpg", label: "Studio workspace" },
  { path: "/media/video/city.mp4", poster: "/media/video/city.jpg", label: "City lights" },
  { path: "/media/video/ev.mp4", poster: "/media/video/ev.jpg", label: "Electric ride" },
  { path: "/media/video/solar.mp4", poster: "/media/video/solar.jpg", label: "Solar energy" },
];

export type Campaign = {
  id: number;
  name: string;
  type: AdType;
  placement: AdPlacement;
  product_id: number | null;
  product_name: string | null;
  headline: string | null;
  image: string;
  video_path: string | null;
  link_url: string | null;
  budget: number;
  daily_cap: number;
  cpc: number;
  start_date: string;
  end_date: string | null;
  status: AdStatus;
  impressions: number;
  clicks: number;
  spend: number;
  ad_orders: number;
  ad_revenue: number;
  today_spend: number;
};

// Orders that contain the advertised product while the campaign ran (cancelled/returned excluded).
const AD_ORDERS = `(SELECT COUNT(DISTINCT oi.order_id) FROM order_items oi JOIN order_list o ON o.id = oi.order_id
   WHERE c.product_id IS NOT NULL AND oi.product_id = c.product_id AND o.status NOT IN (5, 6)
     AND DATE(o.date_created) BETWEEN c.start_date AND COALESCE(c.end_date, CURDATE()))`;
const AD_REVENUE = `(SELECT COALESCE(SUM(COALESCE(NULLIF(oi.total, 0), oi.price * oi.quantity)), 0) FROM order_items oi JOIN order_list o ON o.id = oi.order_id
   WHERE c.product_id IS NOT NULL AND oi.product_id = c.product_id AND o.status NOT IN (5, 6)
     AND DATE(o.date_created) BETWEEN c.start_date AND COALESCE(c.end_date, CURDATE()))`;

export async function listCampaigns(seller: Pick<Seller, "role" | "id">): Promise<Campaign[]> {
  const rows = await query<Omit<Campaign, "image"> & { image_path: string | null; product_image: string | null }>(
    `SELECT c.id, c.name, c.type, c.placement, c.product_id, p.name AS product_name, c.headline, c.image_path, p.image_path AS product_image,
            c.video_path, c.link_url, c.budget, c.daily_cap, c.cpc, c.start_date, c.end_date, c.status, c.impressions, c.clicks, c.spend,
            ${AD_ORDERS} AS ad_orders, ${AD_REVENUE} AS ad_revenue,
            COALESCE((SELECT s.spend FROM seller_ad_stats_daily s WHERE s.campaign_id = c.id AND s.day = CURDATE()), 0) AS today_spend
     FROM seller_ad_campaigns c LEFT JOIN product_list p ON p.id = c.product_id
     WHERE c.seller_role = ? AND c.seller_id = ?
     ORDER BY FIELD(c.status, 'active', 'paused', 'draft', 'ended'), c.id DESC`,
    [seller.role, seller.id],
  );
  return rows.map(({ image_path, product_image, ...r }) => ({
    ...r,
    budget: Number(r.budget),
    daily_cap: Number(r.daily_cap),
    cpc: Number(r.cpc),
    spend: Number(r.spend),
    ad_orders: Number(r.ad_orders),
    ad_revenue: Number(r.ad_revenue),
    today_spend: Number(r.today_spend),
    image: resolveImage(image_path || product_image),
  }));
}

export type DayPoint = { day: string; impressions: number; clicks: number; spend: number };

/** Daily totals for the seller's campaigns, oldest → newest, with empty days filled in. */
export async function adSeries(seller: Pick<Seller, "role" | "id">, days = 14): Promise<DayPoint[]> {
  const rows = await query<{ day: string; impressions: number; clicks: number; spend: number }>(
    `SELECT s.day, SUM(s.impressions) AS impressions, SUM(s.clicks) AS clicks, SUM(s.spend) AS spend
     FROM seller_ad_stats_daily s JOIN seller_ad_campaigns c ON c.id = s.campaign_id
     WHERE c.seller_role = ? AND c.seller_id = ? AND s.day >= CURDATE() - INTERVAL ? DAY
     GROUP BY s.day`,
    [seller.role, seller.id, days - 1],
  );
  const map = new Map(rows.map((r) => [String(r.day).slice(0, 10), r]));
  const out: DayPoint[] = [];
  const today = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const r = map.get(key);
    out.push({ day: key, impressions: Number(r?.impressions ?? 0), clicks: Number(r?.clicks ?? 0), spend: Number(r?.spend ?? 0) });
  }
  return out;
}

export async function getCampaign(seller: Pick<Seller, "role" | "id">, id: number) {
  return one<{ id: number; name: string; status: AdStatus; budget: number; spend: number; end_date: string | null }>(
    "SELECT id, name, status, budget, spend, end_date FROM seller_ad_campaigns WHERE id = ? AND seller_role = ? AND seller_id = ?",
    [id, seller.role, seller.id],
  );
}
