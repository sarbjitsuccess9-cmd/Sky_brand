import { publicVideos } from "@/features/youtube/queries";
import "server-only";
import { query } from "@/lib/db";
import { idSlug, slugify } from "@/lib/format";
import { storeListedSql } from "@/features/privacy/prefs";
import { resolveImage } from "@/lib/media";
import { absUrl, isoOf } from "./site";
import { LIVE } from "./queries";
import { TOPICS, listedByCategory } from "./insights";
import { getGuide, listGuides, localBundle, localGate, localStores, placesWithItems, resolveCategory, stateSlug } from "./local";

// URL inventory behind /sitemap.xml (index), /sitemap/<kind>-<n>.xml chunks, the daily job and llms.txt.
export const CHUNK = 5000;
export type SitemapEntry = { loc: string; lastmod?: string; images?: string[]; video?: { title: string; description: string; thumbnail: string; content?: string; player?: string; duration?: number | null }; changefreq?: string; priority?: number };
export const KINDS = ["pages", "posts", "products", "categories", "business", "stores", "courses", "webinars", "experts", "local", "videos", "offers", "portfolios"] as const;
export type Kind = (typeof KINDS)[number];

const PUB_STORE = storeListedSql("anon", "e.id");
const stat = (path: string, lastmod?: string, priority?: number): SitemapEntry => ({ loc: absUrl(path), lastmod, priority });

async function pagesEntries(): Promise<SitemapEntry[]> {
  const out: SitemapEntry[] = ["/", "/shop", "/shop/deals", "/stores", "/business", "/ideas", "/services", "/learn", "/experts", "/you", "/mlm", "/warehousing", "/start", "/support", "/blog", "/blog/vlogs", "/faq", "/compare", "/what-we-provide", "/about", "/legal", "/future", "/automate-my-business", "/help/tutorials", "/opportunities", "/occasions", "/pricing", "/why-sky-brand", "/insights", "/influencers", "/advertise", "/partner", "/webinars"].map((p) => stat(p, undefined, p === "/" ? 1 : 0.8));
  const pages = await query<{ slug: string; kind: string; updated_at: string }>("SELECT slug, kind, updated_at FROM sky_pages WHERE status = 'published'").catch(() => []);
  for (const p of pages) out.push(stat(p.kind === "legal" ? `/legal/${p.slug.replace(/^legal-/, "")}` : p.kind === "about" ? "/about" : "/what-we-provide", isoOf(p.updated_at), 0.5));
  const comp = await query<{ slug: string; reviewed_on: string | null }>("SELECT slug, reviewed_on FROM sky_competitors WHERE status = 'published'").catch(() => []);
  for (const c of comp) out.push(stat(`/compare/${c.slug}`, isoOf(c.reviewed_on ?? undefined), 0.7));
  const faqCats = await query<{ category: string; d: string }>("SELECT category, MAX(updated_at) AS d FROM sky_faqs WHERE status = 'published' GROUP BY category").catch(() => []);
  for (const f of faqCats) out.push(stat(`/faq/${slugify(f.category)}`, isoOf(f.d), 0.5));
  const vent = await query<{ slug: string; updated_at: string }>("SELECT slug, updated_at FROM sky_ventures WHERE is_published = 1").catch(() => []);
  for (const v of vent) out.push(stat(`/future/${v.slug}`, isoOf(v.updated_at), 0.6));
  const tuts = await query<{ slug: string; updated_at: string }>("SELECT slug, updated_at FROM sky_tours WHERE status = 'published' AND panel <> 'admin'").catch(() => []); // TV: public tutorials
  for (const t of tuts) out.push(stat(`/help/tutorials/${t.slug}`, isoOf(t.updated_at), 0.5));
  const jobs = await query<{ slug: string; updated_at: string }>("SELECT slug, updated_at FROM sky_opportunities WHERE status = 'open' AND (apply_by IS NULL OR apply_by >= CURDATE()) AND category <> 'talent-pool'").catch(() => []); // H: open roles (JobPosting pages)
  for (const j of jobs) out.push(stat(`/opportunities/${j.slug}`, isoOf(j.updated_at), 0.6));
  const ideas = await query<{ slug: string; updated_at: string }>("SELECT slug, updated_at FROM sky_ideas WHERE status = 'published'").catch(() => []);
  for (const i of ideas) out.push(stat(`/ideas/${i.slug}`, isoOf(i.updated_at), 0.6));
  const occs = await query<{ slug: string; updated_at: string }>("SELECT slug, updated_at FROM sky_occasions WHERE enabled = 1").catch(() => []); // O: occasion story pages
  for (const o of occs) out.push(stat(`/occasions/${o.slug}`, isoOf(o.updated_at), 0.4));
  for (const t of TOPICS) { // /insights/<topic>; the live-counts page only when it has enough data to say something
    if (t.slug === "whats-listed" && !(await listedByCategory()).rows.length) continue;
    out.push(stat(`/insights/${t.slug}`, undefined, 0.6));
  }
  const svc = await query<{ slug: string; updated_at: string }>("SELECT slug, updated_at FROM sky_service_catalog WHERE status = 'published'").catch(() => []);
  for (const v of svc) out.push(stat(`/services/${v.slug}`, isoOf(v.updated_at), 0.6));
  const seen = new Set<string>();
  return out.filter((e) => (seen.has(e.loc) ? false : (seen.add(e.loc), true)));
}

