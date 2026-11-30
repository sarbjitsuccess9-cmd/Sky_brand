import "server-only";
import { cache } from "react";
import { one, query } from "@/lib/db";
import { parseSettings, type StorefrontSettings } from "./types";
import { themeFor, type StoreTheme } from "./theme";

// Storefront reads. Tables: user_websites, website_templates, eb_vendor_list, product_list, product_image, product_reviews.

export type Template = { id: number; name: string; slug: string; description: string | null; preview_image: string | null; category: string | null; is_premium: number; config: string | null };

export const listTemplates = cache(async (): Promise<Template[]> => {
  return query<Template>("SELECT id, name, slug, description, preview_image, category, is_premium, config FROM website_templates WHERE is_active = 1 ORDER BY id");
});

export type Store = {
  websiteId: number;
  ownerId: number;
  slug: string;
  title: string;
  isPublished: boolean;
  isActive: boolean;
  settings: StorefrontSettings;
  template: Template | null;
  theme: StoreTheme;
  business: {
    name: string;
    owner: string;
    logo: string | null;
    banner: string | null;
    city: string | null;
    state: string | null;
    description: string | null;
    category: string | null;
    email: string;
    mobile: string;
    instagram: string | null;
    since: string | null;
  };
};

type Row = {
  website_id: number;
  user_id: number;
  subdomain: string;
  title: string | null;
  settings: string | null;
  is_published: number;
  template_id: number;
  business_name: string | null;
  owner_name: string;
  profile_image: string | null;
  banner_image: string | null;
  business_city: string | null;
  business_state: string | null;
  business_description: string | null;
  business_category: string | null;
  email: string;
  mobile: string;
  instagram_url: string | null;
  registration_date: string | null;
  is_active: number;
};

export const getStoreBySlug = cache(async (slug: string): Promise<Store | null> => {
  const r = await one<Row>(
    `SELECT w.id AS website_id, w.user_id, w.subdomain, w.title, w.settings, w.is_published, w.template_id,
            e.business_name, e.name AS owner_name, e.profile_image, e.banner_image, e.business_city, e.business_state,
            e.business_description, e.business_category, e.email, e.mobile, e.instagram_url, e.registration_date, e.is_active
     FROM user_websites w JOIN eb_vendor_list e ON e.id = w.user_id
     WHERE w.subdomain = ? LIMIT 1`,
    [slug],
  );
  if (!r) return null;
  const templates = await listTemplates();
  const settings = parseSettings(r.settings, {
    headline: r.business_name ?? r.title ?? "",
    intro: r.business_description ?? "",
    contact: { email: r.email, phone: r.mobile },
  });
  const template = templates.find((t) => t.slug === settings.template) ?? templates.find((t) => t.id === r.template_id) ?? templates[0] ?? null;
  const tslug = template?.slug ?? "aurora";
  return {
    websiteId: r.website_id,
    ownerId: r.user_id,
    slug: r.subdomain,
    title: r.title ?? r.business_name ?? "Store",
    isPublished: r.is_published === 1,
    isActive: r.is_active === 1,
    settings: { ...settings, template: tslug },
    template,
    theme: themeFor(tslug, template?.config, settings.accent),
    business: {
      name: r.business_name ?? r.title ?? "Store",
      owner: r.owner_name,
      logo: r.profile_image,
      banner: r.banner_image,
      city: r.business_city,
      state: r.business_state,
      description: r.business_description,
      category: r.business_category,
      email: r.email,
      mobile: r.mobile,
      instagram: r.instagram_url,
      since: r.registration_date,
    },
  };
});

export type StoreReview = { id: number; name: string; rating: number; title: string | null; review: string; product_name: string; created_at: string };

export async function getStoreReviews(ownerId: number, limit = 6): Promise<StoreReview[]> {
  return query<StoreReview>(
    `SELECT r.id, r.name, r.rating, r.title, r.review, p.name AS product_name, r.created_at
     FROM product_reviews r JOIN product_list p ON p.id = r.product_id
     WHERE p.eb_vendor_id = ? AND r.status = 1 AND p.status = 1 AND p.delete_flag = 0
     ORDER BY r.rating DESC, r.created_at DESC LIMIT ?`,
    [ownerId, limit],
  );
}

export async function getStoreGallery(ownerId: number, limit = 8): Promise<string[]> {
  const rows = await query<{ url: string }>(
    `SELECT DISTINCT url FROM (
       SELECT p.image_path AS url, p.id AS pid, 0 AS ord FROM product_list p WHERE p.eb_vendor_id = ? AND p.status = 1 AND p.delete_flag = 0
       UNION ALL
       SELECT i.image_url AS url, p.id AS pid, i.image_order AS ord FROM product_image i JOIN product_list p ON i.product_id = p.id
       WHERE p.eb_vendor_id = ? AND p.status = 1 AND p.delete_flag = 0
     ) x ORDER BY ord, pid LIMIT ?`,
    [ownerId, ownerId, limit],
  );
  return rows.map((r) => r.url).filter(Boolean);
}

export async function getStoreStats(ownerId: number): Promise<{ products: number; orders: number; rating: number }> {
  const r = await one<{ products: number; orders: number; rating: number | null }>(
    `SELECT (SELECT COUNT(*) FROM product_list WHERE eb_vendor_id = ? AND status = 1 AND delete_flag = 0) AS products,
            (SELECT COUNT(*) FROM order_list WHERE source_user_id = ?) AS orders,
            (SELECT AVG(r.rating) FROM product_reviews r JOIN product_list p ON p.id = r.product_id WHERE p.eb_vendor_id = ? AND r.status = 1) AS rating`,
    [ownerId, ownerId, ownerId],
  );
  return { products: Number(r?.products ?? 0), orders: Number(r?.orders ?? 0), rating: Number(r?.rating ?? 0) };
}
