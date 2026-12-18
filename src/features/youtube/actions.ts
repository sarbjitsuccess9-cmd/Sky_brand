"use server";

import { revalidatePath } from "next/cache";
import { unlink } from "node:fs/promises";
import { exec, one } from "@/lib/db";
import { requirePermission } from "@/features/admin/access";
import { audit } from "@/features/admin/audit";
import { slugify } from "@/lib/format";
import { publicChanged } from "@/lib/publicCache";
import type { ActionResult } from "@/features/admin/types";
import { clean, fitTitle } from "./seo";
import { CATEGORIES, LANGS, MAX_DESC } from "./types";
import { getChannel, getVideo } from "./queries";
import { publishInBackground } from "./publish";

const MOD = "youtube";
const ok = (message: string): ActionResult => ({ ok: true, message, ts: Date.now() });
const fail = (message: string): ActionResult => ({ ok: false, message, ts: Date.now() });
const touch = () => { try { revalidatePath("/admin/youtube"); revalidatePath("/videos"); revalidatePath("/videos/[slug]", "page"); } catch { /* outside a request */ } publicChanged("site"); };

/** Step 1 of "add a video": saves the title, description and tags. The file itself is then streamed to /api/admin/youtube/file/<id>. */
export async function createVideoDraft(fd: FormData): Promise<{ ok: boolean; message: string; id?: number }> {
  const s = await requirePermission(MOD, "edit");
  const title = fitTitle(String(fd.get("title") ?? ""));
  const description = clean(String(fd.get("description") ?? "")).slice(0, MAX_DESC);
  if (title.length < 5) return { ok: false, message: "Give the video a clear title (at least 5 characters)." };
  if (description.length < 30) return { ok: false, message: "Write a description of at least a couple of lines. It's what searchers see first." };
  const privacy = ["public", "unlisted", "private"].includes(String(fd.get("privacy"))) ? String(fd.get("privacy")) : "public";
  const category = CATEGORIES.some((c) => c.id === fd.get("category")) ? String(fd.get("category")) : "22";
  const language = LANGS.some((l) => l.id === fd.get("language")) ? String(fd.get("language")) : "en";
  const tags = clean(String(fd.get("tags") ?? "")).slice(0, 480);
  const showOnSite = fd.get("show_on_site") ? 1 : 0;
  let slug = slugify(title).slice(0, 120) || "video";
  if (await one("SELECT id FROM sky_videos WHERE slug = ?", [slug])) slug = `${slug}-${Date.now().toString(36)}`;
  const r = await exec("INSERT INTO sky_videos (slug, title, description, tags, privacy, category_id, language, show_on_site, status, created_by) VALUES (?,?,?,?,?,?,?,?, 'draft', ?)", [slug, title, description, tags || null, privacy, category, language, showOnSite, s.uid]);
  await audit("youtube.video.create", `video:${r.insertId}`, title);
  return { ok: true, message: "Saved. Sending the file now.", id: r.insertId };
}

export async function sendVideoAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MOD, "edit");
  const id = Number(fd.get("id"));
  const v = await getVideo(id);
  if (!v) return fail("That video no longer exists.");
  if (!v.file_path) return fail("The file for this video is gone from the server. Add the video again.");
  if (!(await getChannel())) return fail("Connect the YouTube channel first.");
  await exec("UPDATE sky_videos SET status = 'queued', error = NULL WHERE id = ? AND status IN ('queued','failed','uploading')", [id]);
  publishInBackground(id);
  await audit("youtube.video.send", `video:${id}`, v.title);
  touch();
  return ok("Sending to YouTube. Large files take a few minutes; this page shows the progress.");
}

export async function toggleOnSiteAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MOD, "edit");
  const id = Number(fd.get("id"));
  await exec("UPDATE sky_videos SET show_on_site = 1 - show_on_site WHERE id = ?", [id]);
  await audit("youtube.video.toggle", `video:${id}`);
  touch();
  return ok("Updated.");
}

export async function deleteVideoAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MOD, "delete");
  const id = Number(fd.get("id"));
  const v = await getVideo(id);
  if (!v) return fail("Already gone.");
  if (v.status === "uploading") return fail("It is uploading right now. Wait for it to finish or fail first.");
  if (v.file_path) await unlink(v.file_path).catch(() => {});
  await exec("DELETE FROM sky_videos WHERE id = ?", [id]);
  await audit("youtube.video.delete", `video:${id}`, v.title);
  touch();
  return ok(v.youtube_id ? "Removed from Sky Brand. The video stays on YouTube; delete it there in YouTube Studio if you want it gone." : "Removed.");
}

export async function disconnectChannelAction(_prev?: ActionResult): Promise<ActionResult> {
  await requirePermission(MOD, "delete");
  await exec("DELETE FROM sky_youtube_channel WHERE id = 1");
  await audit("youtube.channel.disconnect", "channel");
  touch();
  return ok("Disconnected. Existing videos stay on YouTube. To revoke access fully, remove Sky Brand in your Google Account → Security → Third-party access.");
}
