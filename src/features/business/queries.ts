import "server-only";
import { cache } from "react";
import { one, query } from "@/lib/db";
import { resolveImage } from "@/lib/media";

// Business types directory (/business, wizard step 1, category pages).
// Tables: sky_business_sectors, sky_business_types (migration 042, seed 062), website_templates, category_list.

export type Sector = {
  id: number;
  slug: string;
  name: string;
  tagline: string | null;
  description: string | null;
  image: string;
  legacy_category: string | null;
  template_slug: string | null;
  match_keywords: string | null;
  type_count: number;
};

export type BusinessTypeCard = {
  id: number;
  slug: string;
  name: string;
  sector: string;
  sector_name: string;
  tagline: string | null;
  image: string;
  mode: "online" | "offline" | "hybrid";
  investment_min: number | null;
  investment_max: number | null;
  time_to_launch: string | null;
  is_featured: number;
  keywords: string | null;
};

export type LaunchStep = { title: string; body: string };

export type BusinessType = BusinessTypeCard & {
  description: string | null;
  licences: string[];
  steps: LaunchStep[];
  revenue_models: string[];
  template_slug: string | null;
  sector_template: string | null;
  legacy_category: string | null;
  related_category_id: number | null;
  module_key: string | null;
  module_id: number | null;
  sector_keywords: string | null;
};

/** MySQL returns JSON columns parsed; MariaDB returns them as text. Accept both. */
function jsonArray<T>(raw: unknown): T[] {
  if (Array.isArray(raw)) return raw as T[];
  if (typeof raw !== "string" || !raw.trim()) return [];
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v) ? (v as T[]) : [];
  } catch {
    return [];
  }
}

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export const listSectors = cache(async (): Promise<Sector[]> => {
  const rows = await query<Sector>(
    `SELECT s.id, s.slug, s.name, s.tagline, s.description, s.image, s.legacy_category, s.template_slug, s.match_keywords,
            (SELECT COUNT(*) FROM sky_business_types t WHERE t.sector = s.slug AND t.is_active = 1) AS type_count
     FROM sky_business_sectors s WHERE s.is_active = 1 ORDER BY s.sort_order, s.name`,
  ).catch(() => [] as Sector[]); // table missing before migration 042 → empty directory, not a crash
  return rows.map((s) => ({ ...s, image: resolveImage(s.image), type_count: Number(s.type_count) }));
});

export async function getSector(slug: string): Promise<Sector | null> {
  return (await listSectors()).find((s) => s.slug === slug) ?? null;
}

const CARD = `SELECT t.id, t.slug, t.name, t.sector, s.name AS sector_name, t.tagline, t.image, t.mode, t.investment_min, t.investment_max,
                     t.time_to_launch, t.is_featured, t.keywords, t.synonyms
              FROM sky_business_types t JOIN sky_business_sectors s ON s.slug = t.sector AND s.is_active = 1`;

// `keywords` on a card = hand-written keywords + the synonyms column (migration 053), so one field feeds the suggestions.
const card = (r: BusinessTypeCard & { synonyms?: string | null }): BusinessTypeCard => ({
  ...r,
  keywords: [r.keywords, r.synonyms].filter(Boolean).join(" ") || null,
  image: resolveImage(r.image),
  investment_min: num(r.investment_min),
  investment_max: num(r.investment_max),
});

/** Every active type (≈300 rows — small enough to filter in the browser). */
export const listBusinessTypes = cache(async (): Promise<BusinessTypeCard[]> => {
  const rows = await query<BusinessTypeCard>(`${CARD} WHERE t.is_active = 1 ORDER BY s.sort_order, t.sort_order, t.name`).catch(
    () => [] as BusinessTypeCard[],
  );
  return rows.map(card);
});

export async function listTypesInSector(sector: string): Promise<BusinessTypeCard[]> {
  return (await listBusinessTypes()).filter((t) => t.sector === sector);
}