async function videoEntries(): Promise<SitemapEntry[]> {
  const vids = await publicVideos(1000);
  const out: SitemapEntry[] = vids.length ? [stat("/videos", undefined, 0.6)] : [];
  for (const v of vids) out.push({
    loc: absUrl(`/videos/${v.slug}`), lastmod: isoOf(v.published_at ?? undefined), priority: 0.6,
    video: { title: v.title, description: v.description.slice(0, 2000), thumbnail: `https://i.ytimg.com/vi/${v.youtube_id}/hqdefault.jpg`, player: `https://www.youtube.com/embed/${v.youtube_id}` },
  });
  return out;
}

async function postsEntries(): Promise<SitemapEntry[]> {
  const rows = await query<{ slug: string; type: string; title: string; summary: string | null; hero_image: string | null; poster: string | null; video_url: string | null; duration_sec: number | null; published_at: string; updated_at: string | null }>(
    `SELECT p.slug, p.type, p.title, p.summary, p.hero_image, p.poster, p.video_url, p.duration_sec, p.published_at, p.updated_at FROM sky_posts p WHERE ${LIVE} ORDER BY p.id`,
  ).catch(() => []);
  return rows.map((r) => {
    const loc = absUrl(`/blog/${r.slug}`);
    const img = r.hero_image || r.poster;
    return {
      loc, lastmod: isoOf(r.updated_at ?? r.published_at), priority: 0.6, images: img ? [absUrl(resolveImage(img))] : undefined,
      video: r.video_url ? { title: r.title, description: r.summary ?? r.title, thumbnail: absUrl(resolveImage(r.poster || r.hero_image)), content: absUrl(r.video_url), duration: r.duration_sec } : undefined,
    };
  });
}

async function productEntries(offset: number, limit: number): Promise<SitemapEntry[]> {
  const rows = await query<{ id: number; name: string; image_path: string | null; d: string | null }>(
    `SELECT p.id, p.name, p.image_path, COALESCE(p.date_updated, p.date_created) AS d FROM product_list p
     LEFT JOIN sky_product_channels c ON c.product_id = p.id
     WHERE p.status = 1 AND p.delete_flag = 0 AND NOT (c.channel = 'mlm_special' AND c.approved = 0) ORDER BY p.id LIMIT ? OFFSET ?`, [limit, offset],
  );
  return rows.map((r) => ({ loc: absUrl(`/shop/p/${idSlug(r.id, r.name)}`), lastmod: isoOf(r.d ?? undefined), priority: 0.6, images: r.image_path ? [absUrl(resolveImage(r.image_path))] : undefined }));
}

