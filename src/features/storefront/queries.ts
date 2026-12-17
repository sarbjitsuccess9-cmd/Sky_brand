import "server-only";
import { cache } from "react";
import { one, query } from "@/lib/db";
import { parseSettings, type StorefrontSettings } from "./types";
import { themeFor, type StoreTheme } from "./theme";
import { parseTokens, type ThemeTokens } from "./tokens";
import { resolveImage } from "@/lib/media";
import { getSession } from "@/lib/session";
import { contactAccess } from "@/features/privacy/contact";
import { currentAudience, getPrefs, storeListedSql, type Audience } from "@/features/privacy/prefs";

// Storefront reads. Tables: user_websites, website_templates, sky_storefront_themes, eb_vendor_list, product_list,
// product_image, product_reviews.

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
  /** Labelled sample storefront (browse-only). Shown only while the admin switch is on; never indexed. */
  isSample: boolean;
  settings: StorefrontSettings;
  template: Template | null;
  /** Owner's design tokens (sky_storefront_themes); {} = template defaults. */
  tokens: ThemeTokens;
  theme: StoreTheme;
  /** Phone / email / WhatsApp / Instagram are only filled in when this viewer may see them (privacy policy). Otherwise the page offers chat. */
  contactOpen: boolean;
  /** Show the customer-only "Urgent? Call" button (private store, viewer is a shopper or a visitor — never another business). */
  urgentOk: boolean;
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
  is_sample: number;
};

