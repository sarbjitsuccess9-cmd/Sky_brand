"use server";

import { revalidatePath } from "next/cache";
import { exec } from "@/lib/db";
import { CONFIG, CONFIG_KEYS, type ConfigKey } from "./schema";
import { requirePermission } from "@/features/admin/access";

export type ConfigState = { ok: boolean; message: string; ts: number } | undefined;

/** Saves one setting (staff only). `value` is JSON; it is validated against the schema before it is stored. */
export async function saveConfigAction(_prev: ConfigState, fd: FormData): Promise<ConfigState> {
  const staff = await requirePermission("settings", "edit");
  const key = String(fd.get("key") ?? "") as ConfigKey;
  if (!CONFIG_KEYS.includes(key)) return { ok: false, message: "Unknown setting.", ts: Date.now() };
  let json: unknown;
  try {
    json = JSON.parse(String(fd.get("value") ?? ""));
  } catch {
    return { ok: false, message: "That isn't valid JSON.", ts: Date.now() };
  }
  const parsed = CONFIG[key].schema.safeParse(json);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the values.", ts: Date.now() };
  await exec(
    "INSERT INTO sky_app_config (`key`, `value`, description, updated_by) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE `value` = VALUES(`value`), updated_by = VALUES(updated_by)",
    [key, JSON.stringify(parsed.data), CONFIG[key].description.slice(0, 255), staff.uid],
  );
  revalidatePath("/", "layout");
  return { ok: true, message: `${CONFIG[key].label} saved — live now.`, ts: Date.now() };
}
