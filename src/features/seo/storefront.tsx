import { storeAddress } from "@/lib/storeHost";
import "server-only";
import { one } from "@/lib/db";
import { storeListedSql } from "@/features/privacy/prefs";
import { toNumber, idSlug } from "@/lib/format";
import type { Store } from "@/features/storefront/queries";
import type { ProductCardData } from "@/features/catalog/queries";
import { buildMetadata } from "./metadata";
import { JsonLd, storeLd } from "./jsonld";
import { truncate } from "./site";

// Storefront SEO: automatic titles / descriptions / JSON-LD from brand data, overridable by the owner (sky_seo_store).
export type StoreSeo = { meta_title: string | null; meta_description: string | null; keywords: string | null; og_image: string | null; noindex: number };

export async function getStoreSeo(scope: "store" | "product", refId: number): Promise<StoreSeo | null> {
  try {
    return await one<StoreSeo>("SELECT meta_title, meta_description, keywords, og_image, noindex FROM sky_seo_store WHERE scope = ? AND ref_id = ?", [scope, refId]);
  } catch { return null; }
}

/** Stores the owner hid from the directory are reachable by link but must not be indexed (privacy setting). */
async function isListedPublicly(ownerId: number): Promise<boolean> {
  const r = await one<{ ok: number }>(`SELECT (${storeListedSql("anon", "?")}) AS ok`, [ownerId]).catch(() => null);
  return Number(r?.ok) === 1;
}

export async function storeMetadata(store: Store) {
  const seo = await getStoreSeo("store", store.websiteId);
  const b = store.business;
  const where = [b.city, b.state].filter(Boolean).join(", ");
  const title = seo?.meta_title || `${b.name} — ${store.settings.tagline || (where ? `Official store in ${where}` : "Official store")}`;
  const description = seo?.meta_description || truncate(store.settings.intro || b.description || `Shop ${b.name}${where ? ` from ${where}` : ""} on Sky Brand.`, 160);
  const noindex = !store.isPublished || !store.isActive || seo?.noindex === 1 || !(await isListedPublicly(store.ownerId));
  return buildMetadata({ title, description, path: storeAddress(store.slug), image: seo?.og_image || store.settings.heroImage, keywords: seo?.keywords, noindex, absoluteTitle: true, kicker: where || "Storefront" });
}

export async function storeProductMetadata(p: { id: number; name: string; headline: string | null; seller_name: string; image_path: string }) {
  const seo = await getStoreSeo("product", p.id);
  return buildMetadata({
    title: seo?.meta_title || `${p.name} — ${p.seller_name}`,
    description: seo?.meta_description || p.headline || `${p.name} from ${p.seller_name} on Sky Brand.`,
    // The marketplace page is the canonical home of a product; the in-store view points to it.
    path: `/shop/p/${idSlug(p.id, p.name)}`, image: seo?.og_image || p.image_path, keywords: seo?.keywords, noindex: seo?.noindex === 1, absoluteTitle: true,
  });
}

/** Store + product list JSON-LD. Phone is included only when the owner made contact public (privacy prefs). */
export async function StoreJsonLd({ store, products, rating }: { store: Store; products: ProductCardData[]; rating?: { value: number; count: number } | null }) {
  const pref = await one<{ public_contact: number }>("SELECT public_contact FROM sky_privacy_prefs WHERE user_role = 'entrepreneur' AND user_id = ?", [store.ownerId]).catch(() => null);
  const b = store.business;
  return (
    <JsonLd
      data={storeLd({
        name: b.name, description: truncate(store.settings.intro || b.description || b.name, 300), path: storeAddress(store.slug), image: store.settings.heroImage, city: b.city, state: b.state,
        phone: pref?.public_contact ? store.settings.contact.phone ?? null : null, since: b.since, rating,
        products: products.slice(0, 24).map((p) => ({ name: p.name, path: `/shop/p/${idSlug(p.id, p.name)}`, price: toNumber(p.price), image: p.image_path })),
      })}
    />
  );
}
