import "server-only";
import { listBusinessTypes, listSectors, type BusinessTypeCard } from "@/features/business/queries";
import { countExpertsByType } from "@/features/experts/queries";
import { memo } from "@/lib/memo";
import { one, query } from "@/lib/db";
import { resolveImage } from "@/lib/media";
import { SERVICE_GROUPS } from "./services";

// Read side of the /ideas and /services hubs. Ideas are the business-type playbooks (sky_business_types, ≈300 rows — workstream C adds more);
// when the table is empty or missing every function returns [] and the pages render their empty state.

export type IdeaLane = { id: string; title: string; accent: string; lede: string; href?: string; hrefLabel?: string; items: BusinessTypeCard[] };

const cost = (t: BusinessTypeCard) => t.investment_max ?? t.investment_min ?? null;
// Deterministic spread so a lane isn't six rows from one sector: featured first, then at most 2 per sector.
function pick(list: BusinessTypeCard[], n: number): BusinessTypeCard[] {
  const used = new Map<string, number>();
  const out: BusinessTypeCard[] = [];
  for (const t of [...list].sort((a, b) => b.is_featured - a.is_featured)) {
    const c = used.get(t.sector) ?? 0;
    if (c >= 2) continue;
    used.set(t.sector, c + 1);
    out.push(t);
    if (out.length === n) break;
  }
  return out;
}

export async function getIdeaHub() {
  const [all, sectors] = await Promise.all([listBusinessTypes(), listSectors()]);
  const lanes: IdeaLane[] = [
    { id: "small", title: "Start lean,", accent: "under ₹2 lakh", lede: "Low money, high effort — the businesses people begin from a spare room and a phone.", items: pick(all.filter((t) => (cost(t) ?? 1e12) <= 200_000), 6) },
    { id: "online", title: "Work from", accent: "anywhere", lede: "Sell, serve or teach online — no shop rent, customers across India.", items: pick(all.filter((t) => t.mode === "online"), 6) },
    { id: "local", title: "Serve your", accent: "neighbourhood", lede: "On-ground businesses with steady demand — people who need you nearby.", items: pick(all.filter((t) => t.mode === "offline"), 6) },
    { id: "big", title: "Bigger bets,", accent: "bigger returns", lede: "₹5 lakh and above: plants, clinics, fleets and franchises with real paperwork.", items: pick(all.filter((t) => (t.investment_min ?? 0) >= 500_000), 6) },
  ].filter((l) => l.items.length) as IdeaLane[];
  const featured = all.filter((t) => t.is_featured === 1);
  return { lanes, cover: (featured[0] ?? all[0]) ?? null, next: featured.slice(1, 4), total: all.length, sectors: sectors.slice(0, 24) };
}

/** Live expert counts per service type (consultants table), cached; {} when the directory is empty. */
export const expertCounts = () => memo("intent:expert-counts", 5 * 60_000, () => countExpertsByType().catch(() => ({}) as Record<string, number>), ["consultants"]);

export const serviceCount = SERVICE_GROUPS.reduce((n, g) => n + g.items.length, 0);

/** Cards for the "For you" band on the home page. */
export async function ideasForHome(n = 4): Promise<BusinessTypeCard[]> {
  const all = await listBusinessTypes();
  const seen = new Set<string>();
  const list = all.filter((t) => t.is_featured === 1).concat(all).filter((t) => (seen.has(t.slug) ? false : (seen.add(t.slug), true)));
  return pick(list, n);
}

/* ---------- Content tables owned by workstream C (migration 135): sky_ideas, sky_service_catalog ---------- */
// Both are optional at runtime: a missing table or zero rows just means the extra sections do not render.