async function categoryEntries(): Promise<SitemapEntry[]> {
  const rows = await query<{ id: number; name: string; d: string | null }>("SELECT id, name, COALESCE(date_updated, date_created) AS d FROM category_list WHERE status = 1 AND delete_flag = 0 ORDER BY id");
  return rows.map((r) => ({ loc: absUrl(`/shop/category/${idSlug(r.id, r.name)}`), lastmod: isoOf(r.d ?? undefined), priority: 0.7 }));
}

async function businessEntries(): Promise<SitemapEntry[]> {
  const [sec, types] = await Promise.all([query<{ slug: string }>("SELECT slug FROM sky_business_sectors ORDER BY id"), query<{ slug: string; image: string | null }>("SELECT slug, image FROM sky_business_types ORDER BY id")]);
  return [...sec.map((s) => stat(`/business/sector/${s.slug}`, undefined, 0.6)), ...types.map((t) => ({ ...stat(`/business/${t.slug}`, undefined, 0.6), images: t.image ? [absUrl(resolveImage(t.image))] : undefined }))];
}

async function storeEntries(): Promise<SitemapEntry[]> {
  // Published + publicly listed (privacy) the moment the owner publishes — no waiting for a rebuild.
  const rows = await query<{ subdomain: string; d: string | null; image: string | null }>(
    `SELECT w.subdomain, GREATEST(COALESCE(w.updated_at, w.published_at), COALESCE((SELECT MAX(COALESCE(p.date_updated, p.date_created)) FROM product_list p WHERE p.eb_vendor_id = e.id AND p.status = 1 AND p.delete_flag = 0), '1970-01-01')) AS d, e.profile_image AS image
     FROM user_websites w JOIN eb_vendor_list e ON e.id = w.user_id AND e.is_active = 1 WHERE w.is_published = 1 AND ${PUB_STORE} ORDER BY w.id`,
  );
  return rows.map((r) => ({ loc: absUrl(`/store/${r.subdomain}`), lastmod: isoOf(r.d ?? undefined), priority: 0.7, images: r.image ? [absUrl(resolveImage(r.image))] : undefined }));
}

/** Bookable pages (routes, rooms, services, events, listings): live offers of published, publicly listed stores. */
async function offerEntries(): Promise<SitemapEntry[]> {
  const rows = await query<{ subdomain: string; slug: string; d: string | null; image: string | null }>(
    `SELECT w.subdomain, o.slug, o.updated_at AS d, o.image FROM sky_offers o
       JOIN user_websites w ON w.user_id = o.eb_vendor_id AND w.is_published = 1 AND COALESCE(w.is_sample, 0) = 0
       JOIN eb_vendor_list e ON e.id = o.eb_vendor_id AND e.is_active = 1
      WHERE o.status = 'live' AND ${PUB_STORE} ORDER BY o.id LIMIT 20000`).catch(() => []);
  return rows.map((r) => ({ loc: absUrl(`/store/${r.subdomain}/o/${r.slug}`), lastmod: isoOf(r.d ?? undefined), priority: 0.6, images: r.image ? [absUrl(resolveImage(r.image))] : undefined }));
}

async function portfolioEntries(): Promise<SitemapEntry[]> {
  const rows = await query<{ slug: string; kind: string; d: string | null }>("SELECT slug, kind, updated_at AS d FROM sky_portfolios WHERE is_published = 1 ORDER BY id LIMIT 20000").catch(() => []);
  return rows.flatMap((r) => [{ loc: absUrl(`/p/${r.slug}`), lastmod: isoOf(r.d ?? undefined), priority: 0.5 }, ...(r.kind === "person" ? [{ loc: absUrl(`/p/${r.slug}/resume`), lastmod: isoOf(r.d ?? undefined), priority: 0.4 }] : [])]);
}

