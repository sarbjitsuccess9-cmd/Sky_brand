import "server-only";
import { cache } from "react";
import { one, query } from "@/lib/db";

// Reads for the content engine: posts/vlogs, FAQs, pages (about / provide / legal), comparison pages.
export const POST_TYPES = ["post", "vlog", "faq", "guide", "comparison", "news"] as const;
export type PostType = (typeof POST_TYPES)[number];
export type Faq = { q: string; a: string };

export type Post = {
  id: number; slug: string; type: PostType; title: string; summary: string | null; takeaways: string[]; body: string | null; faq: Faq[];
  hero_image: string | null; video_url: string | null; poster: string | null; duration_sec: number | null; transcript: string | null;
  search_intent: string; primary_keyword: string | null; category: string; tags: string[]; state: string | null; city: string | null;
  author_name: string; author_title: string | null; status: string; published_at: string | null; updated_at: string | null; review_due_at: string | null;
  canonical_url: string | null; reading_minutes: number; views: number; question_id: number | null; created_at: string;
};

export function jsonList<T>(raw: unknown): T[] {
  if (Array.isArray(raw)) return raw as T[];
  if (typeof raw !== "string" || !raw.trim()) return [];
  try { const v: unknown = JSON.parse(raw); return Array.isArray(v) ? (v as T[]) : []; } catch { return []; }
}

type PostRow = Omit<Post, "takeaways" | "faq" | "tags"> & { key_takeaways: string | null; faq: string | null; tags: string | null };
export function toPost(r: PostRow): Post {
  const { key_takeaways, faq, tags, ...rest } = r;
  return { ...rest, takeaways: jsonList<string>(key_takeaways), faq: jsonList<Faq>(faq), tags: (tags ?? "").split(",").map((t) => t.trim()).filter(Boolean) };
}

/** Public visibility: published (or scheduled and now due). Scheduled posts go live by themselves — no cron needed. */
export const LIVE = "p.status IN ('published','scheduled') AND p.published_at IS NOT NULL AND p.published_at <= NOW()";
const COLS = "p.*";

export const PAGE_SIZE = 12;

export async function listPosts(f: { type?: PostType | PostType[]; category?: string; q?: string; page?: number; limit?: number; exclude?: number; state?: string } = {}): Promise<Post[]> {
  const types = f.type ? (Array.isArray(f.type) ? f.type : [f.type]) : [];
  const limit = f.limit ?? PAGE_SIZE;
  const rows = await query<PostRow>(
    `SELECT ${COLS} FROM sky_posts p WHERE ${LIVE}
       ${types.length ? `AND p.type IN (${types.map(() => "?").join(",")})` : ""}
       AND (? = '' OR p.category = ?) AND (? = 0 OR p.id <> ?) AND (? = '' OR p.state = ?)
       AND (? = '' OR p.title LIKE ? OR p.summary LIKE ? OR p.tags LIKE ?)
     ORDER BY p.published_at DESC, p.id DESC LIMIT ? OFFSET ?`,
    [...types, f.category ?? "", f.category ?? "", f.exclude ?? 0, f.exclude ?? 0, f.state ?? "", f.state ?? "", f.q ?? "", `%${f.q ?? ""}%`, `%${f.q ?? ""}%`, `%${f.q ?? ""}%`, limit, ((f.page ?? 1) - 1) * limit],
  );
  return rows.map(toPost);
}

export async function countPosts(f: { type?: PostType | PostType[]; category?: string } = {}): Promise<number> {
  const types = f.type ? (Array.isArray(f.type) ? f.type : [f.type]) : [];
  const r = await one<{ n: number }>(
    `SELECT COUNT(*) AS n FROM sky_posts p WHERE ${LIVE} ${types.length ? `AND p.type IN (${types.map(() => "?").join(",")})` : ""} AND (? = '' OR p.category = ?)`,
    [...types, f.category ?? "", f.category ?? ""],
  );
  return Number(r?.n ?? 0);
}

export const getPostBySlug = cache(async (slug: string, preview = false): Promise<Post | null> => {
  const r = await one<PostRow>(`SELECT ${COLS} FROM sky_posts p WHERE p.slug = ? ${preview ? "" : `AND ${LIVE}`} LIMIT 1`, [slug]);
  return r ? toPost(r) : null;
});

export async function getPostById(id: number): Promise<Post | null> {
  const r = await one<PostRow>(`SELECT ${COLS} FROM sky_posts p WHERE p.id = ?`, [id]);
  return r ? toPost(r) : null;
}

