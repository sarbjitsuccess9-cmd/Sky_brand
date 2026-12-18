import "server-only";
import { cache } from "react";
import { query, one } from "@/lib/db";
import { slugify, idSlug } from "@/lib/format";
import { storeListedSql } from "@/features/privacy/prefs";
import { resolveImage } from "@/lib/media";
import { jsonList, type Faq } from "./queries";
import { seoNum } from "./settings";

// Programmatic local pages (/in/[state][/city[/category]]). Every number and listing comes from the DB; a page is only
// indexable when it has enough real items (or, for states, curated guidance) and is not a near-duplicate of its parent.
export type Guide = { id: number; slug: string; name: string; kind: "state" | "ut"; gst_code: string | null; capital: string | null; region: string | null; strengths: string | null; guidance: string | null; single_window: string | null; cities: string[]; faq: Faq[] };
type GuideRow = Omit<Guide, "cities" | "faq"> & { cities: string | null; faq: string | null };

export const listGuides = cache(async (): Promise<Guide[]> => {
  const rows = await query<GuideRow>("SELECT * FROM sky_local_guides ORDER BY name");
  return rows.map((r) => ({ ...r, cities: (r.cities ?? "").split(",").map((c) => c.trim()).filter(Boolean), faq: jsonList<Faq>(r.faq) }));
});
export const getGuide = async (slug: string) => (await listGuides()).find((g) => g.slug === slug) ?? null;

export type LocalStore = { id: number; slug: string; name: string; city: string | null; state: string | null; category: string | null; image: string; tagline: string; products: number };
export type LocalItem = { kind: "store" | "product" | "course" | "webinar" | "expert" | "warehouse"; key: string; name: string; path: string; image?: string; sub?: string };

const PUBLIC_STORE = storeListedSql("anon", "e.id");

/** Published, publicly listed stores (privacy: directory_visibility = public) in a state / city. */
export async function localStores(state: string, city = ""): Promise<LocalStore[]> {
  const rows = await query<{ id: number; subdomain: string; business_name: string | null; title: string | null; business_city: string | null; business_state: string | null; business_category: string | null; settings: string | null; profile_image: string | null; products: number }>(
    `SELECT e.id, w.subdomain, e.business_name, w.title, e.business_city, e.business_state, e.business_category, w.settings, e.profile_image,
            (SELECT COUNT(*) FROM product_list p WHERE p.eb_vendor_id = e.id AND p.status = 1 AND p.delete_flag = 0) AS products
     FROM user_websites w JOIN eb_vendor_list e ON e.id = w.user_id AND e.is_active = 1
     WHERE w.is_published = 1 AND ${PUBLIC_STORE} AND LOWER(e.business_state) = LOWER(?) AND (? = '' OR LOWER(e.business_city) = LOWER(?))
     ORDER BY e.is_featured DESC, w.id DESC LIMIT 200`,
    [state, city, city],
  );
  return rows.map((r) => {
    let tagline = "";
    try { tagline = (JSON.parse(r.settings ?? "{}") as { tagline?: string }).tagline ?? ""; } catch { /* ignore */ }
    return { id: r.id, slug: r.subdomain, name: r.business_name ?? r.title ?? r.subdomain, city: r.business_city, state: r.business_state, category: r.business_category, image: resolveImage(r.profile_image), tagline, products: Number(r.products) };
  });
}

