"use server";

import { z } from "zod";
import { requireRole } from "@/lib/session";
import { allow } from "@/lib/rateLimit";
import { getPlaylist, saveProgress, trackImpression, type Playlist } from "./queries";

// Member-side actions for the dashboard video panel and ads. Every call is tied to the signed-in member.

const progressSchema = z.object({ videoId: z.number().int().positive(), position: z.number().min(0).max(86400), completed: z.boolean() });

/** Saves where the member is in a video. `completed` is sticky: once watched it stays watched. Returns the series state. */
export async function recordVideoProgressAction(input: unknown): Promise<{ ok: boolean; playlist?: Playlist }> {
  const s = await requireRole("network", "/network");
  const r = progressSchema.safeParse(input);
  if (!r.success || !allow(`mlm-vp:${s.uid}`, 120, 60_000)) return { ok: false };
  const ok = await saveProgress(s.uid, r.data.videoId, Math.floor(r.data.position), r.data.completed);
  return { ok, playlist: ok && r.data.completed ? await getPlaylist(s.uid) : undefined };
}

export async function recordAdImpressionAction(adId: number): Promise<void> {
  const s = await requireRole("network", "/network");
  if (!Number.isInteger(adId) || adId <= 0 || !allow(`mlm-adimp:${s.uid}:${adId}`, 3, 60 * 60_000)) return;
  await trackImpression(adId);
}

export async function loadPlaylistAction(): Promise<Playlist> {
  const s = await requireRole("network", "/network");
  return getPlaylist(s.uid);
}
