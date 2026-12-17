"use server";

import { revalidatePath } from "next/cache";
import { exec, one } from "@/lib/db";
import { field } from "@/lib/utils";
import { requirePermission } from "./access";
import { audit } from "./audit";
import { clearFlagCache, FLAG_SCOPES, getFlag } from "./flags";
import type { ActionResult } from "./types";

const ok = (message: string): ActionResult => {
  revalidatePath("/admin/flags");
  revalidatePath("/", "layout"); // switches decide what cached public pages show
  return { ok: true, message, ts: Date.now() };
};
const fail = (message: string): ActionResult => ({ ok: false, message, ts: Date.now() });

export async function toggleFlag(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission("settings", "edit");
  const key = field(fd, "key");
  const on = field(fd, "enabled") === "1";
  const f = await getFlag(key);
  if (!f) return fail("That switch doesn't exist.");
  await exec("UPDATE sky_feature_flags SET enabled = ?, updated_by = ? WHERE flag_key = ?", [on ? 1 : 0, s.uid, key]);
  clearFlagCache();
  await audit({ action: "flag.toggle", module: "settings", targetType: "flag", targetId: key, detail: `${f.label}: ${on ? "ON" : "OFF"}`, before: { enabled: !!f.enabled }, after: { enabled: on } });
  return ok(`${f.label} is now ${on ? "on" : "off"}.`);
}

export async function saveFlag(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission("settings", "edit");
  const key = field(fd, "key").toLowerCase();
  const label = field(fd, "label").slice(0, 120);
  const description = field(fd, "description").slice(0, 500);
  const scope = field(fd, "scope");
  const isNew = field(fd, "is_new") === "1";
  if (!/^[a-z][a-z0-9_]{1,59}$/.test(key)) return fail("Use a key like new_checkout — lowercase letters, numbers and underscores.");
  if (label.length < 2) return fail("Give the switch a readable name.");
  if (!(FLAG_SCOPES as readonly string[]).includes(scope)) return fail("Pick who this switch affects.");
  const existing = await one<{ flag_key: string }>("SELECT flag_key FROM sky_feature_flags WHERE flag_key = ?", [key]);
  if (isNew && existing) return fail("A switch with this key already exists.");
  if (!isNew && !existing) return fail("That switch doesn't exist.");
  if (isNew) await exec("INSERT INTO sky_feature_flags (flag_key, label, description, enabled, scope, is_system, updated_by) VALUES (?,?,?,?,?,0,?)", [key, label, description || null, field(fd, "enabled") === "1" ? 1 : 0, scope, s.uid]);
  else await exec("UPDATE sky_feature_flags SET label = ?, description = ?, scope = ?, updated_by = ? WHERE flag_key = ?", [label, description || null, scope, s.uid, key]);
  clearFlagCache();
  await audit({ action: isNew ? "flag.create" : "flag.update", module: "settings", targetType: "flag", targetId: key, detail: label });
  return ok(isNew ? `Switch "${label}" added.` : "Saved.");
}

export async function deleteFlag(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("settings", "delete");
  const key = field(fd, "key");
  const f = await getFlag(key);
  if (!f) return fail("That switch doesn't exist.");
  if (f.is_system) return fail("Built-in switches can't be deleted — turn them off instead.");
  await exec("DELETE FROM sky_feature_flags WHERE flag_key = ?", [key]);
  clearFlagCache();
  await audit({ action: "flag.delete", module: "settings", targetType: "flag", targetId: key, detail: `Deleted switch ${f.label}` });
  return ok("Switch deleted.");
}