async function courseEntries(): Promise<SitemapEntry[]> {
  const rows = await query<{ slug: string; created_at: string; cover: string | null }>("SELECT slug, created_at, cover FROM tutorials WHERE status = 1 ORDER BY id");
  return rows.map((r) => ({ loc: absUrl(`/learn/${r.slug}`), lastmod: isoOf(r.created_at), priority: 0.6, images: r.cover ? [absUrl(resolveImage(r.cover))] : undefined }));
}

async function webinarEntries(): Promise<SitemapEntry[]> {
  const rows = await query<{ slug: string; updated_at: string }>("SELECT slug, updated_at FROM webinars WHERE status = 'published' ORDER BY id").catch(() => []);
  return [stat("/webinars", undefined, 0.7), ...rows.map((r) => stat(`/webinars/${r.slug}`, isoOf(r.updated_at), 0.6))];
}

async function expertEntries(): Promise<SitemapEntry[]> {
  const rows = await query<{ slug: string }>("SELECT slug FROM consultants WHERE is_active = 1 AND listing_status = 'approved' ORDER BY id");
  return rows.map((r) => stat(`/experts/${r.slug}`, undefined, 0.5));
}

/** Only pages that pass the quality gate are listed. */
export async function localEntries(): Promise<SitemapEntry[]> {
  const out: SitemapEntry[] = [stat("/in", undefined, 0.6)];
  const places = await placesWithItems();
  const guides = await listGuides();
  const stateBundles = new Map<string, Awaited<ReturnType<typeof localBundle>>>();
  for (const g of guides) {
    const b = await localBundle(g.name);
    stateBundles.set(g.slug, b);
    if ((await localGate("state", b, null, Boolean(g.guidance))).indexable) out.push(stat(`/in/${g.slug}`, undefined, 0.7));
  }
  const cities = new Map<string, { state: string; city: string }>();
  for (const p of places) if (p.city) cities.set(`${stateSlug(p.state)}/${slugify(p.city)}`, { state: p.state, city: p.city });
  for (const [key, c] of cities) {
    const g = guides.find((x) => x.slug === stateSlug(c.state));
    if (!g) continue;
    const b = await localBundle(c.state, c.city);
    if ((await localGate("city", b, stateBundles.get(g.slug) ?? null, true)).indexable) {
      out.push(stat(`/in/${key}`, undefined, 0.6));
      const cats = new Set(b.stores.map((s) => (s.category ?? "").replace(/_/g, "-")).filter(Boolean));
      for (const cat of cats) {
        const r = await resolveCategory(cat);
        if (!r) continue;
        const cb = await localBundle(c.state, c.city, cat);
        if ((await localGate("category", cb, b, true)).indexable) out.push(stat(`/in/${key}/${cat}`, undefined, 0.5));
      }
    }
  }
  void getGuide; void localStores;
  return out;
}

async function count(sql: string): Promise<number> {
  const r = await query<{ n: number }>(sql);
  return Number(r[0]?.n ?? 0);
}

/** Chunk list for the sitemap index. Products are the only kind that can exceed 5,000 and are paged in SQL. */
export async function sitemapIndex(): Promise<{ name: string; lastmod?: string }[]> {
  const prod = await count("SELECT COUNT(*) AS n FROM product_list WHERE status = 1 AND delete_flag = 0");
  const out: { name: string; lastmod?: string }[] = [];
  for (const k of KINDS) {
    const n = k === "products" ? Math.max(1, Math.ceil(prod / CHUNK)) : 1;
    for (let i = 1; i <= n; i++) out.push({ name: `${k}-${i}`, lastmod: await chunkStamp(k, i) });
  }
  return out;
}

/** Process start = the last deploy; the honest "last changed" for pages whose content lives in code, not the database. */
const DEPLOYED_AT = new Date().toISOString();
const stamps = new Map<string, { at: number; v: string }>();