const jarr = (raw: unknown): string[] => {
  if (Array.isArray(raw)) return raw.map(String);
  if (typeof raw !== "string" || !raw.trim()) return [];
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v) ? v.map(String) : [];
  } catch {
    return [];
  }
};
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export type Idea = {
  slug: string; title: string; summary: string; body: string | null; audience: string; business_type: string | null;
  investment_min: number | null; investment_max: number | null; effort: string | null; first_steps: string[]; tags: string[];
  image: string; seo_title: string | null; seo_description: string | null; updated_at: string | null;
};
type IdeaRow = Omit<Idea, "first_steps" | "tags" | "image"> & { first_steps: unknown; tags: string | null; image: string | null };
const IDEA_COLS = "slug, title, summary, body, audience, business_type, investment_min, investment_max, effort, first_steps, tags, image, seo_title, seo_description, updated_at";
const toIdea = (r: IdeaRow): Idea => ({
  ...r,
  investment_min: num(r.investment_min), investment_max: num(r.investment_max),
  first_steps: jarr(r.first_steps), tags: (r.tags ?? "").split(",").map((t) => t.trim()).filter(Boolean),
  image: resolveImage(r.image),
});

export const AUDIENCES: { key: string; label: string; blurb: string }[] = [
  { key: "first-business", label: "Your first business", blurb: "Clear first steps if you have never started before." },
  { key: "side-income", label: "Side income", blurb: "Evenings and weekends, around a job or studies." },
  { key: "online", label: "Online-first", blurb: "Customers across India, no shop rent." },
  { key: "local", label: "Local", blurb: "Serve the neighbourhood you know." },
  { key: "creator", label: "Creators", blurb: "Turn an audience into a business." },
  { key: "b2b", label: "Business to business", blurb: "Sell to shops, offices and brands." },
];

export const listIdeas = () =>
  memo("intent:ideas", 5 * 60_000, async () => {
    const rows = await query<IdeaRow>(`SELECT ${IDEA_COLS} FROM sky_ideas WHERE status = 'published' ORDER BY sort_order, id`).catch(() => [] as IdeaRow[]);
    return rows.map(toIdea);
  }, ["sky_ideas"]);

export async function getIdea(slug: string): Promise<Idea | null> {
  const r = await one<IdeaRow>(`SELECT ${IDEA_COLS} FROM sky_ideas WHERE slug = ? AND status = 'published'`, [slug.slice(0, 100)]).catch(() => null);
  return r ? toIdea(r) : null;
}

export type CatalogService = { slug: string; name: string; category: string; summary: string; who_for: string | null; deliverables: string[]; timeline: string | null; cta_label: string; cta_href: string; icon: string | null; image: string };
type SvcRow = Omit<CatalogService, "deliverables" | "image" | "cta_label" | "cta_href"> & { deliverables: unknown; image: string | null; cta_label: string | null; cta_href: string | null };
export const listCatalogServices = () =>
  memo("intent:service-catalog", 5 * 60_000, async () => {
    const rows = await query<SvcRow>("SELECT slug, name, category, summary, who_for, deliverables, timeline, cta_label, cta_href, icon, image FROM sky_service_catalog WHERE status = 'published' ORDER BY sort_order, id").catch(() => [] as SvcRow[]);
    return rows.map((r): CatalogService => ({
      ...r,
      deliverables: jarr(r.deliverables),
      image: resolveImage(r.image),
      cta_label: r.cta_label || "Learn more",
      cta_href: r.cta_href && r.cta_href.startsWith("/") && !r.cta_href.startsWith("//") ? r.cta_href : "/enquire", // internal links only
    }));
  }, ["sky_service_catalog"]);

/** Hand-written ideas (sky_ideas) for the home "For you" panel: a spread across audiences, in sort order. Empty until the table has rows. */
export async function freshIdeasForHome(n = 4): Promise<Idea[]> {
  const all = await listIdeas();
  const seen = new Set<string>();
  const out: Idea[] = [];
  for (const i of all) if (!seen.has(i.audience)) (seen.add(i.audience), out.push(i)); // one per audience first
  for (const i of all) if (out.length < n && !out.includes(i)) out.push(i);
  return out.slice(0, n);
}