/** Distinct states / cities that really have listed stores, webinars, experts or warehouses — used for sitemap + discovery. */
export const placesWithItems = cache(async (): Promise<{ state: string; city: string | null; n: number }[]> => {
  const rows = await query<{ state: string; city: string | null; n: number }>(
    `SELECT state, city, SUM(n) AS n FROM (
        SELECT e.business_state AS state, e.business_city AS city, COUNT(*) AS n FROM user_websites w JOIN eb_vendor_list e ON e.id = w.user_id AND e.is_active = 1
          WHERE w.is_published = 1 AND ${PUBLIC_STORE} AND e.business_state IS NOT NULL AND e.business_state <> '' GROUP BY 1, 2
        UNION ALL SELECT state, city, COUNT(*) FROM webinars WHERE status = 'published' AND state IS NOT NULL AND state <> '' GROUP BY 1, 2
        UNION ALL SELECT state, city, COUNT(*) FROM sky_stores WHERE is_active = 1 AND state <> '' GROUP BY 1, 2
     ) t GROUP BY state, city`,
  ).catch(() => []);
  return rows.map((r) => ({ ...r, n: Number(r.n) }));
});

export type LocalBundle = { stores: LocalStore[]; products: LocalItem[]; webinars: LocalItem[]; warehouses: LocalItem[]; experts: LocalItem[]; courses: LocalItem[]; all: LocalItem[] };

/** Everything real we can list for a place. `city` empty = whole state. */
export async function localBundle(state: string, city = "", category = ""): Promise<LocalBundle> {
  let stores = await localStores(state, city);
  if (category) stores = stores.filter((s) => (s.category ?? "").replace(/_/g, "-").toLowerCase() === category.toLowerCase());
  const ids = stores.map((s) => s.id);
  const products: LocalItem[] = ids.length
    ? (await query<{ id: number; name: string; image: string | null; eb: number }>(
        `SELECT p.id, p.name, p.image_path AS image, p.eb_vendor_id AS eb FROM product_list p WHERE p.eb_vendor_id IN (${ids.map(() => "?").join(",")}) AND p.status = 1 AND p.delete_flag = 0 ORDER BY p.id DESC LIMIT 12`, ids,
      )).map((p) => ({ kind: "product", key: `p${p.id}`, name: p.name, path: `/shop/p/${idSlug(p.id, p.name)}`, image: resolveImage(p.image) }))
    : [];
  const webinars: LocalItem[] = category ? [] : (await query<{ slug: string; title: string; cover: string | null; city: string | null; starts_at: string }>(
    `SELECT slug, title, cover, city, starts_at FROM webinars WHERE status = 'published' AND LOWER(state) = LOWER(?) AND (? = '' OR LOWER(city) = LOWER(?)) ORDER BY starts_at DESC LIMIT 6`, [state, city, city],
  ).catch(() => [])).map((w) => ({ kind: "webinar", key: `w${w.slug}`, name: w.title, path: `/webinars/${w.slug}`, image: w.cover ? resolveImage(w.cover) : undefined, sub: w.city ?? undefined }));
  const warehouses: LocalItem[] = category ? [] : (await query<{ slug: string; name: string; city: string; kind: string; image: string | null }>(
    `SELECT slug, name, city, kind, image FROM sky_stores WHERE is_active = 1 AND LOWER(state) = LOWER(?) AND (? = '' OR LOWER(city) = LOWER(?)) ORDER BY sort_order LIMIT 6`, [state, city, city],
  ).catch(() => [])).map((w) => ({ kind: "warehouse", key: `s${w.slug}`, name: w.name, path: "/warehousing", image: w.image ? resolveImage(w.image) : undefined, sub: `${w.kind} · ${w.city}` }));
  const experts: LocalItem[] = category || !city ? [] : (await query<{ slug: string; name: string; title: string; photo: string | null }>(
    `SELECT slug, name, title, photo FROM consultants WHERE is_active = 1 AND listing_status = 'approved' AND LOWER(city) = LOWER(?) LIMIT 6`, [city],
  ).catch(() => [])).map((x) => ({ kind: "expert", key: `x${x.slug}`, name: x.name, path: `/experts/${x.slug}`, image: x.photo ? resolveImage(x.photo) : undefined, sub: x.title }));
  const storeItems: LocalItem[] = stores.map((s) => ({ kind: "store", key: `s${s.id}`, name: s.name, path: `/store/${s.slug}`, image: s.image, sub: [s.city, s.tagline].filter(Boolean).join(" · ") }));
  const all = [...storeItems, ...products, ...webinars, ...warehouses, ...experts];
  return { stores, products, webinars, warehouses, experts, courses: [], all };
}