/** Newest real change inside one chunk (cached 10 min). Falls back to the deploy time when the rows carry no date. */
async function chunkStamp(kind: Kind, chunk: number): Promise<string> {
  const key = `${kind}-${chunk}`;
  const hit = stamps.get(key);
  if (hit && Date.now() - hit.at < 600_000) return hit.v;
  let v = DEPLOYED_AT;
  try {
    if (kind === "products") {
      const r = await query<{ d: string | null }>("SELECT MAX(COALESCE(date_updated, date_created)) AS d FROM product_list WHERE status = 1 AND delete_flag = 0");
      v = isoOf(r[0]?.d ?? undefined) ?? DEPLOYED_AT;
    } else {
      v = newest(await sitemapEntries(kind, chunk)) ?? DEPLOYED_AT;
    }
  } catch { /* keep the deploy time */ }
  stamps.set(key, { at: Date.now(), v });
  return v;
}

const newest = (xs: SitemapEntry[]): string | undefined => xs.reduce<string | undefined>((m, e) => (e.lastmod && (!m || e.lastmod > m) ? e.lastmod : m), undefined);

/** Every URL carries a <lastmod>: its own date when the database has one, otherwise the newest date in its sitemap, otherwise the last deploy. */
export async function sitemapEntries(kind: Kind, chunk: number): Promise<SitemapEntry[]> {
  const xs = await rawEntries(kind, chunk);
  const fill = newest(xs) ?? DEPLOYED_AT;
  return xs.map((e) => (e.lastmod ? e : { ...e, lastmod: fill }));
}

async function rawEntries(kind: Kind, chunk: number): Promise<SitemapEntry[]> {
  const slice = (xs: SitemapEntry[]) => xs.slice((chunk - 1) * CHUNK, chunk * CHUNK);
  switch (kind) {
    case "pages": return slice(await pagesEntries());
    case "posts": return slice(await postsEntries());
    case "products": return productEntries((chunk - 1) * CHUNK, CHUNK);
    case "categories": return slice(await categoryEntries());
    case "business": return slice(await businessEntries());
    case "stores": return slice(await storeEntries());
    case "courses": return slice(await courseEntries());
    case "webinars": return slice(await webinarEntries());
    case "experts": return slice(await expertEntries());
    case "local": return slice(await localEntries());
    case "videos": return slice(await videoEntries());
    case "offers": return slice(await offerEntries());
    case "portfolios": return slice(await portfolioEntries());
  }
}

/** Every URL on the site (daily job, llms files). Walks every chunk. */
export async function allEntries(): Promise<(SitemapEntry & { kind: Kind })[]> {
  const out: (SitemapEntry & { kind: Kind })[] = [];
  for (const { name } of await sitemapIndex()) {
    const [k, n] = name.split("-") as [Kind, string];
    for (const e of await sitemapEntries(k, Number(n))) out.push({ ...e, kind: k });
  }
  return out;
}

export function entryXml(e: SitemapEntry, esc: (s: string) => string): string {
  return `<url><loc>${esc(e.loc)}</loc>${e.lastmod ? `<lastmod>${e.lastmod}</lastmod>` : ""}${e.priority ? `<priority>${e.priority.toFixed(1)}</priority>` : ""}` +
    (e.images ?? []).map((i) => `<image:image><image:loc>${esc(i)}</image:loc></image:image>`).join("") +
    (e.video ? `<video:video><video:thumbnail_loc>${esc(e.video.thumbnail)}</video:thumbnail_loc><video:title>${esc(e.video.title.slice(0, 100))}</video:title><video:description>${esc(e.video.description.slice(0, 2000))}</video:description>${e.video.content ? `<video:content_loc>${esc(e.video.content)}</video:content_loc>` : ""}${e.video.player ? `<video:player_loc>${esc(e.video.player)}</video:player_loc>` : ""}${e.video.duration ? `<video:duration>${e.video.duration}</video:duration>` : ""}</video:video>` : "") +
    "</url>";
}