export const getStoreBySlug = cache(async (slug: string): Promise<Store | null> => {
  const r = await one<Row>(
    `SELECT w.id AS website_id, w.user_id, w.subdomain, w.title, w.settings, w.is_published, w.template_id,
            e.business_name, e.name AS owner_name, e.profile_image, e.banner_image, e.business_city, e.business_state,
            e.business_description, e.business_category, e.email, e.mobile, e.instagram_url, e.registration_date, e.is_active, w.is_sample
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
  const tokens = await getStoreTokens(r.website_id);
  // Privacy: the owner's own contact details are shown only to the owner, staff, or (when the owner switched "public contact" on) shoppers.
  const viewer = await getSession();
  const prefs = await getPrefs("entrepreneur", r.user_id);
  const contactOpen = contactAccess({ role: viewer?.role ?? null, id: viewer?.uid ?? null }, { role: "entrepreneur", id: r.user_id }, "storefront", { publicContact: prefs.public_contact }) === "full";
  if (!contactOpen) settings.contact = {};
  return {
    websiteId: r.website_id,
    ownerId: r.user_id,
    slug: r.subdomain,
    title: r.title ?? r.business_name ?? "Store",
    isPublished: r.is_published === 1,
    isActive: r.is_active === 1,
    isSample: Number(r.is_sample) === 1,
    settings: { ...settings, template: tslug },
    template,
    tokens,
    theme: themeFor(tslug, template?.config, settings.accent, tokens),
    contactOpen,
    urgentOk: !contactOpen && (!viewer || viewer.role === "customer"),
    business: {
      name: r.business_name ?? r.title ?? "Store",
      owner: r.owner_name,
      logo: r.profile_image,
      banner: r.banner_image,
      city: r.business_city,
      state: r.business_state,
      description: r.business_description,
      category: r.business_category,
      email: contactOpen ? r.email : "",
      mobile: contactOpen ? r.mobile : "",
      instagram: contactOpen ? r.instagram_url : null,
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

export type LiveStore = {
  slug: string;
  name: string;
  city: string | null;
  state: string | null;
  category: string | null;
  logo: string | null;
  heroImage: string;
  headline: string;
  tagline: string;
  template: string;
  products: number;
  orders: number;
  rating: number;
  featured: boolean;
  since: string | null;
};

type LiveRow = {
  subdomain: string;
  title: string | null;
  settings: string | null;
  template_slug: string | null;
  business_name: string | null;
  business_city: string | null;
  business_state: string | null;
  business_category: string | null;
  business_description: string | null;
  profile_image: string | null;
  is_featured: number;
  registration_date: string | null;
  products: number;
  orders: number;
  rating: number | null;
};

/** Every published, active storefront — /stores directory, business-type pages ("live stores on this design"). */
export async function listLiveStores(f: { template?: string; city?: string; q?: string; limit?: number; audience?: Audience } = {}): Promise<LiveStore[]> {
  // Privacy: only stores whose owner chose to be listed for this viewer (sky_privacy_prefs.directory_visibility). Entrepreneurs never see other entrepreneurs here unless "public".
  const listed = storeListedSql(f.audience ?? (await currentAudience()), "e.id");
  const rows = await query<LiveRow>(
    `SELECT w.subdomain, w.title, w.settings, t.slug AS template_slug, e.business_name, e.business_city, e.business_state, e.business_category,
            e.business_description, e.profile_image, e.is_featured, e.registration_date,
            (SELECT COUNT(*) FROM product_list p WHERE p.eb_vendor_id = e.id AND p.status = 1 AND p.delete_flag = 0) AS products,
            (SELECT COUNT(*) FROM order_list o WHERE o.source_user_id = e.id) AS orders,
            (SELECT AVG(r.rating) FROM product_reviews r JOIN product_list p ON p.id = r.product_id WHERE p.eb_vendor_id = e.id AND r.status = 1) AS rating
     FROM user_websites w
     JOIN eb_vendor_list e ON e.id = w.user_id AND e.is_active = 1
     LEFT JOIN website_templates t ON t.id = w.template_id
     WHERE w.is_published = 1 AND ${listed}
       AND (? = '' OR e.business_city = ?)
       AND (? = '' OR e.business_name LIKE ? OR e.business_description LIKE ? OR e.business_category LIKE ? OR w.title LIKE ?)
     ORDER BY e.is_featured DESC, orders DESC, w.id DESC
     LIMIT 300`,
    [f.city ?? "", f.city ?? "", f.q ?? "", `%${f.q ?? ""}%`, `%${f.q ?? ""}%`, `%${f.q ?? ""}%`, `%${f.q ?? ""}%`],
  );
  const stores = rows.map((r) => {
    const s = parseSettings(r.settings, { headline: r.business_name ?? r.title ?? "", intro: r.business_description ?? "" });
    return {
      slug: r.subdomain,
      name: r.business_name ?? r.title ?? r.subdomain,
      city: r.business_city,
      state: r.business_state,
      category: r.business_category,
      logo: r.profile_image ? resolveImage(r.profile_image) : null,
      heroImage: resolveImage(s.heroImage),
      headline: s.headline,
      tagline: s.tagline,
      template: s.template || r.template_slug || "aurora",
      products: Number(r.products),
      orders: Number(r.orders),
      rating: Number(r.rating ?? 0),
      featured: r.is_featured === 1,
      since: r.registration_date,
    } satisfies LiveStore;
  });
  const filtered = f.template ? stores.filter((s) => s.template === f.template) : stores;
  return filtered.slice(0, f.limit ?? 300);
}

/** Design tokens saved in Engine → Storefront. Empty when the owner never customised (or before migration 056). */
export async function getStoreTokens(websiteId: number): Promise<ThemeTokens> {
  try {
    const row = await one<{ tokens: string | null }>("SELECT tokens FROM sky_storefront_themes WHERE website_id = ?", [websiteId]);
    return parseTokens(row?.tokens ?? null);
  } catch {
    return {};
  }
}

export type FontRow = { family: string; category: "sans" | "serif" | "display" | "mono" | "script"; weights: string };

/** Fonts the editor offers (sky_fonts), falling back to the code list. */
export async function listFonts(): Promise<FontRow[]> {
  try {
    const rows = await query<FontRow>("SELECT family, category, weights FROM sky_fonts WHERE is_active = 1 ORDER BY sort_order, family");
    if (rows.length) return rows;
  } catch {
    /* table not migrated yet */
  }
  const { FONTS } = await import("./fonts");
  return FONTS;
}
