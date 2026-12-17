import "server-only";
import { cache } from "react";
import { exec, one, query, transaction } from "@/lib/db";
import { memo } from "@/lib/memo";
import { resolveImage } from "@/lib/media";
import { parseSettings } from "@/features/storefront/types";

// Sample content: clearly labelled example storefronts + browse-only products (migration 135, seed 136).
//  * Owner row: is_sample = 1, is_active = 0, unusable password, .invalid email. Website: is_sample = 1, is_published = 0.
//  * Product: is_sample = 1 and status = 2 — NOT 1 — so every existing "status = 1" query (shop, search, ranking, sitemap, cart, JSON-LD,
//    MLM, supply, Engine, Seller Hub …) ignores it. Only the sample-aware pages (store, store product, product page, /stores and the
//    business-type page) read it, through the helpers below, and only while the admin switch is on.
//  * Admin → SEO & content → Sample content switches them off (hidden, reversible) or deletes them for good.

export const SAMPLE_PREFIX = "SMPL-";

/** Is the "show sample brands" switch on? Short cache (15 s) so the switch takes effect quickly on every server process. */
export const samplesVisible = cache(async (): Promise<boolean> => {
  try {
    return await memo("content:samples_visible", 15_000, async () => {
      const r = await one<{ v: string }>("SELECT v FROM sky_content_settings WHERE k = 'samples_visible'");
      return r ? r.v !== "0" : true;
    }, ["sky_content_settings"]);
  } catch {
    return false; // tables not migrated yet → no samples
  }
});

export type SampleStats = { visible: boolean; brands: number; products: number };
export async function sampleStats(): Promise<SampleStats> {
  const [visible, r] = await Promise.all([
    samplesVisible(),
    one<{ brands: number; products: number }>("SELECT (SELECT COUNT(*) FROM eb_vendor_list WHERE is_sample = 1) AS brands, (SELECT COUNT(*) FROM product_list WHERE is_sample = 1) AS products").catch(() => null),
  ]);
  return { visible, brands: Number(r?.brands ?? 0), products: Number(r?.products ?? 0) };
}

export async function setSamplesVisible(on: boolean, staffId: number | null) {
  await exec(
    "INSERT INTO sky_content_settings (k, v, updated_by) VALUES ('samples_visible', ?, ?) ON DUPLICATE KEY UPDATE v = VALUES(v), updated_by = VALUES(updated_by)",
    [on ? "1" : "0", staffId],
  );
}

/** Permanently removes every sample brand, website and product (and their images/design tokens). Real rows are never touched: only is_sample = 1 rows with a SMPL- owner id. */
export async function deleteAllSamples(): Promise<{ brands: number; products: number }> {
  return transaction(async (conn) => {
    const owners = await query<{ id: number }>("SELECT id FROM eb_vendor_list WHERE is_sample = 1 AND user_id LIKE ?", [`${SAMPLE_PREFIX}%`], conn);
    const ids = owners.map((o) => o.id);
    if (!ids.length) return { brands: 0, products: 0 };
    const prods = await query<{ id: number }>("SELECT id FROM product_list WHERE is_sample = 1 AND eb_vendor_id IN (?)", [ids], conn);
    const pids = prods.map((p) => p.id);
    if (pids.length) {
      await exec("DELETE FROM product_image WHERE product_id IN (?)", [pids.map(String)], conn).catch(() => undefined);
      await exec("DELETE FROM product_list WHERE id IN (?)", [pids], conn);
    }
    const sites = await query<{ id: number }>("SELECT id FROM user_websites WHERE is_sample = 1 AND user_id IN (?)", [ids], conn);
    if (sites.length) {
      await exec("DELETE FROM sky_storefront_themes WHERE website_id IN (?)", [sites.map((s) => s.id)], conn).catch(() => undefined);
      await exec("DELETE FROM user_websites WHERE id IN (?)", [sites.map((s) => s.id)], conn);
    }
    await exec("DELETE FROM eb_vendor_list WHERE id IN (?) AND is_sample = 1", [ids], conn);
    return { brands: ids.length, products: pids.length };
  });
}

export type SampleStore = { slug: string; name: string; city: string | null; state: string | null; category: string | null; logo: string | null; heroImage: string; tagline: string; headline: string; products: number };

/** The sample storefronts, for /stores and business-type pages. Empty when the switch is off. `sector` narrows to one sector's brands. */
export const listSampleStores = cache(async (f: { sector?: string; limit?: number } = {}): Promise<SampleStore[]> => {
  if (!(await samplesVisible())) return [];
  const rows = await query<{ subdomain: string; title: string | null; settings: string | null; business_name: string | null; business_city: string | null; business_state: string | null; business_category: string | null; profile_image: string | null; business_description: string | null; products: number }>(
    `SELECT w.subdomain, w.title, w.settings, e.business_name, e.business_city, e.business_state, e.business_category, e.profile_image, e.business_description,
            (SELECT COUNT(*) FROM product_list p WHERE p.eb_vendor_id = e.id AND p.is_sample = 1 AND p.status = 2 AND p.delete_flag = 0) AS products
     FROM user_websites w JOIN eb_vendor_list e ON e.id = w.user_id
     WHERE w.is_sample = 1 AND e.is_sample = 1 AND (? = '' OR e.industry_sector = ?)
     ORDER BY w.id LIMIT ?`,
    [f.sector ?? "", f.sector ?? "", f.limit ?? 24],
  ).catch(() => []);
  return rows.map((r) => {
    const s = parseSettings(r.settings, { headline: r.business_name ?? r.title ?? "", intro: r.business_description ?? "" });
    return { slug: r.subdomain, name: (r.business_name ?? r.title ?? r.subdomain).replace(/ \(Sample\)$/, ""), city: r.business_city, state: r.business_state, category: r.business_category, logo: r.profile_image ? resolveImage(r.profile_image) : null, heroImage: resolveImage(s.heroImage), tagline: s.tagline, headline: s.headline, products: Number(r.products) };
  });
});
