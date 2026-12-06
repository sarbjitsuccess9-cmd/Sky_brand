"use server";

import { revalidatePath } from "next/cache";
import { exec, one } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { readPreference } from "./access";

/** "Turn on networking for my business": adds "network" to the platforms saved in eb_vendor_list.business_preference. */
export async function enableNetworkingAction(): Promise<void> {
  const s = await requireRole("entrepreneur");
  const r = await one<{ business_preference: unknown }>("SELECT business_preference FROM eb_vendor_list WHERE id = ?", [s.uid]);
  const pref = readPreference(r?.business_preference);
  const platforms = Array.isArray(pref.platforms) ? (pref.platforms as unknown[]).map(String) : [];
  if (!platforms.includes("network")) platforms.push("network");
  await exec("UPDATE eb_vendor_list SET business_preference = ? WHERE id = ?", [JSON.stringify({ ...pref, platforms }), s.uid]);
  revalidatePath("/engine", "layout");
}