export async function relatedPosts(p: Post, n = 3): Promise<Post[]> {
  const rows = await query<PostRow>(
    `SELECT ${COLS} FROM sky_posts p WHERE ${LIVE} AND p.id <> ?
     ORDER BY (p.category = ?) DESC, (p.type = ?) DESC, p.published_at DESC LIMIT ?`,
    [p.id, p.category, p.type, n],
  );
  return rows.map(toPost);
}

export async function postCategories(): Promise<{ category: string; n: number }[]> {
  return query(`SELECT p.category, COUNT(*) AS n FROM sky_posts p WHERE ${LIVE} GROUP BY p.category ORDER BY n DESC, p.category`);
}

export async function newestPostDate(): Promise<string | null> {
  const r = await one<{ d: string | null }>(`SELECT MAX(COALESCE(p.updated_at, p.published_at)) AS d FROM sky_posts p WHERE ${LIVE}`);
  return r?.d ?? null;
}

// ── FAQs ────────────────────────────────────────────────────────────────────────────────────
export type FaqRow = { id: number; category: string; question: string; answer: string; sort_order: number; updated_at: string };
export const listFaqs = cache(async (category?: string): Promise<FaqRow[]> =>
  query<FaqRow>(`SELECT id, category, question, answer, sort_order, updated_at FROM sky_faqs WHERE status = 'published' AND (? = '' OR category = ?) ORDER BY category, sort_order, id`, [category ?? "", category ?? ""]));

// ── Pages ───────────────────────────────────────────────────────────────────────────────────
export type PageSection = { id: string; heading: string; body: string; href?: string; tag?: string };
export type SkyPage = { id: number; slug: string; kind: "about" | "provide" | "legal"; title: string; description: string | null; sections: PageSection[]; version: number; status: string; effective_date: string | null; admin_notes: string | null; sort_order: number; updated_at: string };
type PageRow = Omit<SkyPage, "sections"> & { sections: string };

export const getPage = cache(async (slug: string, includeDraft = false): Promise<SkyPage | null> => {
  const r = await one<PageRow>(`SELECT * FROM sky_pages WHERE slug = ? ${includeDraft ? "" : "AND status = 'published'"} LIMIT 1`, [slug]);
  return r ? { ...r, sections: jsonList<PageSection>(r.sections) } : null;
});

export async function listPages(kind?: SkyPage["kind"], includeDraft = false): Promise<SkyPage[]> {
  const rows = await query<PageRow>(`SELECT * FROM sky_pages WHERE (? = '' OR kind = ?) ${includeDraft ? "" : "AND status = 'published'"} ORDER BY sort_order, id`, [kind ?? "", kind ?? ""]);
  return rows.map((r) => ({ ...r, sections: jsonList<PageSection>(r.sections) }));
}

/** Replace {{tokens}} in page text with live values. */
export function fillTokens(text: string, v: Record<string, string>): string {
  return text.replace(/\{\{(\w+)\}\}/g, (_, k: string) => v[k] ?? "");
}

// ── Competitors ─────────────────────────────────────────────────────────────────────────────
export type Competitor = { id: number; slug: string; name: string; website: string | null; kind: string | null; intro: string | null; model_text: string | null; best_for: string | null; sky_better: string[]; reviewed_on: string | null; status: string; sort_order: number };
export type Fact = { id: number; competitor_id: number; claim: string; source_url: string | null; source_note: string | null; status: "pending" | "verified" | "disputed" | "retired"; verified_on: string | null; verify_by: string };
type CompRow = Omit<Competitor, "sky_better"> & { sky_better: string | null };

export const listCompetitors = cache(async (includeDraft = false): Promise<Competitor[]> => {
  const rows = await query<CompRow>(`SELECT * FROM sky_competitors ${includeDraft ? "" : "WHERE status = 'published'"} ORDER BY sort_order, name`);
  return rows.map((r) => ({ ...r, sky_better: jsonList<string>(r.sky_better) }));
});
export const getCompetitor = async (slug: string) => (await listCompetitors()).find((c) => c.slug === slug) ?? null;
export async function listFacts(competitorId?: number, publicOnly = true): Promise<Fact[]> {
  return query<Fact>(`SELECT * FROM sky_seo_facts WHERE (? = 0 OR competitor_id = ?) ${publicOnly ? "AND status IN ('pending','verified')" : ""} ORDER BY competitor_id, id`, [competitorId ?? 0, competitorId ?? 0]);
}
