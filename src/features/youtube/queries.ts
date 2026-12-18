import "server-only";
import { query, one } from "@/lib/db";
import type { VideoRow } from "./types";

const COLS = "id, slug, title, description, tags, privacy, category_id, language, show_on_site, file_path, file_size, mime, status, youtube_id, error, bytes_sent, attempts, created_at, updated_at, published_at";

export const listVideos = (limit = 100) => query<VideoRow>(`SELECT ${COLS} FROM sky_videos ORDER BY id DESC LIMIT ?`, [limit]);
export const getVideo = (id: number) => one<VideoRow>(`SELECT ${COLS} FROM sky_videos WHERE id = ?`, [id]);

export async function getChannel() {
  return one<{ channel_id: string; channel_title: string | null; connected_at: string; refresh_token_enc: string }>("SELECT channel_id, channel_title, connected_at, refresh_token_enc FROM sky_youtube_channel WHERE id = 1").catch(() => null);
}

/** Public: live on YouTube, public, and staff chose to show it on the site. */
const LIVE = "status = 'published' AND privacy = 'public' AND show_on_site = 1 AND youtube_id IS NOT NULL";
export const publicVideos = (limit = 60) => query<VideoRow>(`SELECT ${COLS} FROM sky_videos WHERE ${LIVE} ORDER BY published_at DESC LIMIT ?`, [limit]).catch(() => []);
export const publicVideo = (slug: string) => one<VideoRow>(`SELECT ${COLS} FROM sky_videos WHERE slug = ? AND ${LIVE}`, [slug]).catch(() => null);