export const getBusinessType = cache(async (slug: string): Promise<BusinessType | null> => {
  const r = await one<BusinessType & { licences: unknown; steps: unknown; revenue_models: unknown }>(
    `SELECT t.id, t.slug, t.name, t.sector, s.name AS sector_name, t.tagline, t.description, t.image, t.mode, t.investment_min, t.investment_max,
            t.time_to_launch, t.is_featured, t.keywords, t.licences, t.steps, t.revenue_models, t.template_slug, s.template_slug AS sector_template,
            s.legacy_category, s.match_keywords AS sector_keywords, t.related_category_id, t.module_key, t.module_id
     FROM sky_business_types t JOIN sky_business_sectors s ON s.slug = t.sector
     WHERE t.slug = ? AND t.is_active = 1 LIMIT 1`,
    [slug],
  ).catch(() => null);
  if (!r) return null;
  return {
    ...card(r),
    description: r.description,
    licences: jsonArray<string>(r.licences),
    steps: jsonArray<LaunchStep>(r.steps),
    revenue_models: jsonArray<string>(r.revenue_models),
    template_slug: r.template_slug,
    sector_template: r.sector_template,
    legacy_category: r.legacy_category,
    sector_keywords: r.sector_keywords,
    related_category_id: num(r.related_category_id),
    module_key: r.module_key,
    module_id: num(r.module_id),
  };
});

const keywordsOf = (s: string | null) =>
  String(s ?? "")
    .split(",")
    .map((k) => k.trim().toLowerCase())
    .filter(Boolean);

/** Sectors whose keywords appear in a marketplace category name (category ids differ per database, names don't). */
export async function sectorsForCategory(categoryName: string): Promise<Sector[]> {
  const name = categoryName.toLowerCase();
  return (await listSectors()).filter((s) => keywordsOf(s.match_keywords).some((k) => name.includes(k)));
}

/** Business types to suggest on a marketplace category page ("start selling in this category"). */
export async function typesForCategory(categoryId: number, categoryName: string, limit = 8): Promise<BusinessTypeCard[]> {
  const pinned = await query<BusinessTypeCard>(`${CARD} WHERE t.is_active = 1 AND t.related_category_id = ? ORDER BY t.sort_order LIMIT ?`, [
    categoryId,
    limit,
  ]).catch(() => [] as BusinessTypeCard[]);
  const sectors = new Set((await sectorsForCategory(categoryName)).map((s) => s.slug));
  const matched = (await listBusinessTypes()).filter((t) => sectors.has(t.sector)).sort((a, b) => b.is_featured - a.is_featured);
  const seen = new Set<number>();
  return [...pinned.map(card), ...matched].filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true))).slice(0, limit);
}

/** Marketplace category a type sells into: staff-pinned id, else the first category whose name matches the sector keywords. */
export async function categoryForType(t: BusinessType): Promise<{ id: number; name: string } | null> {
  if (t.related_category_id) {
    const c = await one<{ id: number; name: string }>("SELECT id, name FROM category_list WHERE id = ? AND delete_flag = 0", [t.related_category_id]);
    if (c) return c;
  }
  const kws = keywordsOf(t.sector_keywords);
  if (!kws.length) return null;
  const cats = await query<{ id: number; name: string }>(
    "SELECT id, name FROM category_list WHERE status = 1 AND delete_flag = 0 AND eb_vendor_id IS NULL ORDER BY sort_order, id",
  );
  return cats.find((c) => kws.some((k) => c.name.toLowerCase().includes(k))) ?? null;
}

/** Look-up used by the wizard action: a sky_business_types slug → what the wizard needs. */
export async function businessTypeForWizard(slug: string) {
  const t = await getBusinessType(slug);
  if (!t) return null;
  return {
    slug: t.slug,
    name: t.name,
    legacyCategory: t.legacy_category,
    template: t.template_slug ?? t.sector_template,
    moduleKey: t.module_key,
    image: t.image,
  };
}

export { formatInvestment, MODE_LABEL } from "./format";

