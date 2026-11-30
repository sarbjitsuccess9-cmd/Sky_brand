import "server-only";
import { one, query } from "@/lib/db";

// Learning centre. Table: tutorials (db/migrations/001_sky_app_core.sql).

export type Tutorial = {
  id: number;
  slug: string;
  title: string;
  summary: string | null;
  category: string;
  level: "beginner" | "intermediate" | "advanced";
  duration_min: number;
  video_url: string | null;
  thumbnail: string | null;
  body: string | null;
};

const COLS = "id, slug, title, summary, category, level, duration_min, video_url, thumbnail, body";

export async function listTutorials(opts: { category?: string; limit?: number } = {}): Promise<Tutorial[]> {
  const where = ["status = 1"];
  const params: unknown[] = [];
  if (opts.category) (where.push("category = ?"), params.push(opts.category));
  return query<Tutorial>(`SELECT ${COLS} FROM tutorials WHERE ${where.join(" AND ")} ORDER BY sort_order, id LIMIT ?`, [...params, opts.limit ?? 60]);
}

export async function listTutorialCategories(): Promise<{ category: string; n: number }[]> {
  return query<{ category: string; n: number }>("SELECT category, COUNT(*) AS n FROM tutorials WHERE status = 1 GROUP BY category ORDER BY MIN(sort_order)");
}

export async function getTutorial(slug: string): Promise<Tutorial | null> {
  return one<Tutorial>(`SELECT ${COLS} FROM tutorials WHERE slug = ? AND status = 1 LIMIT 1`, [slug]);
}

export async function relatedTutorials(t: Tutorial, limit = 3): Promise<Tutorial[]> {
  return query<Tutorial>(
    `SELECT ${COLS} FROM tutorials WHERE status = 1 AND id <> ? ORDER BY (category = ?) DESC, sort_order LIMIT ?`,
    [t.id, t.category, limit],
  );
}
