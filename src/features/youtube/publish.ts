import "server-only";
import { unlink } from "node:fs/promises";
import { revalidatePath } from "next/cache";
import { exec, one } from "@/lib/db";
import { accessTokenFrom, uploadVideo, YouTubeError } from "./api";
import { parseTags } from "./seo";
import { getChannel, getVideo } from "./queries";

const STALE_MIN = 20; // an "uploading" row with no progress for this long is treated as dead (server restarted) and may be retried

/** Marks the row "uploading" only if nobody else has it (queued/failed, or stuck for a while). */
async function claim(id: number): Promise<boolean> {
  const r = await exec(
    `UPDATE sky_videos SET status = 'uploading', error = NULL, attempts = attempts + 1, bytes_sent = 0
      WHERE id = ? AND file_path IS NOT NULL AND (status IN ('queued','failed') OR (status = 'uploading' AND updated_at < NOW() - INTERVAL ${STALE_MIN} MINUTE))`, [id]);
  return (r.affectedRows ?? 0) > 0;
}

/** Sends one video to the connected channel. Safe to call twice: the second call finds the row claimed and does nothing. */
export async function publishVideo(id: number): Promise<void> {
  if (!(await claim(id))) return;
  const v = await getVideo(id);
  if (!v || !v.file_path) return;
  try {
    const ch = await getChannel();
    if (!ch) throw new YouTubeError("No YouTube channel is connected yet.");
    const token = await accessTokenFrom(ch.refresh_token_enc);
    let last = 0;
    const ytId = await uploadVideo(token, v.file_path, v.mime || "video/mp4", {
      title: v.title, description: v.description, tags: parseTags(v.tags ?? ""), privacy: v.privacy, categoryId: v.category_id, language: v.language,
    }, (n) => { // progress is saved at most every few seconds
      const now = Date.now();
      if (now - last > 4000) { last = now; void exec("UPDATE sky_videos SET bytes_sent = ? WHERE id = ?", [n, id]); }
    });
    try { revalidatePath("/videos"); revalidatePath("/videos/[slug]", "page"); } catch { /* background job: the pages catch up on their 10-minute timer */ }
    await exec("UPDATE sky_videos SET status = 'published', youtube_id = ?, published_at = NOW(), error = NULL, bytes_sent = file_size WHERE id = ?", [ytId, id]);
    if (process.env.YOUTUBE_KEEP_FILES !== "1") { // the video lives on YouTube now; free the disk
      await unlink(v.file_path).catch(() => {});
      await exec("UPDATE sky_videos SET file_path = NULL WHERE id = ?", [id]);
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Upload failed.";
    await exec("UPDATE sky_videos SET status = 'failed', error = ? WHERE id = ?", [msg.slice(0, 480), id]);
  }
}

/** Fire-and-forget (the upload keeps running after the request that started it returns). */
export function publishInBackground(id: number) {
  void publishVideo(id).catch(() => {});
}

export const videoStats = () => one<{ total: number; live: number; waiting: number; failed: number }>(
  "SELECT COUNT(*) AS total, SUM(status='published') AS live, SUM(status IN ('queued','uploading')) AS waiting, SUM(status='failed') AS failed FROM sky_videos");
