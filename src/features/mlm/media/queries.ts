import "server-only";
import { cache } from "react";
import { exec, one, query } from "@/lib/db";

// Dashboard videos (admin-ordered series, per-member progress) and ads. Members = m_vendor_list.id. Docs: docs/modules/mlm-member.md

export type Audience = "all" | "leaders" | "new";
export type VideoRow = { id: number; slug: string; title: string; summary: string | null; video_url: string; poster_url: string | null; transcript: string | null; audience: Audience; sort_order: number; is_active: number };
export type AdRow = { id: number; slug: string; title: string; kind: "banner" | "video"; image_url: string | null; video_url: string | null; link_url: string | null; cta: string | null; audience: Audience; starts_at: string | null; ends_at: string | null; sort_order: number; is_active: number; impressions: number; clicks: number };

/** "new" = joined in the last 30 days. "leaders" = ranked, or at least 3 people joined with their ID. */
const segments = cache(async (memberId: number): Promise<Audience[]> => {
  const r = await one<{ isNew: number; leader: number }>(
    `SELECT (registration_date >= NOW() - INTERVAL 30 DAY) AS isNew,
            (rank_name IS NOT NULL AND rank_name <> '' OR (SELECT COUNT(*) FROM mlm_nodes n WHERE n.sponsor_member_id = m.id) >= 3) AS leader
       FROM m_vendor_list m WHERE id = ?`,
    [memberId],
  );
  return ["all", ...(r?.isNew ? (["new"] as const) : []), ...(r?.leader ? (["leaders"] as const) : [])];
});
const inList = (a: string[]) => a.map(() => "?").join(",");

export type Playlist = {
  videos: (VideoRow & { completed: boolean; position: number })[];
  current: (VideoRow & { completed: boolean; position: number }) | null;
  next: VideoRow | null;
  allDone: boolean;
  watched: number;
};

/** The series for this member. Current = the first video not completed yet; after the last one, the series restarts on demand. */
export async function getPlaylist(memberId: number): Promise<Playlist> {
  const seg = await segments(memberId);
  const rows = await query<VideoRow & { completed: number | null; position_sec: number | null }>(
    `SELECT v.*, p.completed, p.position_sec FROM mlm_videos v
       LEFT JOIN mlm_video_progress p ON p.video_id = v.id AND p.member_id = ?
      WHERE v.is_active = 1 AND v.audience IN (${inList(seg)}) ORDER BY v.sort_order, v.id`,
    [memberId, ...seg],
  );
  const videos = rows.map((r) => ({ ...r, completed: Boolean(r.completed), position: r.position_sec ?? 0 }));
  const idx = videos.findIndex((v) => !v.completed);
  const allDone = videos.length > 0 && idx === -1;
  const current = videos.length ? videos[allDone ? videos.length - 1 : idx]! : null;
  const next = current && !allDone ? (videos.slice(videos.indexOf(current) + 1).find((v) => !v.completed) ?? null) : null;
  return { videos, current, next, allDone, watched: videos.filter((v) => v.completed).length };
}

export async function saveProgress(memberId: number, videoId: number, position: number, completed: boolean) {
  const v = await one("SELECT id FROM mlm_videos WHERE id = ? AND is_active = 1", [videoId]);
  if (!v) return false;
  await exec(
    `INSERT INTO mlm_video_progress (member_id, video_id, position_sec, completed) VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE position_sec = IF(VALUES(completed) = 1, 0, VALUES(position_sec)), completed = GREATEST(completed, VALUES(completed))`,
    [memberId, videoId, completed ? 0 : position, completed ? 1 : 0],
  );
  return true;
}

/** Live ads for this member: active, inside their schedule, and aimed at one of the member's segments. */
export async function getAds(memberId: number, limit = 3): Promise<AdRow[]> {
  const seg = await segments(memberId);
  return query<AdRow>(
    `SELECT * FROM mlm_ads WHERE is_active = 1 AND audience IN (${inList(seg)})
        AND (starts_at IS NULL OR starts_at <= NOW()) AND (ends_at IS NULL OR ends_at >= NOW())
      ORDER BY sort_order, id LIMIT ${Math.min(Math.max(limit, 1), 6)}`,
    seg,
  );
}

export async function trackImpression(adId: number) {
  await exec("UPDATE mlm_ads SET impressions = impressions + 1 WHERE id = ? AND is_active = 1", [adId]);
}

/** Counts a click and returns where to send the member (null when the ad is gone or has no safe link). */
export async function trackAdClick(adId: number): Promise<string | null> {
  const ad = await one<{ link_url: string | null }>("SELECT link_url FROM mlm_ads WHERE id = ? AND is_active = 1", [adId]);
  if (!ad) return null;
  await exec("UPDATE mlm_ads SET clicks = clicks + 1 WHERE id = ?", [adId]);
  const u = (ad.link_url ?? "").trim();
  return /^\/(?!\/)/.test(u) || /^https?:\/\//i.test(u) ? u : null;
}

/* ── admin reads ─────────────────────────────────────────────────────────────────────── */
export async function adminVideos() {
  return query<VideoRow & { viewers: number; completions: number }>(
    `SELECT v.*, (SELECT COUNT(*) FROM mlm_video_progress p WHERE p.video_id = v.id) AS viewers,
            (SELECT COUNT(*) FROM mlm_video_progress p WHERE p.video_id = v.id AND p.completed = 1) AS completions
       FROM mlm_videos v ORDER BY v.sort_order, v.id`,
  );
}
export async function adminAds() {
  return query<AdRow>("SELECT * FROM mlm_ads ORDER BY sort_order, id");
}

export type MemberRequestRow = { id: number; member_id: number; code: string; name: string; kind: "transfer" | "delete"; note: string | null; new_owner_email: string | null; status: string; staff_note: string | null; purge_after: string | null; created_at: string };
export async function adminRequests() {
  return query<MemberRequestRow>(
    `SELECT r.id, r.member_id, m.user_id AS code, m.name, r.kind, r.note, r.new_owner_email, r.status, r.staff_note, r.purge_after, r.created_at
       FROM mlm_member_requests r JOIN m_vendor_list m ON m.id = r.member_id ORDER BY (r.status = 'pending') DESC, r.id DESC LIMIT 50`,
  );
}