export type Gate = { indexable: boolean; reason: string; items: number };

/**
 * Quality gate (anti doorway-page). State: indexable when it has curated guidance (unique content). City / category: needs ≥ N real
 * items (stores, webinars, warehouses, experts — products only count with their store) AND must not list exactly the same
 * items as its parent page. Thresholds: Admin → SEO → Settings (local_min_items, local_min_city_items).
 */
export async function localGate(level: "state" | "city" | "category", b: LocalBundle, parent: LocalBundle | null, hasGuidance: boolean): Promise<Gate> {
  const real = b.stores.length + b.webinars.length + b.warehouses.length + b.experts.length;
  if (level === "state") {
    const min = await seoNum("local_min_items", 3);
    if (hasGuidance) return { indexable: true, reason: "curated state guidance", items: real };
    return real >= min ? { indexable: true, reason: "enough real items", items: real } : { indexable: false, reason: `only ${real} real items (< ${min}) and no guidance`, items: real };
  }
  const min = await seoNum("local_min_city_items", 3);
  if (real < min) return { indexable: false, reason: `only ${real} real items (< ${min})`, items: real };
  if (parent) {
    const mine = new Set(b.all.map((i) => i.key));
    const theirs = new Set(parent.all.map((i) => i.key));
    if (mine.size === theirs.size && [...mine].every((k) => theirs.has(k))) return { indexable: false, reason: "same listings as parent page (near-duplicate)", items: real };
  }
  return { indexable: true, reason: "enough unique real items", items: real };
}

export const stateSlug = (s: string) => slugify(s);

/** Resolve "/in/<state>/<city>/<x>" third segment: business type slug, sector slug, or marketplace category name. */
export async function resolveCategory(slug: string): Promise<{ slug: string; name: string } | null> {
  const t = await one<{ slug: string; name: string }>("SELECT slug, name FROM sky_business_types WHERE slug = ? LIMIT 1", [slug]);
  if (t) return t;
  const s = await one<{ slug: string; name: string }>("SELECT slug, name FROM sky_business_sectors WHERE slug = ? LIMIT 1", [slug]);
  return s;
}

export type StateIdea = { slug: string; name: string; tagline: string | null; investment_min: number | null; investment_max: number | null; time_to_launch: string | null };

/** Business types that fit what a state is known for (matched on its "strengths" words, from real directory data); falls back to the featured ones. */
export async function stateIdeas(strengths: string | null, limit = 9): Promise<StateIdea[]> {
  const words = [...new Set((strengths ?? "").toLowerCase().split(/[^a-z]+/).filter((w) => w.length >= 5 && !["and", "based", "led", "other", "production"].includes(w)))].slice(0, 8);
  const cols = "slug, name, tagline, investment_min, investment_max, time_to_launch";
  let rows: StateIdea[] = [];
  if (words.length) {
    const like = words.flatMap((w) => [`%${w}%`, `%${w}%`, `%${w}%`]);
    rows = await query<StateIdea>(
      `SELECT ${cols} FROM sky_business_types WHERE is_active = 1 AND (${words.map(() => "name LIKE ? OR sector LIKE ? OR description LIKE ?").join(" OR ")}) ORDER BY is_featured DESC, sort_order, id LIMIT ?`,
      [...like, limit],
    ).catch(() => []);
  }
  if (rows.length < 6) {
    const more = await query<StateIdea>(`SELECT ${cols} FROM sky_business_types WHERE is_active = 1 ORDER BY is_featured DESC, sort_order, id LIMIT ?`, [limit]).catch(() => []);
    const seen = new Set(rows.map((r) => r.slug));
    for (const m of more) if (rows.length < limit && !seen.has(m.slug)) rows.push(m);
  }
  return rows.slice(0, limit);
}
