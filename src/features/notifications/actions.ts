"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/session";
import { allowShared } from "@/lib/rateLimit";
import { saveUserPrefs } from "./prefs";
import { inboxPath } from "./types";

export type PrefsResult = { ok: boolean; message: string; ts: number } | undefined;

/** The signed-in member saves their own channel × topic choices, quiet hours and digest. */
export async function saveMyPrefsAction(_prev: PrefsResult, fd: FormData): Promise<PrefsResult> {
  const s = await getSession();
  if (!s) return { ok: false, message: "Please sign in again.", ts: Date.now() };
  if (!await allowShared(`notif-prefs:${s.role}:${s.uid}`, 30, 60_000)) return { ok: false, message: "Slow down a little — try again in a minute.", ts: Date.now() };
  let matrix: Record<string, boolean> = {};
  try {
    const raw = JSON.parse(String(fd.get("matrix") ?? "{}")) as Record<string, unknown>;
    matrix = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, v === true]));
  } catch {
    return { ok: false, message: "Something went wrong reading your choices. Refresh and try again.", ts: Date.now() };
  }
  const str = (k: string) => String(fd.get(k) ?? "");
  await saveUserPrefs(s.role, s.uid, { matrix, quiet_start: str("quiet_start"), quiet_end: str("quiet_end"), digest: str("digest"), lang: str("lang") });
  revalidatePath(inboxPath(s.role));
  return { ok: true, message: "Your notification settings are saved.", ts: Date.now() };
}