// ── Extra guidance for flagship types (migration 135, seed 135) ─────────────────────────────────
export type BusinessTypeExtra = {
  type_slug: string;
  who_its_for: string | null;
  startup_band: string | null;
  skills: string[];
  typical_products: string[];
  typical_services: string[];
  margin_note: string | null;
  gst_note: string | null;
  plan_fit: string | null;
  plan_note: string | null;
  faqs: { q: string; a: string }[];
  seo_title: string | null;
  seo_description: string | null;
  hero_image: string | null;
};

export const getBusinessTypeExtra = cache(async (slug: string): Promise<BusinessTypeExtra | null> => {
  const r = await one<Omit<BusinessTypeExtra, "skills" | "typical_products" | "typical_services" | "faqs"> & { skills: unknown; typical_products: unknown; typical_services: unknown; faqs: unknown }>(
    "SELECT * FROM sky_business_type_extra WHERE type_slug = ? LIMIT 1",
    [slug],
  ).catch(() => null); // table missing before migration 135
  if (!r) return null;
  return { ...r, skills: jsonArray<string>(r.skills), typical_products: jsonArray<string>(r.typical_products), typical_services: jsonArray<string>(r.typical_services), faqs: jsonArray<{ q: string; a: string }>(r.faqs) };
});

// ── Ideas and services (migration 135, seed 138) — read by the /ideas and /services hubs ─────────
export type Idea = {
  slug: string; title: string; summary: string; body: string | null; audience: string; business_type: string | null;
  investment_min: number | null; investment_max: number | null; effort: string | null; first_steps: string[]; tags: string[]; image: string; seo_title: string | null; seo_description: string | null;
};
type IdeaRow = Omit<Idea, "first_steps" | "tags" | "image"> & { first_steps: unknown; tags: string | null; image: string | null };
const ideaOf = (r: IdeaRow): Idea => ({ ...r, investment_min: num(r.investment_min), investment_max: num(r.investment_max), first_steps: jsonArray<string>(r.first_steps), tags: String(r.tags ?? "").split(",").map((t) => t.trim()).filter(Boolean), image: resolveImage(r.image) });
const IDEA_COLS = "slug, title, summary, body, audience, business_type, investment_min, investment_max, effort, first_steps, tags, image, seo_title, seo_description";

/** Published ideas; `audience` narrows (first-business | side-income | b2b | online | local | creator). */
export const listIdeas = cache(async (audience = ""): Promise<Idea[]> =>
  (await query<IdeaRow>(`SELECT ${IDEA_COLS} FROM sky_ideas WHERE status = 'published' AND (? = '' OR audience = ?) ORDER BY sort_order, id`, [audience, audience]).catch(() => [] as IdeaRow[])).map(ideaOf));
export const getIdea = cache(async (slug: string): Promise<Idea | null> => {
  const r = await one<IdeaRow>(`SELECT ${IDEA_COLS} FROM sky_ideas WHERE slug = ? AND status = 'published'`, [slug]).catch(() => null);
  return r ? ideaOf(r) : null;
});

export type ServiceItem = { slug: string; name: string; category: string; summary: string; description: string | null; who_for: string | null; deliverables: string[]; timeline: string | null; cta_label: string | null; cta_href: string | null; icon: string | null; image: string };
type ServiceRow = Omit<ServiceItem, "deliverables" | "image"> & { deliverables: unknown; image: string | null };
export const listServiceCatalog = cache(async (category = ""): Promise<ServiceItem[]> =>
  (await query<ServiceRow>("SELECT slug, name, category, summary, description, who_for, deliverables, timeline, cta_label, cta_href, icon, image FROM sky_service_catalog WHERE status = 'published' AND (? = '' OR category = ?) ORDER BY sort_order, id", [category, category]).catch(() => [] as ServiceRow[]))
    .map((r) => ({ ...r, deliverables: jsonArray<string>(r.deliverables), image: resolveImage(r.image) })));
