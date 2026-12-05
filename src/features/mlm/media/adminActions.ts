"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { exec, one, query, transaction } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { slugify } from "@/lib/format";
import { adSchema, videoSchema } from "./schemas";

// Staff actions for Admin → MLM media. Every call starts with requireRole("admin").
export type MediaState = { ok?: boolean; error?: string; message?: string } | undefined;

const guard = () => requireRole("admin", "/admin/mlm-media");
const entries = (fd: FormData) => ({ ...Object.fromEntries(fd.entries()), is_active: fd.get("is_active") === "1" });
const issue = (e: { issues: { message: string }[] }): MediaState => ({ error: e.issues[0]?.message ?? "Please check the form." });
const refresh = () => {
  revalidatePath("/admin/mlm-media");
  revalidatePath("/network");
};

async function uniqueSlug(table: "mlm_videos" | "mlm_ads", title: string) {
  const base = slugify(title).slice(0, 48) || "item";
  const taken = await one(`SELECT id FROM ${table} WHERE slug = ?`, [base]);
  return taken ? `${base}-${randomBytes(2).toString("hex")}` : base;
}

export async function saveVideoAction(_p: MediaState, fd: FormData): Promise<MediaState> {
  await guard();
  const r = videoSchema.safeParse(entries(fd));
  if (!r.success) return issue(r.error);
  const d = r.data;
  const cols = [d.title, d.summary, d.video_url, d.poster_url, d.transcript, d.audience, d.sort_order, +d.is_active];
  if (d.id) {
    await exec("UPDATE mlm_videos SET title = ?, summary = ?, video_url = ?, poster_url = ?, transcript = ?, audience = ?, sort_order = ?, is_active = ? WHERE id = ?", [...cols, d.id]);
  } else {
    await exec(
      "INSERT INTO mlm_videos (title, summary, video_url, poster_url, transcript, audience, sort_order, is_active, slug) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [...cols, await uniqueSlug("mlm_videos", d.title)],
    );
  }
  refresh();
  return { ok: true, message: d.id ? "Video saved." : "Video added to the series." };
}

export async function saveAdAction(_p: MediaState, fd: FormData): Promise<MediaState> {
  await guard();
  const r = adSchema.safeParse(entries(fd));
  if (!r.success) return issue(r.error);
  const d = r.data;
  const cols = [d.title, d.kind, d.image_url, d.video_url, d.link_url, d.cta, d.audience, d.starts_at, d.ends_at, d.sort_order, +d.is_active];
  if (d.id) {
    await exec("UPDATE mlm_ads SET title = ?, kind = ?, image_url = ?, video_url = ?, link_url = ?, cta = ?, audience = ?, starts_at = ?, ends_at = ?, sort_order = ?, is_active = ? WHERE id = ?", [...cols, d.id]);
  } else {
    await exec(
      "INSERT INTO mlm_ads (title, kind, image_url, video_url, link_url, cta, audience, starts_at, ends_at, sort_order, is_active, slug) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [...cols, await uniqueSlug("mlm_ads", d.title)],
    );
  }
  refresh();
  return { ok: true, message: d.id ? "Ad saved." : "Ad created." };
}

const idOk = (id: number) => Number.isInteger(id) && id > 0;

export async function deleteMediaAction(table: "video" | "ad", id: number): Promise<MediaState> {
  await guard();
  if (!idOk(id)) return { error: "Unknown item." };
  if (table === "video") {
    await exec("DELETE FROM mlm_video_progress WHERE video_id = ?", [id]);
    await exec("DELETE FROM mlm_videos WHERE id = ?", [id]);
  } else await exec("DELETE FROM mlm_ads WHERE id = ?", [id]);
  refresh();
  return { ok: true, message: "Deleted." };
}

/** Moves an item one place up or down by renumbering the whole list (10, 20, 30 …). */
export async function moveMediaAction(table: "video" | "ad", id: number, dir: "up" | "down"): Promise<MediaState> {
  await guard();
  if (!idOk(id)) return { error: "Unknown item." };
  const t = table === "video" ? "mlm_videos" : "mlm_ads";
  await transaction(async (conn) => {
    const ids = (await query<{ id: number }>(`SELECT id FROM ${t} ORDER BY sort_order, id`, [], conn)).map((r) => r.id);
    const i = ids.indexOf(id);
    const j = dir === "up" ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    for (let k = 0; k < ids.length; k++) await exec(`UPDATE ${t} SET sort_order = ? WHERE id = ?`, [(k + 1) * 10, ids[k]], conn);
  });
  refresh();
  return { ok: true };
}
