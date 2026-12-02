import "server-only";
import { query } from "@/lib/db";
import { resolveImage } from "@/lib/media";
import type { Seller } from "../identity";

export type LearnItem = {
  id: number;
  slug: string;
  kind: "tip" | "practice" | "tutorial";
  title: string;
  summary: string | null;
  body: string | null;
  category: string;
  impact: string | null;
  video_url: string | null;
  thumbnail: string;
  duration_min: number;
};

export async function learnItems(): Promise<LearnItem[]> {
  const rows = await query<LearnItem>(
    `SELECT id, slug, kind, title, summary, body, category, impact, video_url, thumbnail, duration_min
     FROM seller_learn_items WHERE status = 1 ORDER BY FIELD(kind, 'tip', 'tutorial', 'practice'), sort_order, id`,
  );
  return rows.map((r) => ({ ...r, thumbnail: resolveImage(r.thumbnail) }));
}

export type Post = {
  id: number;
  author_role: string;
  author_id: number;
  author_name: string;
  author_avatar: string | null;
  author_city: string | null;
  kind: "photo" | "video" | "tip" | "win";
  title: string;
  body: string | null;
  media_path: string | null;
  poster_path: string | null;
  likes: number;
  liked: number;
  mine: number;
  created_at: string;
};

export async function postsFeed(seller: Pick<Seller, "role" | "id">, limit = 24): Promise<Post[]> {
  const rows = await query<Post>(
    `SELECT p.id, p.author_role, p.author_id, p.author_name, p.author_avatar, p.author_city, p.kind, p.title, p.body, p.media_path, p.poster_path, p.likes,
            IF(l.post_id IS NULL, 0, 1) AS liked, IF(p.author_role = ? AND p.author_id = ?, 1, 0) AS mine, p.created_at
     FROM seller_posts p
     LEFT JOIN seller_post_likes l ON l.post_id = p.id AND l.seller_role = ? AND l.seller_id = ?
     WHERE p.status = 1 ORDER BY p.created_at DESC, p.id DESC LIMIT ?`,
    [seller.role, seller.id, seller.role, seller.id, limit],
  );
  return rows.map((r) => ({ ...r, likes: Number(r.likes), liked: Number(r.liked), mine: Number(r.mine) }));
}

export type SkyEvent = {
  id: number;
  slug: string;
  title: string;
  kind: "webinar" | "workshop" | "expo" | "meetup" | "sale";
  summary: string | null;
  mode: "online" | "offline";
  city: string | null;
  venue: string | null;
  starts_at: string;
  ends_at: string | null;
  image: string;
  link_url: string | null;
  going: number;
  attendees: number;
};

export async function upcomingEvents(seller: Pick<Seller, "role" | "id">, limit = 8): Promise<SkyEvent[]> {
  const rows = await query<Omit<SkyEvent, "image"> & { image_path: string | null }>(
    `SELECT e.id, e.slug, e.title, e.kind, e.summary, e.mode, e.city, e.venue, e.starts_at, e.ends_at, e.image_path, e.link_url,
            IF(r.event_id IS NULL, 0, 1) AS going, (SELECT COUNT(*) FROM sky_event_rsvps x WHERE x.event_id = e.id) AS attendees
     FROM sky_events e
     LEFT JOIN sky_event_rsvps r ON r.event_id = e.id AND r.seller_role = ? AND r.seller_id = ?
     WHERE e.status = 1 AND COALESCE(e.ends_at, e.starts_at) >= NOW()
     ORDER BY e.starts_at LIMIT ?`,
    [seller.role, seller.id, limit],
  );
  return rows.map(({ image_path, ...r }) => ({ ...r, image: resolveImage(image_path), going: Number(r.going), attendees: Number(r.attendees) }));
}

export type PulseQuestion = {
  id: number;
  question: string;
  options: string[];
  answer: string | null;
  results: { option: string; n: number }[];
  total: number;
};

export const currentPeriod = () => new Date().toISOString().slice(0, 7);

/** Active pulse questions with this month's answer and the community's answers so far. */
export async function pulse(seller: Pick<Seller, "role" | "id">): Promise<PulseQuestion[]> {
  const period = currentPeriod();
  const qs = await query<{ id: number; question: string; options: string; answer: string | null }>(
    `SELECT q.id, q.question, q.options, a.answer FROM seller_pulse_questions q
     LEFT JOIN seller_pulse_answers a ON a.question_id = q.id AND a.seller_role = ? AND a.seller_id = ? AND a.period = ?
     WHERE q.is_active = 1 ORDER BY q.sort_order, q.id`,
    [seller.role, seller.id, period],
  );
  const agg = await query<{ question_id: number; answer: string; n: number }>(
    "SELECT question_id, answer, COUNT(*) AS n FROM seller_pulse_answers WHERE period = ? GROUP BY question_id, answer",
    [period],
  );
  return qs.map((q) => {
    const options = q.options.split("|").map((s) => s.trim()).filter(Boolean);
    const results = options.map((o) => ({ option: o, n: Number(agg.find((a) => a.question_id === q.id && a.answer === o)?.n ?? 0) }));
    return { id: q.id, question: q.question, options, answer: q.answer, results, total: results.reduce((s, r) => s + r.n, 0) };
  });
}
